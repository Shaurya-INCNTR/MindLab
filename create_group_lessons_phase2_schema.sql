-- =====================================================================
-- Group Lessons schema — Phase 2 additions
-- (skill awards reuse the existing shared student_skill_awards table
--  unmodified; instructor substitution reuses the existing nullable
--  group_class_sessions.instructor_id column unmodified — neither
--  needs schema changes here.)
--
-- IMPORTANT — ISOLATION FROM PRIVATE LESSONS:
--   group_session_notes is entirely new and group-lesson-specific —
--   a 1:1 mirror of lesson_notes, but FK'd to group_class_sessions,
--   never to private_lesson_bookings. No private_lesson_* / lesson_notes
--   table is written to by group-lesson code.
--
--   The ALTER on group_class_sessions only adds nullable columns that
--   group-lesson code owns end to end (cancel/makeup linkage); it does
--   not touch any private-lesson table.
--
-- Idempotent: safe to re-run.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Per-session agenda + instructor notes for group classes.
-- Mirrors lesson_notes (private lessons) 1:1, keyed on session_id
-- instead of booking_id.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS group_session_notes (
  note_id          INT AUTO_INCREMENT PRIMARY KEY,
  session_id       INT NOT NULL,
  agenda_covered   TEXT,
  instructor_notes TEXT,
  updated_by_id    VARCHAR(64),
  updated_by_name  VARCHAR(255),
  created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_group_session_notes_session (session_id),
  KEY idx_group_session_notes_session (session_id),
  CONSTRAINT fk_group_session_notes_session
    FOREIGN KEY (session_id) REFERENCES group_class_sessions(session_id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- Cancellation / makeup-session linkage on group_class_sessions.
-- reschedule_to_session_id lets a cancelled/rescheduled session point
-- forward to the makeup session that replaces it (self-referencing FK,
-- nullable — existing rows are unaffected).
-- ---------------------------------------------------------------------
SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'group_class_sessions'
    AND COLUMN_NAME = 'reschedule_to_session_id'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE group_class_sessions
     ADD COLUMN reschedule_to_session_id INT NULL AFTER instructor_id,
     ADD COLUMN cancellation_reason VARCHAR(255) NULL AFTER reschedule_to_session_id,
     ADD CONSTRAINT fk_group_session_reschedule_to
       FOREIGN KEY (reschedule_to_session_id)
       REFERENCES group_class_sessions(session_id) ON DELETE SET NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
