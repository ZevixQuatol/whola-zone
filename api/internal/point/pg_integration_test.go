package point_test

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/ZevixQuatol/whole-zone/api/internal/account"
	"github.com/ZevixQuatol/whole-zone/api/internal/point"
	"github.com/ZevixQuatol/whole-zone/api/internal/store"
	"github.com/ZevixQuatol/whole-zone/api/migrations"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestPostgresPointLifecycle(t *testing.T) {
	databaseURL := os.Getenv("TEST_DATABASE_URL")
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL is not set")
	}
	ctx := context.Background()
	adminPool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatalf("open admin pool: %v", err)
	}
	defer adminPool.Close()
	schema := "point_test_" + strings.ReplaceAll(uuid.NewString(), "-", "_")
	if _, err := adminPool.Exec(ctx, "CREATE SCHEMA "+schema); err != nil {
		t.Fatalf("create test schema: %v", err)
	}
	defer func() { _, _ = adminPool.Exec(ctx, "DROP SCHEMA "+schema+" CASCADE") }()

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

	var presetCount int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM points WHERE origin='SYSTEM_PRESET'`).Scan(&presetCount); err != nil {
		t.Fatalf("count presets: %v", err)
	}
	if presetCount != 18 {
		t.Fatalf("preset count = %d, want 18", presetCount)
	}

	now := time.Date(2026, 7, 15, 12, 0, 0, 0, time.UTC)
	member := account.User{ID: uuid.New(), Email: "point-user@example.com", Handle: "point_user", Role: account.RoleMember, Status: account.StatusActive, DisplayName: "寰点用户"}
	admin := account.User{ID: uuid.New(), Email: "point-admin@example.com", Handle: "point_admin", Role: account.RoleAdmin, Status: account.StatusActive, DisplayName: "寰点管理员"}
	for _, user := range []account.User{member, admin} {
		if _, err := pool.Exec(ctx, `
            INSERT INTO users (id,email,handle,password_hash,role,status,display_name,created_at,updated_at)
            VALUES ($1,$2,$3,'test-hash',$4,$5,$6,$7,$7)`,
			user.ID, user.Email, user.Handle, user.Role, user.Status, user.DisplayName, now); err != nil {
			t.Fatalf("insert test user: %v", err)
		}
	}

	repo := point.NewPG(pool)
	service := point.NewService(repo, 5, 100, func() time.Time { return now })
	source, err := service.Create(ctx, member, point.CreateInput{
		Name: "Golang 社区实践", Description: "用户创建的 Go 实践主题", Aliases: []string{"Go 实践"},
	})
	if err != nil {
		t.Fatalf("create user point: %v", err)
	}
	target, err := service.CreateAdmin(ctx, admin, point.AdminCreateInput{
		CreateInput: point.CreateInput{Name: "软件工程实践", Description: "公共的软件工程实践主题", Aliases: []string{"Engineering Practice"}},
		Authority:   point.AuthorityInput{Authority: point.AuthorityPublic, Org: "公共知识体系", SourceName: "软件工程知识体系"},
	})
	if err != nil {
		t.Fatalf("create admin point: %v", err)
	}
	if err := service.Bind(ctx, member.ID, source.ID, point.KindSkill); err != nil {
		t.Fatalf("bind point: %v", err)
	}
	bound, err := service.MyPoints(ctx, member.ID)
	if err != nil || len(bound) != 1 || bound[0].Point.ID != source.ID || bound[0].Kind != point.KindSkill {
		t.Fatalf("unexpected bound points: items=%+v err=%v", bound, err)
	}

	if err := service.SuggestMerge(ctx, member.ID, source.ID, target.ID, "两个寰点表达同一实践方向"); err != nil {
		t.Fatalf("suggest merge: %v", err)
	}
	suggestions, err := service.MergeSuggestions(ctx, admin, 10)
	if err != nil || len(suggestions) != 1 {
		t.Fatalf("list merge suggestions: items=%+v err=%v", suggestions, err)
	}
	if err := service.ResolveMerge(ctx, admin, suggestions[0].ID, true); err != nil {
		t.Fatalf("approve merge: %v", err)
	}
	bound, err = service.MyPoints(ctx, member.ID)
	if err != nil || len(bound) != 1 || bound[0].Point.ID != target.ID {
		t.Fatalf("binding was not migrated: items=%+v err=%v", bound, err)
	}
	resolved, err := service.Detail(ctx, source.Slug)
	if err != nil || resolved.Point.ID != target.ID {
		t.Fatalf("old slug did not resolve to canonical point: detail=%+v err=%v", resolved, err)
	}

	results, err := service.Search(ctx, "engineering practice", "", "", point.StateActive, 10)
	if err != nil || len(results) != 1 || results[0].ID != target.ID {
		t.Fatalf("alias search failed: items=%+v err=%v", results, err)
	}
}
