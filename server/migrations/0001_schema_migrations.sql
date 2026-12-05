
CREATE TABLE IF NOT EXISTS schema_migrations (
    version VARCHAR(4) NOT NULL,
    filename VARCHAR(255) NOT NULL,
    checksum CHAR(64) NOT NULL,
    status VARCHAR(20) NOT NULL,
    started_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    applied_at DATETIME(3) NULL,

    PRIMARY KEY (version),

    UNIQUE KEY uq_schema_migrations_filename (filename),

    CONSTRAINT chk_schema_migrations_status
        CHECK (status IN ('PENDING', 'APPLIED'))
)
ENGINE=InnoDB
DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_general_ci;
