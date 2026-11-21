ALTER TABLE contents
    ADD COLUMN current_version integer NOT NULL DEFAULT 1 CHECK (current_version >= 1);

CREATE TABLE content_versions (
    content_id uuid NOT NULL REFERENCES contents(id) ON DELETE CASCADE,
    version integer NOT NULL CHECK (version >= 1),
    title text NOT NULL DEFAULT '',
    body_md text NOT NULL,
    edited_by uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL,
    PRIMARY KEY (content_id, version),
    CHECK (char_length(title) <= 200),
    CHECK (char_length(body_md) BETWEEN 1 AND 50000)
);

INSERT INTO content_versions (content_id, version, title, body_md, edited_by, created_at)
SELECT id, 1, title, body_md, author_id, created_at FROM contents;

DROP INDEX contents_review_created_idx;

ALTER TABLE contents
    DROP CONSTRAINT contents_title_len,
    DROP CONSTRAINT contents_body_md_len,
    DROP COLUMN title,
    DROP COLUMN body_md,
    DROP COLUMN review_status,
    DROP COLUMN reviewed_by,
    DROP COLUMN reviewed_at;
