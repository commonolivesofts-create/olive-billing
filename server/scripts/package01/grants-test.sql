-- Review and execute only against authorized local TEST instance as administrator.
GRANT SELECT, INSERT, UPDATE ON olive_billing_test.invoices TO 'olive_billing_test_app'@'127.0.0.1';
GRANT SELECT, INSERT, DELETE ON olive_billing_test.invoice_lines TO 'olive_billing_test_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE ON olive_billing_test.invoice_irn TO 'olive_billing_test_app'@'127.0.0.1';
GRANT SELECT, INSERT ON olive_billing_test.invoice_documents TO 'olive_billing_test_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE ON olive_billing_test.invoice_emails TO 'olive_billing_test_app'@'127.0.0.1';
