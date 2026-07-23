-- =====================================================================
-- Session-token authentication — user_sessions table
--
-- CROSS-CUTTING INFRASTRUCTURE NOTE:
--   This table (and the session_auth.py module that reads/writes it) is
--   shared, cross-cutting auth infrastructure used by BOTH Private Lesson
--   and Group Lesson routes — same category as the existing shared Users/
--   lesson_types/instructors tables. This is a deliberate, documented
--   exception to the "Group Lessons stays isolated from Private Lesson
--   tables" rule: there is exactly one login flow and one session model
--   for the whole app.
--
-- Stores only a SHA-256 hash of each bearer token (never the raw token),
-- so a database read alone can never yield a usable credential.
--
-- Idempotent: safe to re-run.
-- =====================================================================

CREATE TABLE IF NOT EXISTS user_sessions (
  session_id    BIGINT AUTO_INCREMENT PRIMARY KEY,
  token_hash    CHAR(64) NOT NULL,              -- SHA-256(token) hex digest
  users_id      VARCHAR(36) NOT NULL,           -- matches Users.users_id (varchar(36))
  user_type     VARCHAR(20) NOT NULL,           -- snapshot of Users.user_type at login
  is_admin      TINYINT(1) NOT NULL DEFAULT 0,  -- snapshot of (Users.admin_user='Y') at login
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  expires_at    TIMESTAMP NOT NULL,
  revoked_at    TIMESTAMP NULL DEFAULT NULL,
  user_agent    VARCHAR(255) NULL,
  UNIQUE KEY uq_user_sessions_token_hash (token_hash),
  KEY idx_user_sessions_users_id (users_id),
  KEY idx_user_sessions_expires_at (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
