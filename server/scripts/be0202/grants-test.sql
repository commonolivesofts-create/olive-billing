-- REVIEW ONLY. Run as authorized administrator after migration approval.
GRANT SELECT ON olive_billing_test.users TO 'olive_billing_test_app'@'127.0.0.1';
GRANT UPDATE (password_hash, last_login_at, updated_at) ON olive_billing_test.users TO 'olive_billing_test_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE ON olive_billing_test.sessions TO 'olive_billing_test_app'@'127.0.0.1';
GRANT INSERT ON olive_billing_test.audit_logs TO 'olive_billing_test_app'@'127.0.0.1';
SHOW GRANTS FOR 'olive_billing_test_app'@'127.0.0.1';
