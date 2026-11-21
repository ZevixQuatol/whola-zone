ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
ALTER TABLE users ALTER COLUMN handle DROP NOT NULL;
ALTER TABLE users ADD COLUMN phone text;

ALTER TABLE users
    ADD CONSTRAINT users_identifier_ck
    CHECK (email IS NOT NULL OR phone IS NOT NULL OR handle IS NOT NULL);

ALTER TABLE users
    ADD CONSTRAINT users_phone_ck
    CHECK (phone IS NULL OR phone ~ '^\+?[1-9][0-9]{6,14}$');

CREATE UNIQUE INDEX users_phone_uq
    ON users (phone)
    WHERE phone IS NOT NULL AND deleted_at IS NULL;

COMMENT ON COLUMN users.phone IS '登录手机号码';
