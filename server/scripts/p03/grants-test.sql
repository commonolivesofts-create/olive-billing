-- P03 TEST runtime account only. Run as the authorized local database administrator
-- after migration 0003 is applied. No CREATE, ALTER, DROP or global grants.
-- company_assets is append-only (asset replacement inserts a new row).
GRANT SELECT, INSERT, UPDATE ON olive_billing_test.company_settings TO 'olive_billing_test_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE ON olive_billing_test.billing_settings TO 'olive_billing_test_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE ON olive_billing_test.bank_accounts TO 'olive_billing_test_app'@'127.0.0.1';
GRANT SELECT, INSERT ON olive_billing_test.company_assets TO 'olive_billing_test_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE ON olive_billing_test.email_settings TO 'olive_billing_test_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE ON olive_billing_test.tax_settings TO 'olive_billing_test_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE ON olive_billing_test.document_sequences TO 'olive_billing_test_app'@'127.0.0.1';
GRANT INSERT ON olive_billing_test.audit_logs TO 'olive_billing_test_app'@'127.0.0.1';
-- Readiness reads migration history only; never grant writes on schema_migrations.
GRANT SELECT ON olive_billing_test.schema_migrations TO 'olive_billing_test_app'@'127.0.0.1';
