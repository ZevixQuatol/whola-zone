package point

import (
	"time"

	"github.com/google/uuid"
)

type Origin string

const (
	OriginUser    Origin = "USER_DEFINED"
	OriginContent Origin = "CONTENT_DERIVED"
	OriginPreset  Origin = "SYSTEM_PRESET"
	OriginImport  Origin = "SYSTEM_IMPORTED"
)

type Authority string

const (
	AuthorityCommunity Authority = "COMMUNITY"
	AuthorityPlatform  Authority = "PLATFORM"
	AuthorityPublic    Authority = "PUBLIC_STANDARD"
	AuthorityExternal  Authority = "EXTERNAL_AUTHORITY"
)

type State string

const (
	StateActive   State = "ACTIVE"
	StateMerged   State = "MERGED"
	StateDisabled State = "DISABLED"
)

type CardKind string

const (
	KindInterest   CardKind = "INTEREST"
	KindSkill      CardKind = "SKILL"
	KindProfession CardKind = "PROFESSION"
	KindField      CardKind = "FIELD"
	KindOther      CardKind = "OTHER"
)

type Point struct {
	ID            uuid.UUID
	Slug          string
	Name          string
	NormName      string
	Description   string
	Origin        Origin
	Authority     Authority
	CreatedBy     *uuid.UUID
	State         State
	MergedInto    *uuid.UUID
	PresetKey     *string
	PresetVersion int
	CreatedAt     time.Time
	UpdatedAt     time.Time
	BoundCount    int64
}

type Alias struct {
	ID        uuid.UUID
	PointID   uuid.UUID
	Name      string
	NormName  string
	Kind      string
	CreatedBy *uuid.UUID
	CreatedAt time.Time
}

type AuthorityRecord struct {
	ID          uuid.UUID
	PointID     uuid.UUID
	Authority   Authority
	Org         string
	SourceName  string
	SourceURL   string
	ExternalID  string
	ValidFrom   *time.Time
	ValidTo     *time.Time
	ConfirmedBy *uuid.UUID
	ConfirmedAt time.Time
	Status      string
	Reason      string
	CreatedAt   time.Time
}

type BoundPoint struct {
	Point Point
	Kind  CardKind
	At    time.Time
}

type MergeSuggestion struct {
	ID          uuid.UUID
	Source      Point
	Target      Point
	Reason      string
	SubmittedBy uuid.UUID
	Status      string
	ReviewedBy  *uuid.UUID
	ReviewedAt  *time.Time
	CreatedAt   time.Time
}

type Detail struct {
	Point       Point
	Aliases     []Alias
	Authorities []AuthorityRecord
}
