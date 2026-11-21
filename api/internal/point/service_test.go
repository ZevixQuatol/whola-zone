package point

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/ZevixQuatol/whole-zone/api/internal/account"
	"github.com/google/uuid"
)

type fakeRepo struct {
	created       *Point
	createdAlias  []Alias
	createdAuth   *AuthorityRecord
	imports       []PointImport
	daily         int
	searchItems   []Point
	byID          map[uuid.UUID]Point
	bySlug        map[string]Point
	aliases       []Alias
	authorities   []AuthorityRecord
	boundKind     CardKind
	boundPointID  uuid.UUID
	unboundPoint  uuid.UUID
	suggestion    *MergeSuggestion
	resolvedID    uuid.UUID
	resolvedAllow bool
	setAuthority  Authority
	setRecord     *AuthorityRecord
}

func (f *fakeRepo) Create(_ context.Context, item Point, aliases []Alias, authority *AuthorityRecord) (Point, error) {
	f.created, f.createdAlias, f.createdAuth = &item, aliases, authority
	return item, nil
}
func (f *fakeRepo) Import(_ context.Context, items []PointImport) ([]Point, error) {
	f.imports = items
	points := make([]Point, 0, len(items))
	for _, item := range items {
		points = append(points, item.Point)
	}
	return points, nil
}
func (f *fakeRepo) DailyCreated(context.Context, uuid.UUID, time.Time) (int, error) {
	return f.daily, nil
}
func (f *fakeRepo) Search(context.Context, SearchFilter) ([]Point, error) { return f.searchItems, nil }
func (f *fakeRepo) ByID(_ context.Context, id uuid.UUID) (Point, error) {
	item, ok := f.byID[id]
	if !ok {
		return Point{}, ErrNotFound
	}
	return item, nil
}
func (f *fakeRepo) BySlug(_ context.Context, slug string) (Point, error) {
	item, ok := f.bySlug[slug]
	if !ok {
		return Point{}, ErrNotFound
	}
	return item, nil
}
func (f *fakeRepo) Aliases(context.Context, uuid.UUID) ([]Alias, error) {
	return f.aliases, nil
}
func (f *fakeRepo) Authorities(context.Context, uuid.UUID) ([]AuthorityRecord, error) {
	return f.authorities, nil
}
func (f *fakeRepo) AddAlias(context.Context, Alias) error                   { return nil }
func (f *fakeRepo) DeleteAlias(context.Context, uuid.UUID, uuid.UUID) error { return nil }
func (f *fakeRepo) Update(_ context.Context, id uuid.UUID, name, normName, description string, now time.Time) (Point, error) {
	return Point{ID: id, Name: name, NormName: normName, Description: description, UpdatedAt: now}, nil
}
func (f *fakeRepo) SetAuthority(_ context.Context, _ uuid.UUID, authority Authority, record *AuthorityRecord, _ time.Time) error {
	f.setAuthority, f.setRecord = authority, record
	return nil
}
func (f *fakeRepo) UserPoints(context.Context, uuid.UUID) ([]BoundPoint, error)      { return nil, nil }
func (f *fakeRepo) UserPointsByHandle(context.Context, string) ([]BoundPoint, error) { return nil, nil }
func (f *fakeRepo) Bind(_ context.Context, _ uuid.UUID, pointID uuid.UUID, kind CardKind, _ time.Time) error {
	f.boundPointID, f.boundKind = pointID, kind
	return nil
}
func (f *fakeRepo) Unbind(_ context.Context, _ uuid.UUID, pointID uuid.UUID) error {
	f.unboundPoint = pointID
	return nil
}
func (f *fakeRepo) SuggestMerge(_ context.Context, item MergeSuggestion) error {
	f.suggestion = &item
	return nil
}
func (f *fakeRepo) MergeSuggestions(context.Context, int) ([]MergeSuggestion, error) { return nil, nil }
func (f *fakeRepo) ResolveMerge(_ context.Context, id, _ uuid.UUID, approve bool, _ time.Time) error {
	f.resolvedID, f.resolvedAllow = id, approve
	return nil
}

func TestCreateNormalizesUserPointAndStartsAsCommunity(t *testing.T) {
	repo := &fakeRepo{}
	now := time.Date(2026, 7, 15, 8, 0, 0, 0, time.UTC)
	service := NewService(repo, 5, 100, func() time.Time { return now })
	user := account.User{ID: uuid.New(), Role: account.RoleMember}

	item, err := service.Create(context.Background(), user, CreateInput{
		Name: "  Ｎｅｘｔ　JS  ", Description: "  React 全栈框架  ", Aliases: []string{"NextJS", " nextjs "},
	})
	if err != nil {
		t.Fatalf("create point: %v", err)
	}
	if item.NormName != "next js" || item.Origin != OriginUser || item.Authority != AuthorityCommunity {
		t.Fatalf("unexpected point: %+v", item)
	}
	if item.CreatedBy == nil || *item.CreatedBy != user.ID || repo.created == nil {
		t.Fatal("point creator was not persisted")
	}
	if len(repo.createdAlias) != 1 || repo.createdAlias[0].NormName != "nextjs" {
		t.Fatalf("aliases were not normalized and deduplicated: %+v", repo.createdAlias)
	}
	if repo.createdAuth != nil {
		t.Fatal("community point unexpectedly received authority evidence")
	}
}

func TestCreateEnforcesDailyMemberLimit(t *testing.T) {
	repo := &fakeRepo{daily: 5}
	service := NewService(repo, 5, 100, time.Now)
	_, err := service.Create(context.Background(), account.User{ID: uuid.New(), Role: account.RoleMember}, CreateInput{Name: "Rust"})
	if !errors.Is(err, ErrLimit) {
		t.Fatalf("error = %v, want ErrLimit", err)
	}
}

func TestAdminImportFixesOriginAndRecordsAuthority(t *testing.T) {
	repo := &fakeRepo{}
	service := NewService(repo, 5, 2, time.Now)
	admin := account.User{ID: uuid.New(), Role: account.RoleAdmin}

	items, err := service.Import(context.Background(), admin, []AdminCreateInput{{
		CreateInput: CreateInput{Name: "数学", Description: "公共知识体系"},
		Authority: AuthorityInput{
			Authority: AuthorityPublic, Org: "国际标准组织", SourceName: "数学公共标准", Reason: "客观属性录入",
		},
	}})
	if err != nil {
		t.Fatalf("import points: %v", err)
	}
	if len(items) != 1 || items[0].Origin != OriginImport || items[0].Authority != AuthorityPublic {
		t.Fatalf("unexpected import result: %+v", items)
	}
	if len(repo.imports) != 1 || repo.imports[0].Authority == nil || repo.imports[0].Authority.Status != "CURRENT" {
		t.Fatalf("authority evidence was not persisted: %+v", repo.imports)
	}
}

func TestSetAuthorityCanReturnPointToCommunity(t *testing.T) {
	repo := &fakeRepo{}
	service := NewService(repo, 5, 100, time.Now)
	admin := account.User{ID: uuid.New(), Role: account.RoleAdmin}

	if err := service.SetAuthority(context.Background(), admin, uuid.New(), AuthorityInput{Authority: AuthorityCommunity}); err != nil {
		t.Fatalf("set authority: %v", err)
	}
	if repo.setAuthority != AuthorityCommunity || repo.setRecord != nil {
		t.Fatalf("unexpected community projection: authority=%s record=%+v", repo.setAuthority, repo.setRecord)
	}
}

func TestDetailFollowsMergedPoint(t *testing.T) {
	targetID := uuid.New()
	repo := &fakeRepo{
		bySlug: map[string]Point{"old": {ID: uuid.New(), Slug: "old", State: StateMerged, MergedInto: &targetID}},
		byID:   map[uuid.UUID]Point{targetID: {ID: targetID, Slug: "canonical", State: StateActive}},
	}
	service := NewService(repo, 5, 100, time.Now)

	detail, err := service.Detail(context.Background(), "old")
	if err != nil {
		t.Fatalf("detail: %v", err)
	}
	if detail.Point.ID != targetID || detail.Point.Slug != "canonical" {
		t.Fatalf("merged point was not resolved: %+v", detail.Point)
	}
}

func TestBindRejectsUnknownCardKind(t *testing.T) {
	repo := &fakeRepo{}
	service := NewService(repo, 5, 100, time.Now)
	err := service.Bind(context.Background(), uuid.New(), uuid.New(), CardKind("CERTIFIED"))
	if err == nil || !IsValidation(err) {
		t.Fatalf("error = %v, want validation error", err)
	}
}

func TestSuggestMergeRequiresDifferentPointsAndReason(t *testing.T) {
	service := NewService(&fakeRepo{}, 5, 100, time.Now)
	id := uuid.New()
	if err := service.SuggestMerge(context.Background(), uuid.New(), id, id, "完全相同"); err == nil {
		t.Fatal("same-point merge suggestion was accepted")
	}
}
