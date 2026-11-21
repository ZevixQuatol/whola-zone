CREATE TABLE domains (
    id uuid PRIMARY KEY,
    slug text NOT NULL UNIQUE,
    name text NOT NULL,
    norm_name text NOT NULL UNIQUE,
    description text NOT NULL,
    created_by uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CHECK (char_length(name) BETWEEN 1 AND 80),
    CHECK (char_length(norm_name) BETWEEN 1 AND 80),
    CHECK (char_length(slug) BETWEEN 1 AND 120),
    CHECK (char_length(description) BETWEEN 1 AND 1000)
);

CREATE INDEX domains_created_idx ON domains (created_at DESC);

CREATE TABLE domain_members (
    domain_id uuid NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    joined_at timestamptz NOT NULL,
    PRIMARY KEY (domain_id, user_id)
);

CREATE INDEX domain_members_user_idx ON domain_members (user_id, joined_at DESC);

CREATE TABLE domain_points (
    domain_id uuid NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
    point_id uuid NOT NULL REFERENCES points(id) ON DELETE CASCADE,
    is_seed boolean NOT NULL DEFAULT false,
    added_at timestamptz NOT NULL,
    PRIMARY KEY (domain_id, point_id)
);

CREATE INDEX domain_points_point_idx ON domain_points (point_id, domain_id);

COMMENT ON TABLE domains IS '用户创建的域';
COMMENT ON COLUMN domains.id IS '域ID';
COMMENT ON COLUMN domains.slug IS '域路由标识';
COMMENT ON COLUMN domains.name IS '域名称';
COMMENT ON COLUMN domains.norm_name IS '域归一名称';
COMMENT ON COLUMN domains.description IS '域描述';
COMMENT ON COLUMN domains.created_by IS '创建用户ID';
COMMENT ON COLUMN domains.created_at IS '创建时间';
COMMENT ON COLUMN domains.updated_at IS '更新时间';

COMMENT ON TABLE domain_members IS '域成员关系';
COMMENT ON COLUMN domain_members.domain_id IS '域ID';
COMMENT ON COLUMN domain_members.user_id IS '成员用户ID';
COMMENT ON COLUMN domain_members.joined_at IS '加入时间';

COMMENT ON TABLE domain_points IS '域与寰点关系';
COMMENT ON COLUMN domain_points.domain_id IS '域ID';
COMMENT ON COLUMN domain_points.point_id IS '寰点ID';
COMMENT ON COLUMN domain_points.is_seed IS '是否为创建时种子寰点';
COMMENT ON COLUMN domain_points.added_at IS '关联时间';
