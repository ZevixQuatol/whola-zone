package point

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

const pointSelect = `
    p.id,p.slug,p.name,p.norm_name,p.description,p.origin,p.authority,p.created_by,
    p.status,p.merged_into,p.preset_key,p.preset_version,p.created_at,p.updated_at,
    (SELECT count(*) FROM user_points up WHERE up.point_id=p.id)`

func (p *PG) Create(ctx context.Context, point Point, aliases []Alias, authority *AuthorityRecord) (Point, error) {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return Point{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := insertPoint(ctx, tx, point, aliases, authority); err != nil {
		return Point{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Point{}, err
	}
	return point, nil
}

func (p *PG) Import(ctx context.Context, imports []PointImport) ([]Point, error) {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	items := make([]Point, 0, len(imports))
	for _, item := range imports {
		if err := insertPoint(ctx, tx, item.Point, item.Aliases, item.Authority); err != nil {
			return nil, err
		}
		items = append(items, item.Point)
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return items, nil
}

func insertPoint(ctx context.Context, tx pgx.Tx, point Point, aliases []Alias, authority *AuthorityRecord) error {
	_, err := tx.Exec(ctx, `
        INSERT INTO points (
            id,slug,name,norm_name,description,origin,authority,created_by,status,
            merged_into,preset_key,preset_version,created_at,updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
		point.ID, point.Slug, point.Name, point.NormName, point.Description,
		point.Origin, point.Authority, point.CreatedBy, point.State, point.MergedInto,
		point.PresetKey, point.PresetVersion, point.CreatedAt, point.UpdatedAt)
	if uniqueViolation(err) {
		return ErrConflict
	}
	if err != nil {
		return fmt.Errorf("insert point: %w", err)
	}
	for _, alias := range aliases {
		if _, err := tx.Exec(ctx, `
            INSERT INTO point_aliases (id,point_id,alias,norm_alias,kind,created_by,created_at)
            VALUES ($1,$2,$3,$4,$5,$6,$7)`, alias.ID, alias.PointID, alias.Name,
			alias.NormName, alias.Kind, alias.CreatedBy, alias.CreatedAt); err != nil {
			if uniqueViolation(err) {
				return ErrConflict
			}
			return fmt.Errorf("insert point alias: %w", err)
		}
	}
	if authority != nil {
		if err := insertAuthority(ctx, tx, *authority); err != nil {
			return err
		}
	}
	return nil
}

func (p *PG) DailyCreated(ctx context.Context, userID uuid.UUID, since time.Time) (int, error) {
	var count int
	err := p.pool.QueryRow(ctx, `
        SELECT count(*) FROM points
        WHERE created_by=$1 AND origin='USER_DEFINED' AND created_at >= $2`, userID, since).Scan(&count)
	return count, err
}

func (p *PG) Search(ctx context.Context, filter SearchFilter) ([]Point, error) {
	state := filter.State
	if state == "" {
		state = StateActive
	}
	rows, err := p.pool.Query(ctx, `
        SELECT `+pointSelect+`
        FROM points p
        WHERE p.status=$1
          AND ($2='' OR p.origin=$2)
          AND ($3='' OR p.authority=$3)
          AND ($4='' OR p.norm_name LIKE '%' || $4 || '%'
               OR EXISTS (SELECT 1 FROM point_aliases pa WHERE pa.point_id=p.id AND pa.norm_alias LIKE '%' || $4 || '%'))
        ORDER BY
          CASE
            WHEN $4<>'' AND p.norm_name=$4 THEN 0
            WHEN $4<>'' AND EXISTS (SELECT 1 FROM point_aliases pa WHERE pa.point_id=p.id AND pa.norm_alias=$4) THEN 1
            WHEN $4<>'' AND p.norm_name LIKE $4 || '%' THEN 2
            ELSE 3
          END,
          p.created_at DESC, p.name
        LIMIT $5`, state, filter.Origin, filter.Authority, filter.Query, filter.Limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := make([]Point, 0)
	for rows.Next() {
		item, err := scanPoint(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (p *PG) ByID(ctx context.Context, id uuid.UUID) (Point, error) {
	return queryPoint(ctx, p.pool, `SELECT `+pointSelect+` FROM points p WHERE p.id=$1`, id)
}

func (p *PG) BySlug(ctx context.Context, slug string) (Point, error) {
	return queryPoint(ctx, p.pool, `SELECT `+pointSelect+` FROM points p WHERE p.slug=$1`, slug)
}

func (p *PG) Aliases(ctx context.Context, pointID uuid.UUID) ([]Alias, error) {
	rows, err := p.pool.Query(ctx, `
        SELECT id,point_id,alias,norm_alias,kind,created_by,created_at
        FROM point_aliases WHERE point_id=$1 ORDER BY alias`, pointID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := make([]Alias, 0)
	for rows.Next() {
		var item Alias
		if err := rows.Scan(&item.ID, &item.PointID, &item.Name, &item.NormName,
			&item.Kind, &item.CreatedBy, &item.CreatedAt); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (p *PG) Authorities(ctx context.Context, pointID uuid.UUID) ([]AuthorityRecord, error) {
	rows, err := p.pool.Query(ctx, `
        SELECT id,point_id,authority,org,source_name,source_url,external_id,
               valid_from,valid_to,confirmed_by,confirmed_at,status,reason,created_at
        FROM point_authorities WHERE point_id=$1
        ORDER BY confirmed_at DESC`, pointID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := make([]AuthorityRecord, 0)
	for rows.Next() {
		var item AuthorityRecord
		if err := rows.Scan(&item.ID, &item.PointID, &item.Authority, &item.Org,
			&item.SourceName, &item.SourceURL, &item.ExternalID, &item.ValidFrom,
			&item.ValidTo, &item.ConfirmedBy, &item.ConfirmedAt, &item.Status,
			&item.Reason, &item.CreatedAt); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (p *PG) AddAlias(ctx context.Context, alias Alias) error {
	_, err := p.pool.Exec(ctx, `
        INSERT INTO point_aliases (id,point_id,alias,norm_alias,kind,created_by,created_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7)`, alias.ID, alias.PointID, alias.Name,
		alias.NormName, alias.Kind, alias.CreatedBy, alias.CreatedAt)
	if uniqueViolation(err) {
		return ErrConflict
	}
	return err
}

func (p *PG) DeleteAlias(ctx context.Context, pointID, aliasID uuid.UUID) error {
	tag, err := p.pool.Exec(ctx, `DELETE FROM point_aliases WHERE id=$1 AND point_id=$2`, aliasID, pointID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (p *PG) Update(ctx context.Context, id uuid.UUID, name, normName, description string, now time.Time) (Point, error) {
	tag, err := p.pool.Exec(ctx, `
        UPDATE points SET name=$2,norm_name=$3,description=$4,updated_at=$5
        WHERE id=$1 AND status='ACTIVE'`, id, name, normName, description, now)
	if uniqueViolation(err) {
		return Point{}, ErrConflict
	}
	if err != nil {
		return Point{}, err
	}
	if tag.RowsAffected() == 0 {
		return Point{}, ErrNotFound
	}
	return p.ByID(ctx, id)
}

func (p *PG) SetAuthority(ctx context.Context, pointID uuid.UUID, authority Authority, record *AuthorityRecord, now time.Time) error {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	tag, err := tx.Exec(ctx, `UPDATE points SET authority=$2,updated_at=$3 WHERE id=$1 AND status='ACTIVE'`, pointID, authority, now)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	if _, err := tx.Exec(ctx, `
        UPDATE point_authorities SET status='REVOKED'
        WHERE point_id=$1 AND status='CURRENT'`, pointID); err != nil {
		return err
	}
	if record != nil {
		if err := insertAuthority(ctx, tx, *record); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

func insertAuthority(ctx context.Context, tx pgx.Tx, item AuthorityRecord) error {
	_, err := tx.Exec(ctx, `
        INSERT INTO point_authorities (
            id,point_id,authority,org,source_name,source_url,external_id,valid_from,
            valid_to,confirmed_by,confirmed_at,status,reason,created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
		item.ID, item.PointID, item.Authority, item.Org, item.SourceName,
		item.SourceURL, item.ExternalID, item.ValidFrom, item.ValidTo,
		item.ConfirmedBy, item.ConfirmedAt, item.Status, item.Reason, item.CreatedAt)
	return err
}

func (p *PG) UserPoints(ctx context.Context, userID uuid.UUID) ([]BoundPoint, error) {
	return p.userPoints(ctx, `WHERE up.user_id=$1 AND p.status='ACTIVE'`, userID)
}

func (p *PG) UserPointsByHandle(ctx context.Context, handle string) ([]BoundPoint, error) {
	return p.userPoints(ctx, `JOIN users u ON u.id=up.user_id WHERE lower(u.handle)=lower($1) AND u.deleted_at IS NULL AND p.status='ACTIVE'`, handle)
}

func (p *PG) userPoints(ctx context.Context, condition string, arg any) ([]BoundPoint, error) {
	rows, err := p.pool.Query(ctx, `
        SELECT `+pointSelect+`,up.kind,up.bound_at
        FROM user_points up
        JOIN points p ON p.id=up.point_id
        `+condition+`
        ORDER BY up.updated_at DESC`, arg)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := make([]BoundPoint, 0)
	for rows.Next() {
		item, err := scanBoundPoint(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (p *PG) Bind(ctx context.Context, userID, pointID uuid.UUID, kind CardKind, now time.Time) error {
	tag, err := p.pool.Exec(ctx, `
        INSERT INTO user_points (user_id,point_id,kind,bound_at,updated_at)
        SELECT $1,p.id,$3,$4,$4 FROM points p WHERE p.id=$2 AND p.status='ACTIVE'
        ON CONFLICT (user_id,point_id) DO UPDATE SET kind=EXCLUDED.kind,updated_at=EXCLUDED.updated_at`,
		userID, pointID, kind, now)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (p *PG) Unbind(ctx context.Context, userID, pointID uuid.UUID) error {
	tag, err := p.pool.Exec(ctx, `DELETE FROM user_points WHERE user_id=$1 AND point_id=$2`, userID, pointID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (p *PG) SuggestMerge(ctx context.Context, item MergeSuggestion) error {
	tag, err := p.pool.Exec(ctx, `
        INSERT INTO point_merge_suggestions (
            id,source_id,target_id,reason,submitted_by,status,created_at
        ) SELECT $1,s.id,t.id,$4,$5,'PENDING',$6
          FROM points s, points t
          WHERE s.id=$2 AND t.id=$3 AND s.status='ACTIVE' AND t.status='ACTIVE'`,
		item.ID, item.Source.ID, item.Target.ID, item.Reason, item.SubmittedBy, item.CreatedAt)
	if uniqueViolation(err) {
		return ErrConflict
	}
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (p *PG) MergeSuggestions(ctx context.Context, limit int) ([]MergeSuggestion, error) {
	rows, err := p.pool.Query(ctx, `
        SELECT ms.id,ms.reason,ms.submitted_by,ms.status,ms.reviewed_by,ms.reviewed_at,ms.created_at,
               `+pointSelectFor("s")+`, `+pointSelectFor("t")+`
        FROM point_merge_suggestions ms
        JOIN points s ON s.id=ms.source_id
        JOIN points t ON t.id=ms.target_id
        ORDER BY CASE WHEN ms.status='PENDING' THEN 0 ELSE 1 END, ms.created_at DESC
        LIMIT $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := make([]MergeSuggestion, 0)
	for rows.Next() {
		var item MergeSuggestion
		if err := rows.Scan(&item.ID, &item.Reason, &item.SubmittedBy, &item.Status,
			&item.ReviewedBy, &item.ReviewedAt, &item.CreatedAt,
			&item.Source.ID, &item.Source.Slug, &item.Source.Name, &item.Source.NormName,
			&item.Source.Description, &item.Source.Origin, &item.Source.Authority,
			&item.Source.CreatedBy, &item.Source.State, &item.Source.MergedInto,
			&item.Source.PresetKey, &item.Source.PresetVersion, &item.Source.CreatedAt, &item.Source.UpdatedAt,
			&item.Target.ID, &item.Target.Slug, &item.Target.Name, &item.Target.NormName,
			&item.Target.Description, &item.Target.Origin, &item.Target.Authority,
			&item.Target.CreatedBy, &item.Target.State, &item.Target.MergedInto,
			&item.Target.PresetKey, &item.Target.PresetVersion, &item.Target.CreatedAt, &item.Target.UpdatedAt); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (p *PG) ResolveMerge(ctx context.Context, suggestionID, reviewerID uuid.UUID, approve bool, now time.Time) error {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var sourceID, targetID uuid.UUID
	err = tx.QueryRow(ctx, `
        SELECT source_id,target_id FROM point_merge_suggestions
        WHERE id=$1 AND status='PENDING' FOR UPDATE`, suggestionID).Scan(&sourceID, &targetID)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	status := "REJECTED"
	if approve {
		if err := mergePoints(ctx, tx, suggestionID, sourceID, targetID, reviewerID, now); err != nil {
			return err
		}
		status = "APPROVED"
	}
	if _, err := tx.Exec(ctx, `
        UPDATE point_merge_suggestions
        SET status=$2,reviewed_by=$3,reviewed_at=$4 WHERE id=$1`,
		suggestionID, status, reviewerID, now); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func mergePoints(ctx context.Context, tx pgx.Tx, suggestionID, sourceID, targetID, reviewerID uuid.UUID, now time.Time) error {
	var sourceName, sourceNorm string
	var sourceState, targetState State
	if err := tx.QueryRow(ctx, `SELECT name,norm_name,status FROM points WHERE id=$1 FOR UPDATE`, sourceID).Scan(&sourceName, &sourceNorm, &sourceState); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}
		return err
	}
	if err := tx.QueryRow(ctx, `SELECT status FROM points WHERE id=$1 FOR UPDATE`, targetID).Scan(&targetState); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}
		return err
	}
	if sourceState != StateActive || targetState != StateActive || sourceID == targetID {
		return ErrInvalid
	}
	if _, err := tx.Exec(ctx, `
        INSERT INTO point_aliases (id,point_id,alias,norm_alias,kind,created_by,created_at)
        VALUES ($1,$2,$3,$4,'FORMER_NAME',$5,$6)
        ON CONFLICT (point_id,norm_alias) DO NOTHING`, uuid.New(), targetID, sourceName, sourceNorm, reviewerID, now); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
        DELETE FROM point_aliases s USING point_aliases t
        WHERE s.point_id=$1 AND t.point_id=$2 AND s.norm_alias=t.norm_alias`, sourceID, targetID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `UPDATE point_aliases SET point_id=$2 WHERE point_id=$1`, sourceID, targetID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
        INSERT INTO user_points (user_id,point_id,kind,bound_at,updated_at)
        SELECT user_id,$2,kind,bound_at,$3 FROM user_points WHERE point_id=$1
        ON CONFLICT (user_id,point_id) DO NOTHING`, sourceID, targetID, now); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `DELETE FROM user_points WHERE point_id=$1`, sourceID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
        UPDATE points SET status='MERGED',merged_into=$2,updated_at=$3 WHERE id=$1`,
		sourceID, targetID, now); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
        UPDATE point_merge_suggestions
        SET status='REJECTED',reviewed_by=$2,reviewed_at=$3
        WHERE id<>$4
          AND status='PENDING' AND (source_id=$1 OR target_id=$1)`,
		sourceID, reviewerID, now, suggestionID); err != nil {
		return err
	}
	return nil
}

func pointSelectFor(alias string) string {
	return alias + `.id,` + alias + `.slug,` + alias + `.name,` + alias + `.norm_name,` +
		alias + `.description,` + alias + `.origin,` + alias + `.authority,` + alias + `.created_by,` +
		alias + `.status,` + alias + `.merged_into,` + alias + `.preset_key,` + alias + `.preset_version,` +
		alias + `.created_at,` + alias + `.updated_at`
}

type rowScanner interface{ Scan(...any) error }

func scanPoint(row rowScanner) (Point, error) {
	var item Point
	err := row.Scan(&item.ID, &item.Slug, &item.Name, &item.NormName, &item.Description,
		&item.Origin, &item.Authority, &item.CreatedBy, &item.State, &item.MergedInto,
		&item.PresetKey, &item.PresetVersion, &item.CreatedAt, &item.UpdatedAt, &item.BoundCount)
	return item, err
}

func scanBoundPoint(row rowScanner) (BoundPoint, error) {
	var item BoundPoint
	err := row.Scan(&item.Point.ID, &item.Point.Slug, &item.Point.Name, &item.Point.NormName,
		&item.Point.Description, &item.Point.Origin, &item.Point.Authority, &item.Point.CreatedBy,
		&item.Point.State, &item.Point.MergedInto, &item.Point.PresetKey, &item.Point.PresetVersion,
		&item.Point.CreatedAt, &item.Point.UpdatedAt, &item.Point.BoundCount, &item.Kind, &item.At)
	return item, err
}

func queryPoint(ctx context.Context, db interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, query string, arg any) (Point, error) {
	item, err := scanPoint(db.QueryRow(ctx, query, arg))
	if errors.Is(err, pgx.ErrNoRows) {
		return Point{}, ErrNotFound
	}
	return item, err
}

func uniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}
