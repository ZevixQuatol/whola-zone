package content_test

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/ZevixQuatol/whole-zone/api/internal/account"
	"github.com/ZevixQuatol/whole-zone/api/internal/content"
	"github.com/ZevixQuatol/whole-zone/api/internal/domain"
	"github.com/ZevixQuatol/whole-zone/api/internal/store"
	"github.com/ZevixQuatol/whole-zone/api/migrations"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestPostgresContentLifecycle(t *testing.T) {
	databaseURL := os.Getenv("TEST_DATABASE_URL")
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL is not set")
	}
	ctx := context.Background()
	admin, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatalf("open admin pool: %v", err)
	}
	defer admin.Close()
	schema := "content_test_" + strings.ReplaceAll(uuid.NewString(), "-", "_")
	if _, err := admin.Exec(ctx, "CREATE SCHEMA "+schema); err != nil {
		t.Fatalf("create schema: %v", err)
	}
	defer func() { _, _ = admin.Exec(ctx, "DROP SCHEMA "+schema+" CASCADE") }()

	config, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		t.Fatalf("parse database url: %v", err)
	}
	config.ConnConfig.RuntimeParams["search_path"] = schema
	pool, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		t.Fatalf("open test pool: %v", err)
	}
	defer pool.Close()
	if err := store.Up(ctx, pool, migrations.FS); err != nil {
		t.Fatalf("apply migrations: %v", err)
	}

	now := time.Date(2026, 7, 29, 16, 0, 0, 0, time.UTC)
	creator := account.User{ID: uuid.New(), Email: "content-owner@example.com", Handle: "content_owner", Role: account.RoleMember, Status: account.StatusActive, DisplayName: "内容作者"}
	member := account.User{ID: uuid.New(), Email: "content-member@example.com", Handle: "content_member", Role: account.RoleMember, Status: account.StatusActive, DisplayName: "回复成员"}
	outsider := account.User{ID: uuid.New(), Email: "content-outsider@example.com", Handle: "content_outsider", Role: account.RoleMember, Status: account.StatusActive, DisplayName: "域外用户"}
	for _, user := range []account.User{creator, member, outsider} {
		if _, err := pool.Exec(ctx, `
            INSERT INTO users (id,email,handle,password_hash,role,status,display_name,created_at,updated_at)
            VALUES ($1,$2,$3,'test-hash',$4,$5,$6,$7,$7)`,
			user.ID, user.Email, user.Handle, user.Role, user.Status, user.DisplayName, now); err != nil {
			t.Fatalf("insert user: %v", err)
		}
	}

	goID := uuid.MustParse("10000000-0000-4000-8000-000000000001")
	ginID := uuid.MustParse("10000000-0000-4000-8000-000000000005")
	domainService := domain.NewService(domain.NewPG(pool), func() time.Time { return now })
	createdDomain, err := domainService.Create(ctx, creator, domain.CreateInput{
		Name: "内容工程", Description: "验证域内内容、回复与级联删除。",
		SeedPointIDs: []uuid.UUID{goID, ginID},
	})
	if err != nil {
		t.Fatalf("create domain: %v", err)
	}
	if err := domainService.Join(ctx, createdDomain.Domain.ID, member.ID); err != nil {
		t.Fatalf("join domain: %v", err)
	}

	service := content.NewService(content.NewPG(pool), func() time.Time { return now })
	post, err := service.Create(ctx, creator, content.CreateInput{
		Title: "Go 内容模块", BodyMD: "# 正文\n\n支持 **Markdown**。",
		DomainID: &createdDomain.Domain.ID, PointIDs: []uuid.UUID{goID, ginID},
	})
	if err != nil {
		t.Fatalf("create content: %v", err)
	}
	if post.Content.Domain == nil || post.Content.Domain.ID != createdDomain.Domain.ID ||
		len(post.Points) != 2 || post.Content.ReviewStatus != content.ReviewApproved ||
		post.Content.ReviewedAt == nil {
		t.Fatalf("unexpected content ownership: %+v", post)
	}

	if _, err := service.Reply(ctx, outsider, post.Content.Slug, content.ReplyInput{BodyMD: "域外回复"}); !errors.Is(err, content.ErrDomainMember) {
		t.Fatalf("outsider reply error = %v", err)
	}
	reply, err := service.Reply(ctx, member, post.Content.Slug, content.ReplyInput{BodyMD: "同意，发布后保持原文。"})
	if err != nil {
		t.Fatalf("reply content: %v", err)
	}
	if reply.Content.ParentID == nil || reply.Content.Domain == nil || len(reply.Points) != 2 {
		t.Fatalf("reply did not inherit ownership: %+v", reply.Content)
	}
	replies, err := service.Replies(ctx, post.Content.Slug, 10)
	if err != nil || len(replies) != 1 || replies[0].Content.Author.ID != member.ID {
		t.Fatalf("unexpected replies: items=%+v err=%v", replies, err)
	}
	items, err := service.List(ctx, "Markdown", nil, &goID, 10)
	if err != nil || len(items) != 1 || items[0].Content.ReplyCount != 1 {
		t.Fatalf("unexpected global content list: items=%+v err=%v", items, err)
	}
	if err := service.Delete(ctx, outsider, post.Content.Slug); !errors.Is(err, content.ErrForbidden) {
		t.Fatalf("outsider delete error = %v", err)
	}
	if err := service.Delete(ctx, creator, post.Content.Slug); err != nil {
		t.Fatalf("delete content: %v", err)
	}
	if _, err := service.Detail(ctx, post.Content.Slug); !errors.Is(err, content.ErrNotFound) {
		t.Fatalf("detail after delete error = %v", err)
	}
	var contentCount, pointLinkCount, domainCount int
	if err := pool.QueryRow(ctx, `
        SELECT
          (SELECT count(*) FROM contents WHERE id=ANY($1)),
          (SELECT count(*) FROM content_points WHERE content_id=ANY($1)),
          (SELECT count(*) FROM domains WHERE id=$2)`,
		[]uuid.UUID{post.Content.ID, reply.Content.ID}, createdDomain.Domain.ID,
	).Scan(&contentCount, &pointLinkCount, &domainCount); err != nil {
		t.Fatalf("check delete cascade: %v", err)
	}
	if contentCount != 0 || pointLinkCount != 0 || domainCount != 1 {
		t.Fatalf("cascade counts content=%d points=%d domain=%d", contentCount, pointLinkCount, domainCount)
	}
}
