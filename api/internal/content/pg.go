package content

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type PG struct{ pool *pgxpool.Pool }

func NewPG(pool *pgxpool.Pool) *PG { return &PG{pool: pool} }

const contentSelect = `
    c.id,c.slug,c.author_id,u.handle,u.display_name,
    c.domain_id,d.slug,d.name,c.parent_id,
    c.title,c.body_md,c.review_status,c.reviewed_at,c.created_at,c.updated_at,
    (SELECT count(*) FROM contents reply
        WHERE reply.parent_id=c.id AND reply.review_status='APPROVED')`

func (p *PG) List(ctx context.Context, filter Filter) ([]Detail, error) {
	rows, err := p.pool.Query(ctx, `
        SELECT `+contentSelect+`
        FROM contents c
        JOIN users u ON u.id=c.author_id
        LEFT JOIN domains d ON d.id=c.domain_id
        WHERE c.parent_id IS NULL AND c.review_status='APPROVED'
          AND ($1='' OR c.title ILIKE '%' || $1 || '%' OR c.body_md ILIKE '%' || $1 || '%')
          AND ($2::uuid IS NULL OR c.domain_id=$2)
          AND ($3::uuid IS NULL OR EXISTS (
              SELECT 1 FROM content_points cp WHERE cp.content_id=c.id AND cp.point_id=$3
          ))
        ORDER BY c.created_at DESC
        LIMIT $4`, filter.Query, filter.DomainID, filter.PointID, filter.Limit)
	if err != nil {
		return nil, err
	}
	return p.readDetails(ctx, rows)
}

func (p *PG) BySlug(ctx context.Context, slug string) (Detail, error) {
	item, err := scanContent(p.pool.QueryRow(ctx, `
        SELECT `+contentSelect+`
        FROM contents c
        JOIN users u ON u.id=c.author_id
        LEFT JOIN domains d ON d.id=c.domain_id
        WHERE c.slug=$1 AND c.review_status='APPROVED'`, slug))
	if errors.Is(err, pgx.ErrNoRows) {
		return Detail{}, ErrNotFound
	}
	if err != nil {
		return Detail{}, err
	}
	points, err := p.points(ctx, []uuid.UUID{item.ID})
	if err != nil {
		return Detail{}, err
	}
	return Detail{Content: item, Points: points[item.ID]}, nil
}

func (p *PG) Create(ctx context.Context, item Content, pointIDs []uuid.UUID) (Detail, error) {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return Detail{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if err := validateDomain(ctx, tx, item.Domain, item.Author.ID); err != nil {
		return Detail{}, err
	}
	if err := validatePoints(ctx, tx, pointIDs); err != nil {
		return Detail{}, err
	}
	if err := insertContent(ctx, tx, item, pointIDs); err != nil {
		return Detail{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Detail{}, err
	}
	return p.BySlug(ctx, item.Slug)
}

func (p *PG) Reply(ctx context.Context, parentSlug string, item Content) (Detail, error) {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return Detail{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var parentID uuid.UUID
	var domainID *uuid.UUID
	err = tx.QueryRow(ctx, `
        SELECT id,domain_id FROM contents
        WHERE slug=$1 AND parent_id IS NULL AND review_status='APPROVED'
        FOR SHARE`, parentSlug).Scan(&parentID, &domainID)
	if errors.Is(err, pgx.ErrNoRows) {
		return Detail{}, ErrNotFound
	}
	if err != nil {
		return Detail{}, err
	}
	item.ParentID = &parentID
	item.Domain = domainRef(domainID)
	if err := validateDomain(ctx, tx, item.Domain, item.Author.ID); err != nil {
		return Detail{}, err
	}
	rows, err := tx.Query(ctx, `SELECT point_id FROM content_points WHERE content_id=$1`, parentID)
	if err != nil {
		return Detail{}, err
	}
	pointIDs := make([]uuid.UUID, 0)
	for rows.Next() {
		var pointID uuid.UUID
		if err := rows.Scan(&pointID); err != nil {
			rows.Close()
			return Detail{}, err
		}
		pointIDs = append(pointIDs, pointID)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return Detail{}, err
	}
	rows.Close()
	if err := insertContent(ctx, tx, item, pointIDs); err != nil {
		return Detail{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Detail{}, err
	}
	return p.BySlug(ctx, item.Slug)
}

func (p *PG) Replies(ctx context.Context, slug string, limit int) ([]Detail, error) {
	var parentID uuid.UUID
	err := p.pool.QueryRow(ctx, `
        SELECT id FROM contents
        WHERE slug=$1 AND parent_id IS NULL AND review_status='APPROVED'`, slug).Scan(&parentID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	rows, err := p.pool.Query(ctx, `
        SELECT `+contentSelect+`
        FROM contents c
        JOIN users u ON u.id=c.author_id
        LEFT JOIN domains d ON d.id=c.domain_id
        WHERE c.parent_id=$1 AND c.review_status='APPROVED'
        ORDER BY c.created_at
        LIMIT $2`, parentID, limit)
	if err != nil {
		return nil, err
	}
	return p.readDetails(ctx, rows)
}

func insertContent(ctx context.Context, tx pgx.Tx, item Content, pointIDs []uuid.UUID) error {
	var domainID *uuid.UUID
	if item.Domain != nil {
		domainID = &item.Domain.ID
	}
	_, err := tx.Exec(ctx, `
        INSERT INTO contents (
            id,slug,author_id,domain_id,parent_id,title,body_md,
            review_status,reviewed_at,created_at,updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
		item.ID, item.Slug, item.Author.ID, domainID, item.ParentID,
		item.Title, item.BodyMD, item.ReviewStatus, item.ReviewedAt,
		item.CreatedAt, item.UpdatedAt)
	if uniqueViolation(err) {
		return ErrConflict
	}
	if err != nil {
		return fmt.Errorf("insert content: %w", err)
	}
	for _, pointID := range pointIDs {
		if _, err := tx.Exec(ctx, `
            INSERT INTO content_points (content_id,point_id,added_at) VALUES ($1,$2,$3)`,
			item.ID, pointID, item.CreatedAt); err != nil {
			return fmt.Errorf("insert content point: %w", err)
		}
	}
	return nil
}

func (p *PG) Delete(ctx context.Context, slug string, userID uuid.UUID) error {
	result, err := p.pool.Exec(ctx, `DELETE FROM contents WHERE slug=$1 AND author_id=$2`, slug, userID)
	if err != nil {
		return err
	}
	if result.RowsAffected() > 0 {
		return nil
	}
	var exists bool
	if err := p.pool.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM contents WHERE slug=$1)`, slug).Scan(&exists); err != nil {
		return err
	}
	if exists {
		return ErrForbidden
	}
	return ErrNotFound
}

func validateDomain(ctx context.Context, tx pgx.Tx, item *Domain, userID uuid.UUID) error {
	if item == nil {
		return nil
	}
	var exists, member bool
	if err := tx.QueryRow(ctx, `
        SELECT
          EXISTS (SELECT 1 FROM domains WHERE id=$1),
          EXISTS (SELECT 1 FROM domain_members WHERE domain_id=$1 AND user_id=$2)`,
		item.ID, userID).Scan(&exists, &member); err != nil {
		return err
	}
	if !exists {
		return ErrDomain
	}
	if !member {
		return ErrDomainMember
	}
	return nil
}

func validatePoints(ctx context.Context, tx pgx.Tx, ids []uuid.UUID) error {
	var count int
	if err := tx.QueryRow(ctx, `
        SELECT count(*) FROM points WHERE id=ANY($1) AND status='ACTIVE'`, ids).Scan(&count); err != nil {
		return err
	}
	if count != len(ids) {
		return ErrPoint
	}
	return nil
}

func (p *PG) readDetails(ctx context.Context, rows pgx.Rows) ([]Detail, error) {
	defer rows.Close()
	items := make([]Detail, 0)
	ids := make([]uuid.UUID, 0)
	for rows.Next() {
		item, err := scanContent(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, Detail{Content: item})
		ids = append(ids, item.ID)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	points, err := p.points(ctx, ids)
	if err != nil {
		return nil, err
	}
	for index := range items {
		items[index].Points = points[items[index].Content.ID]
	}
	return items, nil
}

func (p *PG) points(ctx context.Context, contentIDs []uuid.UUID) (map[uuid.UUID][]Point, error) {
	result := make(map[uuid.UUID][]Point, len(contentIDs))
	if len(contentIDs) == 0 {
		return result, nil
	}
	rows, err := p.pool.Query(ctx, `
        SELECT cp.content_id,p.id,p.slug,p.name,p.origin,p.authority
        FROM content_points cp
        JOIN points p ON p.id=cp.point_id
        WHERE cp.content_id=ANY($1)
        ORDER BY cp.added_at,p.name`, contentIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var contentID uuid.UUID
		var point Point
		if err := rows.Scan(&contentID, &point.ID, &point.Slug, &point.Name,
			&point.Origin, &point.Authority); err != nil {
			return nil, err
		}
		result[contentID] = append(result[contentID], point)
	}
	return result, rows.Err()
}

type rowScanner interface{ Scan(...any) error }

func scanContent(row rowScanner) (Content, error) {
	var item Content
	var domainID *uuid.UUID
	var domainSlug, domainName *string
	err := row.Scan(
		&item.ID, &item.Slug, &item.Author.ID, &item.Author.Handle, &item.Author.Name,
		&domainID, &domainSlug, &domainName, &item.ParentID,
		&item.Title, &item.BodyMD, &item.ReviewStatus, &item.ReviewedAt,
		&item.CreatedAt, &item.UpdatedAt, &item.ReplyCount,
	)
	if domainID != nil {
		item.Domain = &Domain{ID: *domainID, Slug: value(domainSlug), Name: value(domainName)}
	}
	return item, err
}

func value(item *string) string {
	if item == nil {
		return ""
	}
	return *item
}

func uniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}
