package content

import (
	"time"

	"github.com/google/uuid"
)

type Author struct {
	ID     uuid.UUID
	Handle string
	Name   string
}

type Domain struct {
	ID   uuid.UUID
	Slug string
	Name string
}

type Point struct {
	ID        uuid.UUID
	Slug      string
	Name      string
	Origin    string
	Authority string
}

type ReviewStatus string

const (
	ReviewPending  ReviewStatus = "PENDING"
	ReviewApproved ReviewStatus = "APPROVED"
	ReviewRejected ReviewStatus = "REJECTED"
)

type Content struct {
	ID           uuid.UUID
	Slug         string
	Author       Author
	Domain       *Domain
	ParentID     *uuid.UUID
	Title        string
	BodyMD       string
	ReviewStatus ReviewStatus
	ReviewedAt   *time.Time
	ReplyCount   int64
	CreatedAt    time.Time
	UpdatedAt    time.Time
}

type Detail struct {
	Content Content
	Points  []Point
}

type Filter struct {
	Query    string
	DomainID *uuid.UUID
	PointID  *uuid.UUID
	Limit    int
}
