package content

import (
	"context"

	"github.com/google/uuid"
)

type Repo interface {
	List(context.Context, Filter) ([]Detail, error)
	BySlug(context.Context, string) (Detail, error)
	Create(context.Context, Content, []uuid.UUID) (Detail, error)
	Reply(context.Context, string, Content) (Detail, error)
	Replies(context.Context, string, int) ([]Detail, error)
	Delete(context.Context, string, uuid.UUID) error
}
