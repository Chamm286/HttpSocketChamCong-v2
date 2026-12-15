-- ============================================================
-- HttpSocketChamCong — nâng cấp FaceID: lưu challenge / token /
-- desktop session / audit log vào MySQL.
--
-- Script này CHỈ THÊM bảng mới (CREATE TABLE IF NOT EXISTS).
-- Không DROP, không ALTER bất kỳ bảng cũ nào:
--   users, face_profiles, chamcong, leave_requests, work_shifts, work_notes
--
-- Chạy 1 lần nếu database đã import từ bản trước:
--   mysql -h 127.0.0.1 -P 3307 -u root -p chamcong_db < database/face_persistence.sql
-- ============================================================

USE chamcong_db;

CREATE TABLE IF NOT EXISTS face_challenges (
    id           VARCHAR(36)  NOT NULL,
    username     VARCHAR(50)  NOT NULL,
    action       VARCHAR(16)  NOT NULL,
    status       VARCHAR(16)  NOT NULL DEFAULT 'WAITING',
    created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    consumed_at  TIMESTAMP    NULL,
    client_ip    VARCHAR(64)  NULL,
    user_agent   VARCHAR(255) NULL,
    PRIMARY KEY (id),
    INDEX idx_face_challenge_user (username, action),
    INDEX idx_face_challenge_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS face_tokens (
    token        VARCHAR(36)  NOT NULL,
    username     VARCHAR(50)  NOT NULL,
    action       VARCHAR(16)  NOT NULL,
    score        DOUBLE       NULL,
    liveness     DOUBLE       NULL,
    image        MEDIUMTEXT   NULL,
    status       VARCHAR(16)  NOT NULL DEFAULT 'ISSUED',
    created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    consumed_at  TIMESTAMP    NULL,
    client_ip    VARCHAR(64)  NULL,
    user_agent   VARCHAR(255) NULL,
    PRIMARY KEY (token),
    INDEX idx_face_token_user (username, action),
    INDEX idx_face_token_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS face_sessions (
    id           VARCHAR(36)  NOT NULL,
    username     VARCHAR(50)  NOT NULL,
    action       VARCHAR(16)  NOT NULL,
    challenge_id VARCHAR(36)  NULL,
    status       VARCHAR(16)  NOT NULL DEFAULT 'WAITING',
    message      VARCHAR(512) NULL,
    score        DOUBLE       NULL,
    distance     DOUBLE       NULL,
    face_token   VARCHAR(36)  NULL,
    created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP    NULL,
    client_ip    VARCHAR(64)  NULL,
    user_agent   VARCHAR(255) NULL,
    PRIMARY KEY (id),
    INDEX idx_face_session_user (username, action),
    INDEX idx_face_session_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS face_verification_logs (
    id            BIGINT       NOT NULL AUTO_INCREMENT,
    username      VARCHAR(50)  NULL,
    action        VARCHAR(16)  NULL,
    event         VARCHAR(48)  NOT NULL,
    result        VARCHAR(16)  NOT NULL DEFAULT 'INFO',
    message       VARCHAR(512) NULL,
    score         DOUBLE       NULL,
    distance      DOUBLE       NULL,
    liveness      DOUBLE       NULL,
    detection     DOUBLE       NULL,
    challenge_id  VARCHAR(36)  NULL,
    session_id    VARCHAR(36)  NULL,
    face_token    VARCHAR(36)  NULL,
    http_method   VARCHAR(10)  NULL,
    http_path     VARCHAR(255) NULL,
    http_version  VARCHAR(10)  NULL,
    status_code   INT          NULL,
    remote_addr   VARCHAR(64)  NULL,
    user_agent    VARCHAR(255) NULL,
    keep_alive    TINYINT(1)   NULL,
    request_trace MEDIUMTEXT   NULL,
    created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    INDEX idx_face_log_user (username, created_at),
    INDEX idx_face_log_event (event, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SELECT 'FaceID persistence tables are ready.' AS status;
