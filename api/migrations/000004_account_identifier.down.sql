DROP INDEX IF EXISTS users_phone_uq;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_phone_ck;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_identifier_ck;

UPDATE users
SET email = id::text || '@rollback.local'
WHERE email IS NULL;

UPDATE users
SET handle = 'user_' || substring(replace(id::text, '-', ''), 1, 12)
WHERE handle IS NULL;

ALTER TABLE users ALTER COLUMN email SET NOT NULL;
ALTER TABLE users ALTER COLUMN handle SET NOT NULL;
ALTER TABLE users DROP COLUMN phone;
