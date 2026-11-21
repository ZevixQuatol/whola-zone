package content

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
	Title    string      `json:"title"`
	BodyMD   string      `json:"bodyMd"`
	DomainID *uuid.UUID  `json:"domainId"`
	PointIDs []uuid.UUID `json:"pointIds"`
}

type ReplyInput struct {
	BodyMD string `json:"bodyMd"`
}

func NewService(repo Repo, now func() time.Time) *Service {
	if now == nil {
		now = time.Now
	}
	return &Service{repo: repo, now: now}
}

func (s *Service) List(ctx context.Context, query string, domainID, pointID *uuid.UUID, limit int) ([]Detail, error) {
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	return s.repo.List(ctx, Filter{
		Query: strings.TrimSpace(query), DomainID: domainID, PointID: pointID, Limit: limit,
	})
}

func (s *Service) Detail(ctx context.Context, slug string) (Detail, error) {
	return s.repo.BySlug(ctx, strings.TrimSpace(slug))
}

func (s *Service) Create(ctx context.Context, actor account.User, input CreateInput) (Detail, error) {
	title, body, err := validatePost(input.Title, input.BodyMD)
	if err != nil {
		return Detail{}, err
	}
	points, err := uniquePoints(input.PointIDs, true)
	if err != nil {
		return Detail{}, err
	}
	now := s.now().UTC()
	id := uuid.New()
	return s.repo.Create(ctx, Content{
		ID: id, Slug: makeSlug(title, id), Author: Author{ID: actor.ID, Handle: actor.Handle, Name: actor.DisplayName},
		Domain: domainRef(input.DomainID), Title: title, BodyMD: body,
		ReviewStatus: ReviewApproved, ReviewedAt: &now, CreatedAt: now, UpdatedAt: now,
	}, points)
}

func (s *Service) Reply(ctx context.Context, actor account.User, parentSlug string, input ReplyInput) (Detail, error) {
	body := strings.TrimSpace(input.BodyMD)
	if body == "" || len([]rune(body)) > 50000 {
		return Detail{}, invalid("回复正文长度必须为 1 至 50000 个字符")
	}
	now := s.now().UTC()
	id := uuid.New()
	return s.repo.Reply(ctx, strings.TrimSpace(parentSlug), Content{
		ID: id, Slug: "reply-" + id.String()[:12],
		Author: Author{ID: actor.ID, Handle: actor.Handle, Name: actor.DisplayName},
		BodyMD: body, ReviewStatus: ReviewApproved, ReviewedAt: &now,
		CreatedAt: now, UpdatedAt: now,
	})
}

func (s *Service) Replies(ctx context.Context, slug string, limit int) ([]Detail, error) {
	if limit <= 0 || limit > 100 {
		limit = 100
	}
	return s.repo.Replies(ctx, strings.TrimSpace(slug), limit)
}

func (s *Service) Delete(ctx context.Context, actor account.User, slug string) error {
	return s.repo.Delete(ctx, strings.TrimSpace(slug), actor.ID)
}

func validatePost(titleValue, bodyValue string) (string, string, error) {
	title := strings.Join(strings.Fields(strings.TrimSpace(titleValue)), " ")
	body := strings.TrimSpace(bodyValue)
	if title == "" || len([]rune(title)) > 200 {
		return "", "", invalid("标题长度必须为 1 至 200 个字符")
	}
	if body == "" || len([]rune(body)) > 50000 {
		return "", "", invalid("Markdown 正文长度必须为 1 至 50000 个字符")
	}
	return title, body, nil
}

func uniquePoints(values []uuid.UUID, required bool) ([]uuid.UUID, error) {
	if len(values) > 10 {
		return nil, invalid("内容最多关联 10 个寰点")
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
	if required && len(items) == 0 {
		return nil, invalid("主题内容至少需要关联 1 个寰点")
	}
	return items, nil
}

func domainRef(id *uuid.UUID) *Domain {
	if id == nil || *id == uuid.Nil {
		return nil
	}
	return &Domain{ID: *id}
}

func makeSlug(title string, id uuid.UUID) string {
	var builder strings.Builder
	lastDash := false
	for _, r := range strings.ToLower(norm.NFKC.String(title)) {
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
		base = "content"
	}
	if len([]rune(base)) > 180 {
		base = string([]rune(base)[:180])
	}
	return base + "-" + id.String()[:8]
}
