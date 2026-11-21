package point

import (
	"context"
	"time"

	"github.com/google/uuid"
)

type SearchFilter struct {
	Query     string
	Origin    Origin
	Authority Authority
	State     State
	Limit     int
}

type Repo interface {
	Create(context.Context, Point, []Alias, *AuthorityRecord) (Point, error)
	Import(context.Context, []PointImport) ([]Point, error)
	DailyCreated(context.Context, uuid.UUID, time.Time) (int, error)
	Search(context.Context, SearchFilter) ([]Point, error)
	ByID(context.Context, uuid.UUID) (Point, error)
	BySlug(context.Context, string) (Point, error)
	Aliases(context.Context, uuid.UUID) ([]Alias, error)
	Authorities(context.Context, uuid.UUID) ([]AuthorityRecord, error)
	AddAlias(context.Context, Alias) error
	DeleteAlias(context.Context, uuid.UUID, uuid.UUID) error
	Update(context.Context, uuid.UUID, string, string, string, time.Time) (Point, error)
	SetAuthority(context.Context, uuid.UUID, Authority, *AuthorityRecord, time.Time) error
	UserPoints(context.Context, uuid.UUID) ([]BoundPoint, error)
	UserPointsByHandle(context.Context, string) ([]BoundPoint, error)
	Bind(context.Context, uuid.UUID, uuid.UUID, CardKind, time.Time) error
	Unbind(context.Context, uuid.UUID, uuid.UUID) error
	SuggestMerge(context.Context, MergeSuggestion) error
	MergeSuggestions(context.Context, int) ([]MergeSuggestion, error)
	ResolveMerge(context.Context, uuid.UUID, uuid.UUID, bool, time.Time) error
}

type PointImport struct {
	Point     Point
	Aliases   []Alias
	Authority *AuthorityRecord
}
