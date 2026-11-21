package point

import (
	"context"
	"errors"
	"regexp"
	"strings"
	"time"
	"unicode"

	"github.com/ZevixQuatol/whole-zone/api/internal/account"
	"github.com/google/uuid"
	"golang.org/x/text/unicode/norm"
)

var slugDash = regexp.MustCompile(`-+`)

type Service struct {
	repo       Repo
	now        func() time.Time
	dailyLimit int
	importMax  int
}

type CreateInput struct {
	Name        string
	Description string
	Aliases     []string
}

type AuthorityInput struct {
	Authority  Authority
	Org        string
	SourceName string
	SourceURL  string
	ExternalID string
	ValidFrom  *time.Time
	ValidTo    *time.Time
	Reason     string
}

type AdminCreateInput struct {
	CreateInput
	Authority AuthorityInput
}

type UpdateInput struct {
	Name        string
	Description string
}

func NewService(repo Repo, dailyLimit, importMax int, now func() time.Time) *Service {
	if now == nil {
		now = time.Now
	}
	if dailyLimit <= 0 {
		dailyLimit = 5
	}
	if importMax <= 0 {
		importMax = 100
	}
	return &Service{repo: repo, now: now, dailyLimit: dailyLimit, importMax: importMax}
}

func (s *Service) Search(ctx context.Context, query string, origin Origin, authority Authority, state State, limit int) ([]Point, error) {
	if origin != "" && !validOrigin(origin) {
		return nil, invalid("产生方式无效")
	}
	if authority != "" && !validAuthority(authority) {
		return nil, invalid("权威属性无效")
	}
	if state != "" && state != StateActive && state != StateMerged && state != StateDisabled {
		return nil, invalid("寰点状态无效")
	}
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	return s.repo.Search(ctx, SearchFilter{
		Query: normalize(query), Origin: origin, Authority: authority, State: state, Limit: limit,
	})
}

func (s *Service) Detail(ctx context.Context, slug string) (Detail, error) {
	item, err := s.repo.BySlug(ctx, strings.TrimSpace(slug))
	if err != nil {
		return Detail{}, err
	}
	if item.State == StateMerged && item.MergedInto != nil {
		item, err = s.repo.ByID(ctx, *item.MergedInto)
		if err != nil {
			return Detail{}, err
		}
	}
	if item.State != StateActive {
		return Detail{}, ErrNotFound
	}
	aliases, err := s.repo.Aliases(ctx, item.ID)
	if err != nil {
		return Detail{}, err
	}
	authorities, err := s.repo.Authorities(ctx, item.ID)
	if err != nil {
		return Detail{}, err
	}
	return Detail{Point: item, Aliases: aliases, Authorities: authorities}, nil
}

func (s *Service) Create(ctx context.Context, actor account.User, input CreateInput) (Point, error) {
	now := s.now().UTC()
	since := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	count, err := s.repo.DailyCreated(ctx, actor.ID, since)
	if err != nil {
		return Point{}, err
	}
	if actor.Role != account.RoleAdmin && count >= s.dailyLimit {
		return Point{}, ErrLimit
	}
	item, aliases, err := buildPoint(input, OriginUser, AuthorityCommunity, actor.ID, now)
	if err != nil {
		return Point{}, err
	}
	return s.repo.Create(ctx, item, aliases, nil)
}

func (s *Service) CreateAdmin(ctx context.Context, actor account.User, input AdminCreateInput) (Point, error) {
	if actor.Role != account.RoleAdmin {
		return Point{}, ErrForbidden
	}
	now := s.now().UTC()
	authority := input.Authority.Authority
	if authority == "" {
		authority = AuthorityPlatform
	}
	item, aliases, err := buildPoint(input.CreateInput, OriginImport, authority, actor.ID, now)
	if err != nil {
		return Point{}, err
	}
	record, err := buildAuthority(item.ID, input.Authority, actor.ID, now)
	if err != nil {
		return Point{}, err
	}
	return s.repo.Create(ctx, item, aliases, record)
}

func (s *Service) Import(ctx context.Context, actor account.User, inputs []AdminCreateInput) ([]Point, error) {
	if actor.Role != account.RoleAdmin {
		return nil, ErrForbidden
	}
	if len(inputs) == 0 || len(inputs) > s.importMax {
		return nil, invalid("批量导入数量必须在 1 至允许上限之间")
	}
	now := s.now().UTC()
	imports := make([]PointImport, 0, len(inputs))
	seen := make(map[string]bool, len(inputs))
	for _, input := range inputs {
		authority := input.Authority.Authority
		if authority == "" {
			authority = AuthorityPlatform
		}
		item, aliases, err := buildPoint(input.CreateInput, OriginImport, authority, actor.ID, now)
		if err != nil {
			return nil, err
		}
		if seen[item.NormName] {
			return nil, invalid("批量数据包含重复规范名称")
		}
		seen[item.NormName] = true
		record, err := buildAuthority(item.ID, input.Authority, actor.ID, now)
		if err != nil {
			return nil, err
		}
		imports = append(imports, PointImport{Point: item, Aliases: aliases, Authority: record})
	}
	return s.repo.Import(ctx, imports)
}

func (s *Service) Update(ctx context.Context, actor account.User, id uuid.UUID, input UpdateInput) (Point, error) {
	if actor.Role != account.RoleAdmin {
		return Point{}, ErrForbidden
	}
	name, normName, description, err := validText(input.Name, input.Description)
	if err != nil {
		return Point{}, err
	}
	return s.repo.Update(ctx, id, name, normName, description, s.now().UTC())
}

func (s *Service) AddAlias(ctx context.Context, actor account.User, pointID uuid.UUID, name string) (Alias, error) {
	if actor.Role != account.RoleAdmin {
		return Alias{}, ErrForbidden
	}
	name = clean(name)
	normName := normalize(name)
	if name == "" || len([]rune(name)) > 80 {
		return Alias{}, invalid("别名长度必须为 1 至 80 个字符")
	}
	item := Alias{
		ID: uuid.New(), PointID: pointID, Name: name, NormName: normName,
		Kind: "ALIAS", CreatedBy: &actor.ID, CreatedAt: s.now().UTC(),
	}
	if err := s.repo.AddAlias(ctx, item); err != nil {
		return Alias{}, err
	}
	return item, nil
}

func (s *Service) DeleteAlias(ctx context.Context, actor account.User, pointID, aliasID uuid.UUID) error {
	if actor.Role != account.RoleAdmin {
		return ErrForbidden
	}
	return s.repo.DeleteAlias(ctx, pointID, aliasID)
}

func (s *Service) SetAuthority(ctx context.Context, actor account.User, pointID uuid.UUID, input AuthorityInput) error {
	if actor.Role != account.RoleAdmin {
		return ErrForbidden
	}
	now := s.now().UTC()
	authority := input.Authority
	if authority == "" {
		authority = AuthorityCommunity
	}
	input.Authority = authority
	record, err := buildAuthority(pointID, input, actor.ID, now)
	if err != nil {
		return err
	}
	return s.repo.SetAuthority(ctx, pointID, authority, record, now)
}

func (s *Service) MyPoints(ctx context.Context, userID uuid.UUID) ([]BoundPoint, error) {
	return s.repo.UserPoints(ctx, userID)
}

func (s *Service) UserPoints(ctx context.Context, handle string) ([]BoundPoint, error) {
	return s.repo.UserPointsByHandle(ctx, strings.TrimSpace(handle))
}

func (s *Service) Bind(ctx context.Context, userID, pointID uuid.UUID, kind CardKind) error {
	if !validKind(kind) {
		return invalid("名片分类无效")
	}
	return s.repo.Bind(ctx, userID, pointID, kind, s.now().UTC())
}

func (s *Service) Unbind(ctx context.Context, userID, pointID uuid.UUID) error {
	return s.repo.Unbind(ctx, userID, pointID)
}

func (s *Service) SuggestMerge(ctx context.Context, userID, sourceID, targetID uuid.UUID, reason string) error {
	reason = clean(reason)
	if sourceID == targetID || len([]rune(reason)) < 5 || len([]rune(reason)) > 500 {
		return invalid("请选择两个不同寰点，并填写 5 至 500 个字符的原因")
	}
	return s.repo.SuggestMerge(ctx, MergeSuggestion{
		ID: uuid.New(), Source: Point{ID: sourceID}, Target: Point{ID: targetID},
		Reason: reason, SubmittedBy: userID, Status: "PENDING", CreatedAt: s.now().UTC(),
	})
}

func (s *Service) MergeSuggestions(ctx context.Context, actor account.User, limit int) ([]MergeSuggestion, error) {
	if actor.Role != account.RoleAdmin {
		return nil, ErrForbidden
	}
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	return s.repo.MergeSuggestions(ctx, limit)
}

func (s *Service) ResolveMerge(ctx context.Context, actor account.User, id uuid.UUID, approve bool) error {
	if actor.Role != account.RoleAdmin {
		return ErrForbidden
	}
	return s.repo.ResolveMerge(ctx, id, actor.ID, approve, s.now().UTC())
}

func buildPoint(input CreateInput, origin Origin, authority Authority, actorID uuid.UUID, now time.Time) (Point, []Alias, error) {
	name, normName, description, err := validText(input.Name, input.Description)
	if err != nil {
		return Point{}, nil, err
	}
	id := uuid.New()
	actor := actorID
	item := Point{
		ID: id, Slug: makeSlug(name, id), Name: name, NormName: normName,
		Description: description, Origin: origin, Authority: authority,
		CreatedBy: &actor, State: StateActive, CreatedAt: now, UpdatedAt: now,
	}
	aliases, err := buildAliases(id, input.Aliases, actorID, normName, now)
	return item, aliases, err
}

func buildAliases(pointID uuid.UUID, values []string, actorID uuid.UUID, canonical string, now time.Time) ([]Alias, error) {
	if len(values) > 10 {
		return nil, invalid("单个寰点最多添加 10 个别名")
	}
	seen := map[string]bool{canonical: true}
	items := make([]Alias, 0, len(values))
	for _, value := range values {
		name := clean(value)
		normName := normalize(name)
		if name == "" || len([]rune(name)) > 80 {
			return nil, invalid("别名长度必须为 1 至 80 个字符")
		}
		if seen[normName] {
			continue
		}
		seen[normName] = true
		actor := actorID
		items = append(items, Alias{
			ID: uuid.New(), PointID: pointID, Name: name, NormName: normName,
			Kind: "ALIAS", CreatedBy: &actor, CreatedAt: now,
		})
	}
	return items, nil
}

func buildAuthority(pointID uuid.UUID, input AuthorityInput, actorID uuid.UUID, now time.Time) (*AuthorityRecord, error) {
	authority := input.Authority
	if authority == "" {
		authority = AuthorityPlatform
	}
	if !validAuthority(authority) {
		return nil, invalid("权威属性无效")
	}
	if authority == AuthorityCommunity {
		return nil, nil
	}
	org := clean(input.Org)
	sourceName := clean(input.SourceName)
	if (authority == AuthorityPublic || authority == AuthorityExternal) && org == "" && sourceName == "" {
		return nil, invalid("公共标准或外部权威必须填写来源机构或来源名称")
	}
	if input.ValidFrom != nil && input.ValidTo != nil && input.ValidTo.Before(*input.ValidFrom) {
		return nil, invalid("依据有效结束日期不能早于开始日期")
	}
	actor := actorID
	return &AuthorityRecord{
		ID: uuid.New(), PointID: pointID, Authority: authority, Org: org,
		SourceName: sourceName, SourceURL: strings.TrimSpace(input.SourceURL),
		ExternalID: clean(input.ExternalID), ValidFrom: input.ValidFrom, ValidTo: input.ValidTo,
		ConfirmedBy: &actor, ConfirmedAt: now, Status: "CURRENT",
		Reason: clean(input.Reason), CreatedAt: now,
	}, nil
}

func validText(rawName, rawDescription string) (string, string, string, error) {
	name := clean(rawName)
	normName := normalize(name)
	description := strings.TrimSpace(rawDescription)
	if name == "" || len([]rune(name)) > 80 {
		return "", "", "", invalid("规范名称长度必须为 1 至 80 个字符")
	}
	if len([]rune(description)) > 1000 {
		return "", "", "", invalid("寰点描述最多 1000 个字符")
	}
	return name, normName, description, nil
}

func normalize(value string) string {
	return strings.ToLower(clean(norm.NFKC.String(value)))
}

func clean(value string) string { return strings.Join(strings.Fields(strings.TrimSpace(value)), " ") }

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
	base := strings.Trim(slugDash.ReplaceAllString(builder.String(), "-"), "-")
	if base == "" {
		base = "point"
	}
	if len([]rune(base)) > 80 {
		base = string([]rune(base)[:80])
	}
	return base + "-" + id.String()[:8]
}

func validOrigin(value Origin) bool {
	return value == OriginUser || value == OriginContent || value == OriginPreset || value == OriginImport
}

func validAuthority(value Authority) bool {
	return value == AuthorityCommunity || value == AuthorityPlatform || value == AuthorityPublic || value == AuthorityExternal
}

func validKind(value CardKind) bool {
	return value == KindInterest || value == KindSkill || value == KindProfession || value == KindField || value == KindOther
}

func IsValidation(err error) bool {
	var validation ValidationError
	return errors.As(err, &validation)
}
