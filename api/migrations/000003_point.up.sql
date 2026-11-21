CREATE TABLE points (
    id uuid PRIMARY KEY,
    slug text NOT NULL UNIQUE,
    name text NOT NULL,
    norm_name text NOT NULL UNIQUE,
    description text NOT NULL DEFAULT '',
    origin text NOT NULL CHECK (origin IN ('USER_DEFINED', 'CONTENT_DERIVED', 'SYSTEM_PRESET', 'SYSTEM_IMPORTED')),
    authority text NOT NULL DEFAULT 'COMMUNITY' CHECK (authority IN ('COMMUNITY', 'PLATFORM', 'PUBLIC_STANDARD', 'EXTERNAL_AUTHORITY')),
    created_by uuid REFERENCES users(id) ON DELETE SET NULL,
    status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'MERGED', 'DISABLED')),
    merged_into uuid REFERENCES points(id) ON DELETE RESTRICT,
    preset_key text UNIQUE,
    preset_version integer NOT NULL DEFAULT 0 CHECK (preset_version >= 0),
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CHECK (char_length(name) BETWEEN 1 AND 80),
    CHECK (char_length(norm_name) BETWEEN 1 AND 80),
    CHECK (char_length(slug) BETWEEN 1 AND 120),
    CHECK (char_length(description) <= 1000),
    CHECK ((status = 'MERGED') = (merged_into IS NOT NULL)),
    CHECK (merged_into IS NULL OR merged_into <> id)
);

CREATE INDEX points_discovery_idx ON points (status, created_at DESC);
CREATE INDEX points_origin_idx ON points (origin, status);

CREATE TABLE point_aliases (
    id uuid PRIMARY KEY,
    point_id uuid NOT NULL REFERENCES points(id) ON DELETE CASCADE,
    alias text NOT NULL,
    norm_alias text NOT NULL,
    kind text NOT NULL DEFAULT 'ALIAS' CHECK (kind IN ('ALIAS', 'FORMER_NAME')),
    created_by uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL,
    UNIQUE (point_id, norm_alias),
    CHECK (char_length(alias) BETWEEN 1 AND 80),
    CHECK (char_length(norm_alias) BETWEEN 1 AND 80)
);

CREATE INDEX point_aliases_search_idx ON point_aliases (norm_alias);

CREATE TABLE point_authorities (
    id uuid PRIMARY KEY,
    point_id uuid NOT NULL REFERENCES points(id) ON DELETE CASCADE,
    authority text NOT NULL CHECK (authority IN ('PLATFORM', 'PUBLIC_STANDARD', 'EXTERNAL_AUTHORITY')),
    org text NOT NULL DEFAULT '',
    source_name text NOT NULL DEFAULT '',
    source_url text NOT NULL DEFAULT '',
    external_id text NOT NULL DEFAULT '',
    valid_from date,
    valid_to date,
    confirmed_by uuid REFERENCES users(id) ON DELETE SET NULL,
    confirmed_at timestamptz NOT NULL,
    status text NOT NULL DEFAULT 'CURRENT' CHECK (status IN ('CURRENT', 'REVOKED')),
    reason text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL,
    CHECK (char_length(org) <= 160),
    CHECK (char_length(source_name) <= 200),
    CHECK (char_length(source_url) <= 1000),
    CHECK (char_length(external_id) <= 200),
    CHECK (char_length(reason) <= 500),
    CHECK (valid_to IS NULL OR valid_from IS NULL OR valid_to >= valid_from)
);

CREATE UNIQUE INDEX point_authorities_current_uq
    ON point_authorities (point_id) WHERE status = 'CURRENT';

CREATE TABLE point_merge_suggestions (
    id uuid PRIMARY KEY,
    source_id uuid NOT NULL REFERENCES points(id) ON DELETE CASCADE,
    target_id uuid NOT NULL REFERENCES points(id) ON DELETE CASCADE,
    reason text NOT NULL,
    submitted_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at timestamptz,
    created_at timestamptz NOT NULL,
    CHECK (source_id <> target_id),
    CHECK (char_length(reason) BETWEEN 5 AND 500),
    CHECK ((status = 'PENDING') = (reviewed_at IS NULL))
);

CREATE UNIQUE INDEX point_merge_suggestions_pending_uq
    ON point_merge_suggestions (source_id, target_id, submitted_by)
    WHERE status = 'PENDING';

CREATE TABLE user_points (
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    point_id uuid NOT NULL REFERENCES points(id) ON DELETE CASCADE,
    kind text NOT NULL DEFAULT 'INTEREST' CHECK (kind IN ('INTEREST', 'SKILL', 'PROFESSION', 'FIELD', 'OTHER')),
    bound_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    PRIMARY KEY (user_id, point_id)
);

CREATE INDEX user_points_point_idx ON user_points (point_id, bound_at DESC);

COMMENT ON TABLE points IS '寰点';
COMMENT ON COLUMN points.id IS '寰点ID';
COMMENT ON COLUMN points.slug IS '路由标识';
COMMENT ON COLUMN points.name IS '规范名称';
COMMENT ON COLUMN points.norm_name IS '归一名称';
COMMENT ON COLUMN points.description IS '寰点描述';
COMMENT ON COLUMN points.origin IS '产生方式';
COMMENT ON COLUMN points.authority IS '当前权威属性';
COMMENT ON COLUMN points.created_by IS '创建用户ID';
COMMENT ON COLUMN points.status IS '寰点状态';
COMMENT ON COLUMN points.merged_into IS '合并目标寰点ID';
COMMENT ON COLUMN points.preset_key IS '系统预设稳定标识';
COMMENT ON COLUMN points.preset_version IS '系统预设版本';
COMMENT ON COLUMN points.created_at IS '创建时间';
COMMENT ON COLUMN points.updated_at IS '更新时间';

COMMENT ON TABLE point_aliases IS '寰点别名';
COMMENT ON COLUMN point_aliases.id IS '别名ID';
COMMENT ON COLUMN point_aliases.point_id IS '寰点ID';
COMMENT ON COLUMN point_aliases.alias IS '别名';
COMMENT ON COLUMN point_aliases.norm_alias IS '归一别名';
COMMENT ON COLUMN point_aliases.kind IS '别名类型';
COMMENT ON COLUMN point_aliases.created_by IS '创建用户ID';
COMMENT ON COLUMN point_aliases.created_at IS '创建时间';

COMMENT ON TABLE point_authorities IS '寰点权威依据历史';
COMMENT ON COLUMN point_authorities.id IS '权威依据ID';
COMMENT ON COLUMN point_authorities.point_id IS '寰点ID';
COMMENT ON COLUMN point_authorities.authority IS '权威属性';
COMMENT ON COLUMN point_authorities.org IS '来源机构';
COMMENT ON COLUMN point_authorities.source_name IS '来源名称';
COMMENT ON COLUMN point_authorities.source_url IS '来源链接';
COMMENT ON COLUMN point_authorities.external_id IS '外部标识';
COMMENT ON COLUMN point_authorities.valid_from IS '有效开始日期';
COMMENT ON COLUMN point_authorities.valid_to IS '有效结束日期';
COMMENT ON COLUMN point_authorities.confirmed_by IS '确认用户ID';
COMMENT ON COLUMN point_authorities.confirmed_at IS '确认时间';
COMMENT ON COLUMN point_authorities.status IS '依据状态';
COMMENT ON COLUMN point_authorities.reason IS '变更原因';
COMMENT ON COLUMN point_authorities.created_at IS '创建时间';

COMMENT ON TABLE point_merge_suggestions IS '寰点同义合并建议';
COMMENT ON COLUMN point_merge_suggestions.id IS '建议ID';
COMMENT ON COLUMN point_merge_suggestions.source_id IS '待合并寰点ID';
COMMENT ON COLUMN point_merge_suggestions.target_id IS '目标寰点ID';
COMMENT ON COLUMN point_merge_suggestions.reason IS '建议原因';
COMMENT ON COLUMN point_merge_suggestions.submitted_by IS '提交用户ID';
COMMENT ON COLUMN point_merge_suggestions.status IS '处理状态';
COMMENT ON COLUMN point_merge_suggestions.reviewed_by IS '审核用户ID';
COMMENT ON COLUMN point_merge_suggestions.reviewed_at IS '审核时间';
COMMENT ON COLUMN point_merge_suggestions.created_at IS '创建时间';

COMMENT ON TABLE user_points IS '用户寰点名片关系';
COMMENT ON COLUMN user_points.user_id IS '用户ID';
COMMENT ON COLUMN user_points.point_id IS '寰点ID';
COMMENT ON COLUMN user_points.kind IS '名片分类';
COMMENT ON COLUMN user_points.bound_at IS '绑定时间';
COMMENT ON COLUMN user_points.updated_at IS '更新时间';

INSERT INTO points (
    id, slug, name, norm_name, description, origin, authority,
    status, preset_key, preset_version, created_at, updated_at
) VALUES
    ('10000000-0000-4000-8000-000000000001', 'go', 'Go', 'go', '简洁、高效并支持并发的编程语言。', 'SYSTEM_PRESET', 'PLATFORM', 'ACTIVE', 'dev.language.go', 1, now(), now()),
    ('10000000-0000-4000-8000-000000000002', 'java', 'Java', 'java', '面向对象、跨平台的通用编程语言。', 'SYSTEM_PRESET', 'PLATFORM', 'ACTIVE', 'dev.language.java', 1, now(), now()),
    ('10000000-0000-4000-8000-000000000003', 'javascript', 'JavaScript', 'javascript', 'Web 与全栈开发常用的编程语言。', 'SYSTEM_PRESET', 'PLATFORM', 'ACTIVE', 'dev.language.javascript', 1, now(), now()),
    ('10000000-0000-4000-8000-000000000004', 'python', 'Python', 'python', '强调可读性并拥有丰富生态的编程语言。', 'SYSTEM_PRESET', 'PLATFORM', 'ACTIVE', 'dev.language.python', 1, now(), now()),
    ('10000000-0000-4000-8000-000000000005', 'gin', 'Gin', 'gin', 'Go 语言的轻量级 Web 框架。', 'SYSTEM_PRESET', 'PLATFORM', 'ACTIVE', 'dev.framework.gin', 1, now(), now()),
    ('10000000-0000-4000-8000-000000000006', 'spring-boot', 'Spring Boot', 'spring boot', 'Java 生态中的应用开发框架。', 'SYSTEM_PRESET', 'PLATFORM', 'ACTIVE', 'dev.framework.spring_boot', 1, now(), now()),
    ('10000000-0000-4000-8000-000000000007', 'react', 'React', 'react', '用于构建用户界面的 JavaScript 库。', 'SYSTEM_PRESET', 'PLATFORM', 'ACTIVE', 'dev.framework.react', 1, now(), now()),
    ('10000000-0000-4000-8000-000000000008', 'next-js', 'Next.js', 'next.js', '基于 React 的全栈 Web 框架。', 'SYSTEM_PRESET', 'PLATFORM', 'ACTIVE', 'dev.framework.nextjs', 1, now(), now()),
    ('10000000-0000-4000-8000-000000000009', 'postgresql', 'PostgreSQL', 'postgresql', '功能完整的开源关系型数据库。', 'SYSTEM_PRESET', 'PLATFORM', 'ACTIVE', 'dev.database.postgresql', 1, now(), now()),
    ('10000000-0000-4000-8000-000000000010', 'mysql', 'MySQL', 'mysql', '广泛使用的关系型数据库。', 'SYSTEM_PRESET', 'PLATFORM', 'ACTIVE', 'dev.database.mysql', 1, now(), now()),
    ('10000000-0000-4000-8000-000000000011', 'redis', 'Redis', 'redis', '面向缓存与实时场景的内存数据存储。', 'SYSTEM_PRESET', 'PLATFORM', 'ACTIVE', 'dev.database.redis', 1, now(), now()),
    ('10000000-0000-4000-8000-000000000012', 'distributed-systems', '分布式系统', '分布式系统', '由多个独立节点协同工作的系统架构方向。', 'SYSTEM_PRESET', 'PLATFORM', 'ACTIVE', 'dev.direction.distributed_systems', 1, now(), now()),
    ('10000000-0000-4000-8000-000000000013', 'microservices', '微服务', '微服务', '将系统按业务能力拆分为独立服务的架构方式。', 'SYSTEM_PRESET', 'PLATFORM', 'ACTIVE', 'dev.direction.microservices', 1, now(), now()),
    ('10000000-0000-4000-8000-000000000014', 'frontend-development', '前端开发', '前端开发', '构建用户界面与浏览器交互的开发方向。', 'SYSTEM_PRESET', 'PLATFORM', 'ACTIVE', 'dev.direction.frontend', 1, now(), now()),
    ('10000000-0000-4000-8000-000000000015', 'backend-development', '后端开发', '后端开发', '构建服务端业务、数据与接口的开发方向。', 'SYSTEM_PRESET', 'PLATFORM', 'ACTIVE', 'dev.direction.backend', 1, now(), now()),
    ('10000000-0000-4000-8000-000000000016', 'git', 'Git', 'git', '分布式版本控制工具。', 'SYSTEM_PRESET', 'PLATFORM', 'ACTIVE', 'dev.tool.git', 1, now(), now()),
    ('10000000-0000-4000-8000-000000000017', 'docker', 'Docker', 'docker', '应用容器化与交付平台。', 'SYSTEM_PRESET', 'PLATFORM', 'ACTIVE', 'dev.platform.docker', 1, now(), now()),
    ('10000000-0000-4000-8000-000000000018', 'kubernetes', 'Kubernetes', 'kubernetes', '容器编排与集群管理平台。', 'SYSTEM_PRESET', 'PLATFORM', 'ACTIVE', 'dev.platform.kubernetes', 1, now(), now())
ON CONFLICT (preset_key) DO UPDATE SET
    name = EXCLUDED.name,
    norm_name = EXCLUDED.norm_name,
    description = EXCLUDED.description,
    preset_version = EXCLUDED.preset_version,
    updated_at = EXCLUDED.updated_at;

INSERT INTO point_aliases (id,point_id,alias,norm_alias,kind,created_at) VALUES
    ('11000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'JS', 'js', 'ALIAS', now()),
    ('11000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000008', 'NextJS', 'nextjs', 'ALIAS', now()),
    ('11000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000009', 'Postgres', 'postgres', 'ALIAS', now()),
    ('11000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000018', 'K8s', 'k8s', 'ALIAS', now())
ON CONFLICT (point_id,norm_alias) DO UPDATE SET alias=EXCLUDED.alias;

INSERT INTO point_authorities (
    id,point_id,authority,org,source_name,confirmed_at,status,reason,created_at
)
SELECT
    ('12000000-0000-4000-8000-' || lpad(row_number() OVER (ORDER BY p.preset_key)::text, 12, '0'))::uuid,
    p.id,'PLATFORM','寰官方','开发者冷启动寰点 v1',now(),'CURRENT','系统预设初始化',now()
FROM points p
WHERE p.origin='SYSTEM_PRESET'
  AND NOT EXISTS (
      SELECT 1 FROM point_authorities pa WHERE pa.point_id=p.id AND pa.status='CURRENT'
  );
