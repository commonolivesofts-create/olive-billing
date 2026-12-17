-- P03 settings. Prepared for review only; do not execute without approval.
CREATE TABLE company_settings (
 id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
 payload JSON NOT NULL,
 updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
 CONSTRAINT chk_company_singleton CHECK (id = 1),
 CONSTRAINT chk_company_payload CHECK (JSON_VALID(payload))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE billing_settings (
 id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
 payload JSON NOT NULL,
 updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
 CONSTRAINT chk_billing_singleton CHECK (id = 1),
 CONSTRAINT chk_billing_payload CHECK (JSON_VALID(payload))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE document_sequences (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 document_type VARCHAR(16) NOT NULL,
 financial_year CHAR(7) NOT NULL,
 prefix VARCHAR(12) NOT NULL,
 next_number BIGINT UNSIGNED NOT NULL,
 last_issued_number BIGINT UNSIGNED NULL,
 UNIQUE KEY uq_document_series (document_type, financial_year),
 CONSTRAINT chk_sequence_positive CHECK (next_number >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE bank_accounts (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 payload JSON NOT NULL,
 is_default TINYINT(1) NOT NULL DEFAULT 0,
 default_slot TINYINT GENERATED ALWAYS AS (CASE WHEN is_default = 1 THEN 1 ELSE NULL END) STORED,
 UNIQUE KEY uq_one_default_bank (default_slot),
 CONSTRAINT chk_bank_payload CHECK (JSON_VALID(payload)),
 CONSTRAINT chk_bank_default CHECK (is_default IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE tax_settings (
 id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
 payload JSON NOT NULL,
 CONSTRAINT chk_tax_singleton CHECK (id = 1),
 CONSTRAINT chk_tax_payload CHECK (JSON_VALID(payload))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE email_settings (
 id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
 payload JSON NOT NULL,
 encrypted_password TEXT NULL,
 CONSTRAINT chk_email_singleton CHECK (id = 1),
 CONSTRAINT chk_email_payload CHECK (JSON_VALID(payload))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE company_assets (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 kind ENUM('logo','signature') NOT NULL,
 mime_type VARCHAR(20) NOT NULL,
 bytes LONGBLOB NOT NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
