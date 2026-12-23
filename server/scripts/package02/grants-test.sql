-- Review before running; authorized TEST database only, restricted runtime grants.
GRANT SELECT, INSERT, UPDATE ON olive_billing_test.billing_plans TO 'olive_billing_test_app'@'127.0.0.1';
GRANT SELECT, INSERT, DELETE ON olive_billing_test.billing_plan_lines TO 'olive_billing_test_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE ON olive_billing_test.billing_cycles TO 'olive_billing_test_app'@'127.0.0.1';
GRANT SELECT, INSERT ON olive_billing_test.billing_plan_events TO 'olive_billing_test_app'@'127.0.0.1';
