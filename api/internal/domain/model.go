package domain

import (
	"time"

	"github.com/google/uuid"
)

type Domain struct {
	ID          uuid.UUID
	Slug        string
	Name        string
	NormName    string
	Description string
	CreatedBy   *uuid.UUID
	CreatedAt   time.Time
	UpdatedAt   time.Time
	MemberCount int64
}

type Point struct {
	ID        uuid.UUID
	Slug      string
	Name      string
	Origin    string
	Authority string
}

type Detail struct {
	Domain     Domain
	SeedPoints []Point
}

type Correlation struct {
	Point         Point
	SharedDomains int64
}
