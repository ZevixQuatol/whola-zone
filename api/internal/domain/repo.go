package domain

import (
	"context"
	"time"

	"github.com/google/uuid"
)

type Repo interface {
	List(context.Context, string, int) ([]Detail, error)
	BySlug(context.Context, string) (Detail, error)
	Mine(context.Context, uuid.UUID) ([]Detail, error)
	Related(context.Context, uuid.UUID, int) ([]Correlation, error)
	Create(context.Context, Domain, []uuid.UUID) (Detail, error)
	Join(context.Context, uuid.UUID, uuid.UUID, time.Time) error
	Leave(context.Context, uuid.UUID, uuid.UUID) error
}
