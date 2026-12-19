-- TEST runtime account only. Run as the authorized local database administrator
-- after 0004 is applied. No CREATE, ALTER, DROP, DELETE or global grants.
GRANT SELECT, INSERT, UPDATE ON olive_billing_test.customers TO 'olive_billing_test_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE ON olive_billing_test.tax_rates TO 'olive_billing_test_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE ON olive_billing_test.services TO 'olive_billing_test_app'@'127.0.0.1';
-- Readiness reads migration history only; never grant writes on schema_migrations.
GRANT SELECT ON olive_billing_test.schema_migrations TO 'olive_billing_test_app'@'127.0.0.1';
