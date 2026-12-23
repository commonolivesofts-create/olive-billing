-- Package 03: append-only receipt history and versioned correction documents.
CREATE TABLE invoice_payments (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 invoice_id BIGINT UNSIGNED NOT NULL,
 receipt_date DATE NOT NULL,
 received_amount DECIMAL(20,2) NOT NULL,
 tds_amount DECIMAL(20,2) NOT NULL,
 received_inr DECIMAL(20,2) NULL,
 payment_mode VARCHAR(25) NOT NULL,
 reference VARCHAR(200) NULL,
 notes VARCHAR(2000) NULL,
 status ENUM('ACTIVE','REVERSED') NOT NULL DEFAULT 'ACTIVE',
 reversed_at DATETIME(3) NULL,
 reversal_date DATE NULL,
 reversal_reason VARCHAR(500) NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 request_key CHAR(36) NOT NULL UNIQUE,
 KEY idx_payment_invoice(invoice_id,status),
 CONSTRAINT fk_payment_invoice FOREIGN KEY(invoice_id) REFERENCES invoices(id),
 CONSTRAINT ck_payment_amount CHECK(received_amount>=0 AND tds_amount>=0 AND received_amount+tds_amount>0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE adjustment_notes (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 invoice_id BIGINT UNSIGNED NOT NULL,
 type ENUM('CREDIT','DEBIT') NOT NULL,
 note_date DATE NOT NULL,
 financial_year CHAR(7) NOT NULL,
 note_no VARCHAR(16) NULL,
 reason VARCHAR(500) NOT NULL,
 currency CHAR(3) NOT NULL,
 status ENUM('DRAFT','PENDING_IRN','ISSUED') NOT NULL DEFAULT 'DRAFT',
 version INT UNSIGNED NOT NULL DEFAULT 1,
 taxable_total DECIMAL(20,2) NOT NULL,
 tax_total DECIMAL(20,2) NOT NULL,
 total DECIMAL(20,2) NOT NULL,
 payload JSON NOT NULL,
 issued_snapshot JSON NULL,
 issued_at DATETIME(3) NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 UNIQUE KEY uq_adjustment_number(financial_year,note_no),
 KEY idx_adjustment_invoice(invoice_id,status,type),
 CONSTRAINT fk_adjustment_invoice FOREIGN KEY(invoice_id) REFERENCES invoices(id),
 CONSTRAINT ck_adjustment_total CHECK(total>0 AND taxable_total>0 AND tax_total>=0),
 CONSTRAINT ck_adjustment_status CHECK((status='DRAFT' AND note_no IS NULL AND issued_snapshot IS NULL) OR (status<>'DRAFT' AND note_no IS NOT NULL AND issued_snapshot IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE adjustment_note_lines (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 note_id BIGINT UNSIGNED NOT NULL,
 invoice_line_id BIGINT UNSIGNED NOT NULL,
 description VARCHAR(2000) NOT NULL,
 sac_code VARCHAR(6) NULL,
 quantity DECIMAL(18,6) NULL,
 taxable_amount DECIMAL(20,2) NOT NULL,
 gst_rate DECIMAL(9,6) NOT NULL,
 cgst_amount DECIMAL(20,2) NOT NULL,
 sgst_utgst_amount DECIMAL(20,2) NOT NULL,
 igst_amount DECIMAL(20,2) NOT NULL,
 line_total DECIMAL(20,2) NOT NULL,
 UNIQUE KEY uq_note_line(note_id,invoice_line_id),
 CONSTRAINT fk_note_line_note FOREIGN KEY(note_id) REFERENCES adjustment_notes(id),
 CONSTRAINT fk_note_line_source FOREIGN KEY(invoice_line_id) REFERENCES invoice_lines(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
ALTER TABLE invoice_documents DROP FOREIGN KEY fk_document_invoice;
ALTER TABLE invoice_documents MODIFY invoice_id BIGINT UNSIGNED NULL, ADD adjustment_note_id BIGINT UNSIGNED NULL UNIQUE,
 ADD CONSTRAINT fk_document_invoice FOREIGN KEY(invoice_id) REFERENCES invoices(id),
 ADD CONSTRAINT fk_document_note FOREIGN KEY(adjustment_note_id) REFERENCES adjustment_notes(id),
 ADD CONSTRAINT ck_document_owner CHECK((invoice_id IS NULL) <> (adjustment_note_id IS NULL));
ALTER TABLE invoice_emails DROP FOREIGN KEY fk_email_invoice;
ALTER TABLE invoice_emails MODIFY invoice_id BIGINT UNSIGNED NULL, ADD adjustment_note_id BIGINT UNSIGNED NULL,
 ADD KEY idx_email_note(adjustment_note_id,id),
 ADD CONSTRAINT fk_email_invoice FOREIGN KEY(invoice_id) REFERENCES invoices(id),
 ADD CONSTRAINT fk_email_note FOREIGN KEY(adjustment_note_id) REFERENCES adjustment_notes(id),
 ADD CONSTRAINT ck_email_owner CHECK((invoice_id IS NULL) <> (adjustment_note_id IS NULL));
ALTER TABLE invoice_irn DROP FOREIGN KEY fk_irn_invoice;
ALTER TABLE invoice_irn MODIFY invoice_id BIGINT UNSIGNED NULL, ADD adjustment_note_id BIGINT UNSIGNED NULL UNIQUE,
 ADD CONSTRAINT fk_irn_invoice FOREIGN KEY(invoice_id) REFERENCES invoices(id),
 ADD CONSTRAINT fk_irn_note FOREIGN KEY(adjustment_note_id) REFERENCES adjustment_notes(id),
 ADD CONSTRAINT ck_irn_owner CHECK((invoice_id IS NULL) <> (adjustment_note_id IS NULL));
