package domain_test

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/ZevixQuatol/whole-zone/api/internal/account"
	"github.com/ZevixQuatol/whole-zone/api/internal/domain"
	"github.com/ZevixQuatol/whole-zone/api/internal/store"
	"github.com/ZevixQuatol/whole-zone/api/migrations"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestPostgresDomainLifecycle(t *testing.T) {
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
	schema := "domain_test_" + strings.ReplaceAll(uuid.NewString(), "-", "_")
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

	now := time.Date(2026, 7, 29, 12, 0, 0, 0, time.UTC)
	creator := account.User{ID: uuid.New(), Email: "domain-owner@example.com", Handle: "domain_owner", Role: account.RoleMember, Status: account.StatusActive, DisplayName: "域创建者"}
	member := account.User{ID: uuid.New(), Email: "domain-member@example.com", Handle: "domain_member", Role: account.RoleMember, Status: account.StatusActive, DisplayName: "域成员"}
	for _, user := range []account.User{creator, member} {
		if _, err := pool.Exec(ctx, `
            INSERT INTO users (id,email,handle,password_hash,role,status,display_name,created_at,updated_at)
            VALUES ($1,$2,$3,'test-hash',$4,$5,$6,$7,$7)`,
			user.ID, user.Email, user.Handle, user.Role, user.Status, user.DisplayName, now); err != nil {
			t.Fatalf("insert user: %v", err)
		}
	}

	goID := uuid.MustParse("10000000-0000-4000-8000-000000000001")
	ginID := uuid.MustParse("10000000-0000-4000-8000-000000000005")
	service := domain.NewService(domain.NewPG(pool), func() time.Time { return now })
	first, err := service.Create(ctx, creator, domain.CreateInput{
		Name: "后端工程", Description: "围绕服务端开发与工程实践展开交流。",
		SeedPointIDs: []uuid.UUID{goID, ginID},
	})
	if err != nil {
		t.Fatalf("create first domain: %v", err)
	}
	if len(first.SeedPoints) != 2 || first.Domain.MemberCount != 1 {
		t.Fatalf("unexpected created domain: %+v", first)
	}
	if _, err := service.Create(ctx, creator, domain.CreateInput{
		Name: "Go 工程实践", Description: "聚焦 Go 服务的工程化讨论。",
		SeedPointIDs: []uuid.UUID{goID, ginID},
	}); err != nil {
		t.Fatalf("create second domain: %v", err)
	}

	if err := service.Join(ctx, first.Domain.ID, member.ID); err != nil {
		t.Fatalf("join domain: %v", err)
	}
	items, err := service.List(ctx, "后端", 10)
	if err != nil || len(items) != 1 || items[0].Domain.MemberCount != 2 {
		t.Fatalf("unexpected domain list: items=%+v err=%v", items, err)
	}
	mine, err := service.Mine(ctx, member.ID)
	if err != nil || len(mine) != 1 || mine[0].Domain.ID != first.Domain.ID {
		t.Fatalf("unexpected member domains: items=%+v err=%v", mine, err)
	}
	related, err := service.Related(ctx, goID, 10)
	if err != nil || len(related) != 1 || related[0].Point.ID != ginID || related[0].SharedDomains != 2 {
		t.Fatalf("unexpected point correlation: items=%+v err=%v", related, err)
	}
	if err := service.Leave(ctx, first.Domain.ID, member.ID); err != nil {
		t.Fatalf("leave domain: %v", err)
	}
	mine, err = service.Mine(ctx, member.ID)
	if err != nil || len(mine) != 0 {
		t.Fatalf("member relation still exists: items=%+v err=%v", mine, err)
	}
}
