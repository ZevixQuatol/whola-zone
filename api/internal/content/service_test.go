package content

import (
	"context"
	"testing"
	"time"

	"github.com/ZevixQuatol/whole-zone/api/internal/account"
	"github.com/google/uuid"
)

type fakeRepo struct {
	current     Detail
	created     Content
	points      []uuid.UUID
	deletedSlug string
	deletedBy   uuid.UUID
	deleteErr   error
}

func (f *fakeRepo) List(context.Context, Filter) ([]Detail, error) { return nil, nil }
func (f *fakeRepo) BySlug(context.Context, string) (Detail, error) { return f.current, nil }
func (f *fakeRepo) Create(_ context.Context, item Content, points []uuid.UUID) (Detail, error) {
	f.created, f.points = item, points
	return Detail{Content: item}, nil
}
func (f *fakeRepo) Reply(_ context.Context, _ string, item Content) (Detail, error) {
	f.created = item
	return Detail{Content: item}, nil
}
func (f *fakeRepo) Replies(context.Context, string, int) ([]Detail, error) {
	return nil, nil
}
func (f *fakeRepo) Delete(_ context.Context, slug string, userID uuid.UUID) error {
	f.deletedSlug, f.deletedBy = slug, userID
	return f.deleteErr
}

func TestCreateBuildsMarkdownPostWithOwnership(t *testing.T) {
	repo := &fakeRepo{}
	now := time.Date(2026, 7, 29, 9, 0, 0, 0, time.UTC)
	service := NewService(repo, func() time.Time { return now })
	user := account.User{ID: uuid.New(), Handle: "writer", DisplayName: "作者"}
	pointID, domainID := uuid.New(), uuid.New()

	item, err := service.Create(context.Background(), user, CreateInput{
		Title: "  Go   内容版本  ", BodyMD: "# 第一版\n\n正文",
		DomainID: &domainID, PointIDs: []uuid.UUID{pointID},
	})
	if err != nil {
		t.Fatalf("create content: %v", err)
	}
	if item.Content.Title != "Go 内容版本" || item.Content.Author.ID != user.ID ||
		item.Content.ReviewStatus != ReviewApproved || item.Content.ReviewedAt == nil {
		t.Fatalf("unexpected content: %+v", item.Content)
	}
	if repo.created.Domain == nil || repo.created.Domain.ID != domainID || len(repo.points) != 1 {
		t.Fatalf("ownership was not persisted: content=%+v points=%v", repo.created, repo.points)
	}
}

func TestDeleteForwardsAuthorIdentity(t *testing.T) {
	repo := &fakeRepo{}
	user := account.User{ID: uuid.New()}
	if err := NewService(repo, time.Now).Delete(context.Background(), user, " post "); err != nil {
		t.Fatalf("delete content: %v", err)
	}
	if repo.deletedSlug != "post" || repo.deletedBy != user.ID {
		t.Fatalf("delete args = %q %s", repo.deletedSlug, repo.deletedBy)
	}
}

func TestMarkdownSummaryProducesPlainPreview(t *testing.T) {
	if got := markdownSummary("# 标题\n\n**正文** 和 `代码`"); got != "标题 正文 和 代码" {
		t.Fatalf("summary = %q", got)
	}
}
