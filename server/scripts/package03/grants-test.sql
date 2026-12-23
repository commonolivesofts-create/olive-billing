-- Authorized TEST only. Existing invoice document/email/IRN grants cover their new columns.
GRANT SELECT, INSERT, UPDATE ON olive_billing_test.invoice_payments TO 'olive_billing_test_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE ON olive_billing_test.adjustment_notes TO 'olive_billing_test_app'@'127.0.0.1';
GRANT SELECT, INSERT, DELETE ON olive_billing_test.adjustment_note_lines TO 'olive_billing_test_app'@'127.0.0.1';
