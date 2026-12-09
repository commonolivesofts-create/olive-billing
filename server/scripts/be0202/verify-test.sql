-- Read-only administrator inspection, after explicit test migration approval.
SELECT VERSION();
SELECT version, filename, checksum, status FROM olive_billing_test.schema_migrations ORDER BY version;
SHOW CREATE TABLE olive_billing_test.users;
SHOW CREATE TABLE olive_billing_test.sessions;
SHOW CREATE TABLE olive_billing_test.audit_logs;
SHOW GRANTS FOR 'olive_billing_test_app'@'127.0.0.1';
SELECT TABLE_NAME, CONSTRAINT_NAME, CONSTRAINT_TYPE FROM information_schema.TABLE_CONSTRAINTS
WHERE TABLE_SCHEMA='olive_billing_test' ORDER BY TABLE_NAME, CONSTRAINT_NAME;
