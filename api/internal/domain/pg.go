package domain

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type PG struct{ pool *pgxpool.Pool }

func NewPG(pool *pgxpool.Pool) *PG { return &PG{pool: pool} }

const domainSelect = `
    d.id,d.slug,d.name,d.norm_name,d.description,d.created_by,d.created_at,d.updated_at,
    (SELECT count(*) FROM domain_members dm WHERE dm.domain_id=d.id)`

func (p *PG) List(ctx context.Context, query string, limit int) ([]Detail, error) {
	rows, err := p.pool.Query(ctx, `
        SELECT `+domainSelect+`
        FROM domains d
        WHERE $1='' OR d.norm_name LIKE '%' || $1 || '%'
        ORDER BY 9 DESC,d.created_at DESC
        LIMIT $2`, query, limit)
	if err != nil {
		return nil, err
	}
	return p.readDetails(ctx, rows)
}

func (p *PG) BySlug(ctx context.Context, slug string) (Detail, error) {
	item, err := scanDomain(p.pool.QueryRow(ctx, `SELECT `+domainSelect+` FROM domains d WHERE d.slug=$1`, slug))
	if errors.Is(err, pgx.ErrNoRows) {
		return Detail{}, ErrNotFound
	}
	if err != nil {
		return Detail{}, err
	}
	points, err := p.seedPoints(ctx, []uuid.UUID{item.ID})
	if err != nil {
		return Detail{}, err
	}
	return Detail{Domain: item, SeedPoints: points[item.ID]}, nil
}

func (p *PG) Mine(ctx context.Context, userID uuid.UUID) ([]Detail, error) {
	rows, err := p.pool.Query(ctx, `
        SELECT `+domainSelect+`
        FROM domains d
        JOIN domain_members mine ON mine.domain_id=d.id AND mine.user_id=$1
        ORDER BY mine.joined_at DESC`, userID)
	if err != nil {
		return nil, err
	}
	return p.readDetails(ctx, rows)
}

func (p *PG) Related(ctx context.Context, pointID uuid.UUID, limit int) ([]Correlation, error) {
	rows, err := p.pool.Query(ctx, `
        SELECT p.id,p.slug,p.name,p.origin,p.authority,count(DISTINCT source.domain_id)
        FROM domain_points source
        JOIN domain_points related
          ON related.domain_id=source.domain_id AND related.point_id<>source.point_id
        JOIN points p ON p.id=related.point_id AND p.status='ACTIVE'
        WHERE source.point_id=$1
        GROUP BY p.id,p.slug,p.name,p.origin,p.authority
        ORDER BY count(DISTINCT source.domain_id) DESC,p.name
        LIMIT $2`, pointID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := make([]Correlation, 0)
	for rows.Next() {
		var item Correlation
		if err := rows.Scan(&item.Point.ID, &item.Point.Slug, &item.Point.Name,
			&item.Point.Origin, &item.Point.Authority, &item.SharedDomains); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (p *PG) Create(ctx context.Context, item Domain, pointIDs []uuid.UUID) (Detail, error) {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return Detail{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	points, err := activePoints(ctx, tx, pointIDs)
	if err != nil {
		return Detail{}, err
	}
	if len(points) != len(pointIDs) {
		return Detail{}, ErrPoint
	}
	if _, err := tx.Exec(ctx, `
        INSERT INTO domains (id,slug,name,norm_name,description,created_by,created_at,updated_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
		item.ID, item.Slug, item.Name, item.NormName, item.Description,
		item.CreatedBy, item.CreatedAt, item.UpdatedAt); err != nil {
		if uniqueViolation(err) {
			return Detail{}, ErrConflict
		}
		return Detail{}, fmt.Errorf("insert domain: %w", err)
	}
	if _, err := tx.Exec(ctx, `
        INSERT INTO domain_members (domain_id,user_id,joined_at) VALUES ($1,$2,$3)`,
		item.ID, *item.CreatedBy, item.CreatedAt); err != nil {
		return Detail{}, fmt.Errorf("insert domain creator membership: %w", err)
	}
	for _, pointID := range pointIDs {
		if _, err := tx.Exec(ctx, `
            INSERT INTO domain_points (domain_id,point_id,is_seed,added_at)
            VALUES ($1,$2,true,$3)`, item.ID, pointID, item.CreatedAt); err != nil {
			return Detail{}, fmt.Errorf("insert domain seed point: %w", err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return Detail{}, err
	}
	byID := make(map[uuid.UUID]Point, len(points))
	for _, point := range points {
		byID[point.ID] = point
	}
	ordered := make([]Point, 0, len(pointIDs))
	for _, id := range pointIDs {
		ordered = append(ordered, byID[id])
	}
	return Detail{Domain: item, SeedPoints: ordered}, nil
}

func (p *PG) Join(ctx context.Context, domainID, userID uuid.UUID, joinedAt time.Time) error {
	var exists bool
	if err := p.pool.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM domains WHERE id=$1)`, domainID).Scan(&exists); err != nil {
		return err
	}
	if !exists {
		return ErrNotFound
	}
	_, err := p.pool.Exec(ctx, `
        INSERT INTO domain_members (domain_id,user_id,joined_at)
        VALUES ($1,$2,$3) ON CONFLICT (domain_id,user_id) DO NOTHING`,
		domainID, userID, joinedAt)
	return err
}

func (p *PG) Leave(ctx context.Context, domainID, userID uuid.UUID) error {
	_, err := p.pool.Exec(ctx, `DELETE FROM domain_members WHERE domain_id=$1 AND user_id=$2`, domainID, userID)
	return err
}

func (p *PG) readDetails(ctx context.Context, rows pgx.Rows) ([]Detail, error) {
	defer rows.Close()
	items := make([]Detail, 0)
	ids := make([]uuid.UUID, 0)
	for rows.Next() {
		item, err := scanDomain(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, Detail{Domain: item})
		ids = append(ids, item.ID)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	points, err := p.seedPoints(ctx, ids)
	if err != nil {
		return nil, err
	}
	for index := range items {
		items[index].SeedPoints = points[items[index].Domain.ID]
	}
	return items, nil
}

func (p *PG) seedPoints(ctx context.Context, domainIDs []uuid.UUID) (map[uuid.UUID][]Point, error) {
	result := make(map[uuid.UUID][]Point, len(domainIDs))
	if len(domainIDs) == 0 {
		return result, nil
	}
	rows, err := p.pool.Query(ctx, `
        SELECT dp.domain_id,p.id,p.slug,p.name,p.origin,p.authority
        FROM domain_points dp
        JOIN points p ON p.id=dp.point_id
        WHERE dp.domain_id=ANY($1) AND dp.is_seed
        ORDER BY dp.added_at,p.name`, domainIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var domainID uuid.UUID
		var point Point
		if err := rows.Scan(&domainID, &point.ID, &point.Slug, &point.Name, &point.Origin, &point.Authority); err != nil {
			return nil, err
		}
		result[domainID] = append(result[domainID], point)
	}
	return result, rows.Err()
}

func activePoints(ctx context.Context, tx pgx.Tx, ids []uuid.UUID) ([]Point, error) {
	rows, err := tx.Query(ctx, `
        SELECT id,slug,name,origin,authority
        FROM points WHERE id=ANY($1) AND status='ACTIVE'`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := make([]Point, 0, len(ids))
	for rows.Next() {
		var item Point
		if err := rows.Scan(&item.ID, &item.Slug, &item.Name, &item.Origin, &item.Authority); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

type rowScanner interface{ Scan(...any) error }

func scanDomain(row rowScanner) (Domain, error) {
	var item Domain
	err := row.Scan(&item.ID, &item.Slug, &item.Name, &item.NormName,
		&item.Description, &item.CreatedBy, &item.CreatedAt, &item.UpdatedAt,
		&item.MemberCount)
	return item, err
}

func uniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}
