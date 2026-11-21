ALTER TABLE contents
    ADD COLUMN title text,
    ADD COLUMN body_md text,
    ADD COLUMN review_status text NOT NULL DEFAULT 'APPROVED'
        CHECK (review_status IN ('PENDING', 'APPROVED', 'REJECTED')),
    ADD COLUMN reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN reviewed_at timestamptz;

UPDATE contents c
SET title = v.title,
    body_md = v.body_md,
    reviewed_at = c.created_at
FROM content_versions v
WHERE v.content_id = c.id AND v.version = c.current_version;

ALTER TABLE contents
    ALTER COLUMN title SET NOT NULL,
    ALTER COLUMN body_md SET NOT NULL,
    ADD CONSTRAINT contents_title_len CHECK (char_length(title) <= 200),
    ADD CONSTRAINT contents_body_md_len CHECK (char_length(body_md) BETWEEN 1 AND 50000),
    DROP COLUMN current_version;

DROP TABLE content_versions;

CREATE INDEX contents_review_created_idx
    ON contents (review_status, created_at DESC)
    WHERE parent_id IS NULL;

COMMENT ON COLUMN contents.title IS '主题标题，回复为空';
COMMENT ON COLUMN contents.body_md IS '不可修改的Markdown正文';
COMMENT ON COLUMN contents.review_status IS '审核状态，当前发布时默认通过';
COMMENT ON COLUMN contents.reviewed_by IS '审核用户ID，自动通过时为空';
COMMENT ON COLUMN contents.reviewed_at IS '审核完成时间';
