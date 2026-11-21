package domain

import (
	"context"
	"net/http"
	"testing"
	"time"

	"github.com/ZevixQuatol/whole-zone/api/internal/account"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type fakeRepo struct {
	created  *Domain
	points   []uuid.UUID
	joined   uuid.UUID
	left     uuid.UUID
	memberID uuid.UUID
}

func (f *fakeRepo) List(context.Context, string, int) ([]Detail, error) { return nil, nil }
func (f *fakeRepo) BySlug(context.Context, string) (Detail, error)      { return Detail{}, nil }
func (f *fakeRepo) Mine(context.Context, uuid.UUID) ([]Detail, error)   { return nil, nil }
func (f *fakeRepo) Related(context.Context, uuid.UUID, int) ([]Correlation, error) {
	return nil, nil
}
func (f *fakeRepo) Create(_ context.Context, item Domain, points []uuid.UUID) (Detail, error) {
	f.created, f.points = &item, points
	return Detail{Domain: item}, nil
}
func (f *fakeRepo) Join(_ context.Context, domainID, userID uuid.UUID, _ time.Time) error {
	f.joined, f.memberID = domainID, userID
	return nil
}
func (f *fakeRepo) Leave(_ context.Context, domainID, userID uuid.UUID) error {
	f.left, f.memberID = domainID, userID
	return nil
}

func TestCreateBuildsDomainWithSeedPoints(t *testing.T) {
	repo := &fakeRepo{}
	now := time.Date(2026, 7, 29, 8, 0, 0, 0, time.UTC)
	service := NewService(repo, func() time.Time { return now })
	user := account.User{ID: uuid.New()}
	first, second := uuid.New(), uuid.New()

	item, err := service.Create(context.Background(), user, CreateInput{
		Name: "  后端　工程  ", Description: "  服务端开发与工程实践。  ",
		SeedPointIDs: []uuid.UUID{first, second},
	})
	if err != nil {
		t.Fatalf("create domain: %v", err)
	}
	if item.Domain.Name != "后端 工程" || item.Domain.NormName != "后端 工程" || item.Domain.MemberCount != 1 {
		t.Fatalf("unexpected domain: %+v", item.Domain)
	}
	if item.Domain.CreatedBy == nil || *item.Domain.CreatedBy != user.ID || len(repo.points) != 2 {
		t.Fatalf("creator or seed points were not persisted: domain=%+v points=%v", item.Domain, repo.points)
	}
}

func TestCreateRequiresTwoDistinctSeedPoints(t *testing.T) {
	id := uuid.New()
	_, err := NewService(&fakeRepo{}, time.Now).Create(context.Background(), account.User{ID: uuid.New()}, CreateInput{
		Name: "后端工程", Description: "服务端开发与工程实践。", SeedPointIDs: []uuid.UUID{id, id},
	})
	if err == nil {
		t.Fatal("duplicate seed points were accepted")
	}
}

func TestJoinAndLeaveUseMemberRelation(t *testing.T) {
	repo := &fakeRepo{}
	service := NewService(repo, time.Now)
	domainID, userID := uuid.New(), uuid.New()
	if err := service.Join(context.Background(), domainID, userID); err != nil {
		t.Fatal(err)
	}
	if err := service.Leave(context.Background(), domainID, userID); err != nil {
		t.Fatal(err)
	}
	if repo.joined != domainID || repo.left != domainID || repo.memberID != userID {
		t.Fatalf("unexpected member relation: %+v", repo)
	}
}

func TestRoutesCoexistWithPointDetail(t *testing.T) {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	api := router.Group("/api/v1")
	api.GET("/points/:slug", func(c *gin.Context) { c.Status(http.StatusNoContent) })

	NewHandler(NewService(&fakeRepo{}, time.Now)).
		RegisterRoutes(api, account.NewHandler(nil, "", "", false))

	for _, route := range router.Routes() {
		if route.Path == "/api/v1/points/:slug/related" {
			return
		}
	}
	t.Fatal("related point route was not registered")
}
