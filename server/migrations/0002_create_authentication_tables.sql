
CREATE TABLE users (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    name VARCHAR(150) NOT NULL,
    email VARCHAR(254) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    last_login_at DATETIME(3) NULL,
    created_at DATETIME(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3)
        ON UPDATE CURRENT_TIMESTAMP(3),

    PRIMARY KEY (id),

    UNIQUE KEY uq_users_email (email),

    CONSTRAINT chk_users_is_active
        CHECK (is_active IN (0, 1)),

    CONSTRAINT chk_users_name
        CHECK (CHAR_LENGTH(TRIM(name)) > 0),

    CONSTRAINT chk_users_email
        CHECK (CHAR_LENGTH(TRIM(email)) > 0),

    CONSTRAINT chk_users_password_hash
        CHECK (CHAR_LENGTH(password_hash) > 0)
)
ENGINE=InnoDB
DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_general_ci;


CREATE TABLE sessions (
    id VARCHAR(128)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    user_id BIGINT UNSIGNED NULL,
    session_data LONGTEXT NOT NULL,
    idle_expires_at DATETIME(3) NOT NULL,
    absolute_expires_at DATETIME(3) NOT NULL,

    created_at DATETIME(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3),

    updated_at DATETIME(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3)
        ON UPDATE CURRENT_TIMESTAMP(3),

    PRIMARY KEY (id),

    KEY idx_sessions_user_id (user_id),

    KEY idx_sessions_idle_expires_at (
        idle_expires_at
    ),

    KEY idx_sessions_absolute_expires_at (
        absolute_expires_at
    ),

    CONSTRAINT fk_sessions_user_id
        FOREIGN KEY (user_id)
        REFERENCES users (id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT chk_sessions_session_data
        CHECK (JSON_VALID(session_data)),

    CONSTRAINT chk_sessions_expiry
        CHECK (
            idle_expires_at <= absolute_expires_at
        )
)
ENGINE=InnoDB
DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_general_ci;


CREATE TABLE audit_logs (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    actor_user_id BIGINT UNSIGNED NULL,
    action VARCHAR(64) NOT NULL,
    entity_type VARCHAR(64) NOT NULL,
    entity_id VARCHAR(128) NULL,

    request_id CHAR(36)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NULL,

    details LONGTEXT NULL,

    created_at DATETIME(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (id),

    KEY idx_audit_logs_actor_created_at (
        actor_user_id,
        created_at
    ),

    KEY idx_audit_logs_entity (
        entity_type,
        entity_id
    ),

    KEY idx_audit_logs_action_created_at (
        action,
        created_at
    ),

    KEY idx_audit_logs_request_id (
        request_id
    ),

    KEY idx_audit_logs_created_at (
        created_at
    ),

    CONSTRAINT fk_audit_logs_actor_user_id
        FOREIGN KEY (actor_user_id)
        REFERENCES users (id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT chk_audit_logs_details
        CHECK (
            details IS NULL
            OR JSON_VALID(details)
        ),

    CONSTRAINT chk_audit_logs_action
        CHECK (CHAR_LENGTH(TRIM(action)) > 0),

    CONSTRAINT chk_audit_logs_entity_type
        CHECK (CHAR_LENGTH(TRIM(entity_type)) > 0)
)
ENGINE=InnoDB
DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_general_ci;
