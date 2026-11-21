package domain

import (
	"context"
	"strings"
	"time"
	"unicode"

	"github.com/ZevixQuatol/whole-zone/api/internal/account"
	"github.com/google/uuid"
	"golang.org/x/text/unicode/norm"
)

type Service struct {
	repo Repo
	now  func() time.Time
}

type CreateInput struct {
	Name         string      `json:"name"`
	Description  string      `json:"description"`
	SeedPointIDs []uuid.UUID `json:"seedPointIds"`
}

func NewService(repo Repo, now func() time.Time) *Service {
	if now == nil {
		now = time.Now
	}
	return &Service{repo: repo, now: now}
}

func (s *Service) List(ctx context.Context, query string, limit int) ([]Detail, error) {
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	return s.repo.List(ctx, normalize(query), limit)
}

func (s *Service) Detail(ctx context.Context, slug string) (Detail, error) {
	return s.repo.BySlug(ctx, strings.TrimSpace(slug))
}

func (s *Service) Mine(ctx context.Context, userID uuid.UUID) ([]Detail, error) {
	return s.repo.Mine(ctx, userID)
}

func (s *Service) Related(ctx context.Context, pointID uuid.UUID, limit int) ([]Correlation, error) {
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	return s.repo.Related(ctx, pointID, limit)
}

func (s *Service) Create(ctx context.Context, actor account.User, input CreateInput) (Detail, error) {
	name := clean(input.Name)
	normName := normalize(name)
	description := strings.TrimSpace(input.Description)
	if name == "" || len([]rune(name)) > 80 {
		return Detail{}, invalid("域名称长度必须为 1 至 80 个字符")
	}
	if description == "" || len([]rune(description)) > 1000 {
		return Detail{}, invalid("域描述长度必须为 1 至 1000 个字符")
	}
	pointIDs, err := uniquePoints(input.SeedPointIDs)
	if err != nil {
		return Detail{}, err
	}
	now := s.now().UTC()
	id := uuid.New()
	creator := actor.ID
	return s.repo.Create(ctx, Domain{
		ID: id, Slug: makeSlug(name, id), Name: name, NormName: normName,
		Description: description, CreatedBy: &creator, CreatedAt: now,
		UpdatedAt: now, MemberCount: 1,
	}, pointIDs)
}

func (s *Service) Join(ctx context.Context, domainID, userID uuid.UUID) error {
	return s.repo.Join(ctx, domainID, userID, s.now().UTC())
}

func (s *Service) Leave(ctx context.Context, domainID, userID uuid.UUID) error {
	return s.repo.Leave(ctx, domainID, userID)
}

func uniquePoints(values []uuid.UUID) ([]uuid.UUID, error) {
	if len(values) < 2 || len(values) > 10 {
		return nil, invalid("创建域时必须选择 2 至 10 个种子寰点")
	}
	seen := make(map[uuid.UUID]bool, len(values))
	items := make([]uuid.UUID, 0, len(values))
	for _, id := range values {
		if id == uuid.Nil || seen[id] {
			continue
		}
		seen[id] = true
		items = append(items, id)
	}
	if len(items) < 2 {
		return nil, invalid("种子寰点去重后至少需要 2 个")
	}
	return items, nil
}

func clean(value string) string { return strings.Join(strings.Fields(strings.TrimSpace(value)), " ") }

func normalize(value string) string { return strings.ToLower(clean(norm.NFKC.String(value))) }

func makeSlug(name string, id uuid.UUID) string {
	var builder strings.Builder
	lastDash := false
	for _, r := range strings.ToLower(norm.NFKC.String(name)) {
		switch {
		case unicode.IsLetter(r) || unicode.IsDigit(r):
			builder.WriteRune(r)
			lastDash = false
		case !lastDash:
			builder.WriteByte('-')
			lastDash = true
		}
	}
	base := strings.Trim(builder.String(), "-")
	if base == "" {
		base = "domain"
	}
	if len([]rune(base)) > 80 {
		base = string([]rune(base)[:80])
	}
	return base + "-" + id.String()[:8]
}
