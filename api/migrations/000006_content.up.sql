CREATE TABLE contents (
    id uuid PRIMARY KEY,
    slug text NOT NULL UNIQUE,
    author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    domain_id uuid REFERENCES domains(id) ON DELETE SET NULL,
    parent_id uuid REFERENCES contents(id) ON DELETE CASCADE,
    current_version integer NOT NULL DEFAULT 1 CHECK (current_version >= 1),
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CHECK (char_length(slug) BETWEEN 1 AND 220)
);

CREATE INDEX contents_root_created_idx ON contents (created_at DESC) WHERE parent_id IS NULL;
CREATE INDEX contents_author_idx ON contents (author_id, created_at DESC);
CREATE INDEX contents_domain_idx ON contents (domain_id, created_at DESC) WHERE domain_id IS NOT NULL;
CREATE INDEX contents_parent_idx ON contents (parent_id, created_at) WHERE parent_id IS NOT NULL;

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

CREATE TABLE content_points (
    content_id uuid NOT NULL REFERENCES contents(id) ON DELETE CASCADE,
    point_id uuid NOT NULL REFERENCES points(id) ON DELETE CASCADE,
    added_at timestamptz NOT NULL,
    PRIMARY KEY (content_id, point_id)
);

CREATE INDEX content_points_point_idx ON content_points (point_id, content_id);

COMMENT ON TABLE contents IS '用户发布的内容及回复';
COMMENT ON COLUMN contents.id IS '内容ID';
COMMENT ON COLUMN contents.slug IS '内容路由标识';
COMMENT ON COLUMN contents.author_id IS '内容作者用户ID';
COMMENT ON COLUMN contents.domain_id IS '内容归属域ID，空值表示直接归属寰';
COMMENT ON COLUMN contents.parent_id IS '父内容ID，空值表示主题内容';
COMMENT ON COLUMN contents.current_version IS '当前版本号';
COMMENT ON COLUMN contents.created_at IS '首次发布时间';
COMMENT ON COLUMN contents.updated_at IS '最后更新时间';

COMMENT ON TABLE content_versions IS '内容Markdown版本';
COMMENT ON COLUMN content_versions.content_id IS '内容ID';
COMMENT ON COLUMN content_versions.version IS '版本号';
COMMENT ON COLUMN content_versions.title IS '主题标题，回复为空';
COMMENT ON COLUMN content_versions.body_md IS 'Markdown正文';
COMMENT ON COLUMN content_versions.edited_by IS '版本编辑用户ID';
COMMENT ON COLUMN content_versions.created_at IS '版本创建时间';

COMMENT ON TABLE content_points IS '内容与寰点关系';
COMMENT ON COLUMN content_points.content_id IS '内容ID';
COMMENT ON COLUMN content_points.point_id IS '寰点ID';
COMMENT ON COLUMN content_points.added_at IS '关联时间';
