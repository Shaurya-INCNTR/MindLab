-- =====================================================================
-- MindLab Curriculum + Booking Notes schema
-- Phase 1 of the Levels / Skills / Badges / Notes feature set.
--
-- Tables created (all idempotent via IF NOT EXISTS):
--   1. lesson_type_levels      - levels per subject (e.g. Chess Beginner..Elite)
--   2. lesson_type_skills      - skills/badges per level (e.g. Math/Fractions)
--   3. student_skill_awards    - one row per badge awarded to a learner
--   4. booking_subject_notes   - per (student, dependent, subject) admin/staff note
--                                shared across ALL of that learner's bookings of
--                                that subject regardless of instructor.
--
-- Seed: Chess levels (Beginner, Advanced Beginner, Intermediate,
--                     Advanced Intermediate, Elite).
--
-- NULL-safe uniqueness: MySQL treats NULL values as distinct, so we use a
-- generated column "dependent_key = IFNULL(dependent_id, 0)" to allow a single
-- row per (student, dependent OR self-as-student, ...).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Levels per lesson type
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lesson_type_levels (
  level_id     INT AUTO_INCREMENT PRIMARY KEY,
  type_id      INT NOT NULL,
  name         VARCHAR(100) NOT NULL,
  description  TEXT,
  sort_order   INT NOT NULL DEFAULT 0,
  is_active    TINYINT(1) NOT NULL DEFAULT 1,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_type_name (type_id, name),
  KEY idx_type_sort (type_id, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 2. Skills (badges) per level
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lesson_type_skills (
  skill_id     INT AUTO_INCREMENT PRIMARY KEY,
  level_id     INT NOT NULL,
  name         VARCHAR(150) NOT NULL,
  description  TEXT,
  icon         VARCHAR(60) NOT NULL DEFAULT 'ribbon-outline',  -- Ionicons name
  badge_color  VARCHAR(20) NOT NULL DEFAULT '#16a34a',          -- hex
  sort_order   INT NOT NULL DEFAULT 0,
  is_active    TINYINT(1) NOT NULL DEFAULT 1,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_level_name (level_id, name),
  KEY idx_level_sort (level_id, sort_order),
  CONSTRAINT fk_skill_level FOREIGN KEY (level_id)
    REFERENCES lesson_type_levels(level_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 3. Badge awards per learner
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS student_skill_awards (
  award_id                 INT AUTO_INCREMENT PRIMARY KEY,
  student_id               VARCHAR(64) NOT NULL,
  dependent_id             INT NULL,
  dependent_key            INT AS (IFNULL(dependent_id, 0)) STORED,
  skill_id                 INT NOT NULL,
  awarded_by_instructor_id INT NULL,
  awarded_at               TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  notes                    TEXT,
  UNIQUE KEY uq_learner_skill (student_id, dependent_key, skill_id),
  KEY idx_skill (skill_id),
  KEY idx_student (student_id),
  KEY idx_dependent (dependent_id),
  CONSTRAINT fk_award_skill FOREIGN KEY (skill_id)
    REFERENCES lesson_type_skills(skill_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 4. Per-(learner, subject) shared admin/staff/instructor notes
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS booking_subject_notes (
  note_id            INT AUTO_INCREMENT PRIMARY KEY,
  student_id         VARCHAR(64) NOT NULL,
  dependent_id       INT NULL,
  dependent_key      INT AS (IFNULL(dependent_id, 0)) STORED,
  type_id            INT NOT NULL,
  note               TEXT,
  updated_by_user_id VARCHAR(64) NULL,
  updated_by_name    VARCHAR(160) NULL,
  created_at         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_learner_subject (student_id, dependent_key, type_id),
  KEY idx_student_type (student_id, type_id),
  KEY idx_type (type_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- =====================================================================
-- Seed: Chess levels
-- Skipped silently if a 'Chess' lesson type does not exist.
-- Idempotent via INSERT IGNORE on uq_type_name (existing rows are kept
-- so any admin edits to descriptions are preserved across re-runs).
-- =====================================================================
INSERT IGNORE INTO lesson_type_levels (type_id, name, description, sort_order)
SELECT chess.type_id, s.name, s.description, s.sort_order
FROM (SELECT type_id FROM lesson_types WHERE name = 'Chess' LIMIT 1) AS chess
CROSS JOIN (
  SELECT 'Beginner'              AS name, 'Learning the board, pieces and basic moves.'                     AS description, 1 AS sort_order
  UNION ALL SELECT 'Advanced Beginner',     'Comfortable with all rules; building tactical awareness.',                  2
  UNION ALL SELECT 'Intermediate',          'Strong tactics; learning openings, middlegame plans and basic endgames.',   3
  UNION ALL SELECT 'Advanced Intermediate', 'Studying positional play, complex endgames and tournament preparation.',    4
  UNION ALL SELECT 'Elite',                 'Advanced strategy, deep calculation, and competitive rated tournament play.', 5
) AS s;
