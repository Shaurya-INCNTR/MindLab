-- =====================================================================
-- Group Lessons schema (Phase 1 / MVP — GL-01 through GL-10)
--
-- IMPORTANT — ISOLATION FROM PRIVATE LESSONS:
--   These tables are entirely new and group-lesson-specific. They are
--   NEVER written to by any private-lesson code path, and no
--   private_lesson_* / lesson_packages / time_slot_bookings /
--   booking_cart table is written to by group-lesson code.
--
--   They DO read-reference (FK only, never mutate) the following
--   shared lookup/identity tables that already back Private Lessons:
--     - lesson_types            (Subject catalog: Chess, Python, ...)
--     - lesson_type_levels      (curriculum levels per subject)
--     - instructors             (instructor roster)
--     - Users / student_dependents (learner & parent identity)
--   Sharing these avoids a duplicate "Chess"/"Python"/instructor
--   catalog that would drift out of sync over time. A skill/badge a
--   learner earns belongs to the learner, not the lesson format, so
--   lesson_type_levels / lesson_type_skills / student_skill_awards
--   are reused (read-only in Phase 1; Phase 2 may extend additively).
--
-- Tables created (all idempotent via IF NOT EXISTS):
--   1. group_seasons                 - Level 1: time container
--   2. group_classes                 - Level 3: specific class offering
--   3. group_class_enrollments       - Level 4: multi-student roster
--   4. group_lesson_package_purchases- the single 10-lesson package purchase
--   5. group_class_sessions          - individual session occurrences (calendar backbone)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Seasons — time container (Fall 2026, Summer Camp Week 3, etc.)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS group_seasons (
  season_id              INT AUTO_INCREMENT PRIMARY KEY,
  name                   VARCHAR(100) NOT NULL,
  season_type            ENUM('school', 'summer_camp') NOT NULL DEFAULT 'school',
  start_date             DATE NOT NULL,
  end_date               DATE NOT NULL,
  registration_opens_at  DATE NULL,
  registration_closes_at DATE NULL,
  is_active              TINYINT(1) NOT NULL DEFAULT 1,
  notes                  TEXT,
  created_at             TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at             TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_season_name (name),
  KEY idx_season_dates (start_date, end_date),
  KEY idx_season_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 2. Classes — Level 3 "Class Level": a specific offering
--    (e.g. "Beginner Chess — Saturdays 11:00", Fall 2026)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS group_classes (
  class_id               INT AUTO_INCREMENT PRIMARY KEY,
  season_id              INT NOT NULL,
  type_id                INT NOT NULL,                 -- FK -> lesson_types (Subject; read-only ref)
  level_id               INT NULL,                     -- FK -> lesson_type_levels (nullable; not every subject is leveled)
  name                   VARCHAR(150) NOT NULL,        -- e.g. "Beginner Chess"
  description            TEXT,
  instructor_id          INT NULL,                     -- FK -> instructors (nullable: assigned later, GL-07 / placeholder support)
  day_of_week            ENUM('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday') NOT NULL,
  start_time             TIME NOT NULL,
  session_duration_minutes INT NOT NULL DEFAULT 60,
  total_sessions         INT NOT NULL DEFAULT 10,      -- GL-03: single 10-lesson package type
  start_date             DATE NOT NULL,                -- first session date (derived from season + day_of_week)
  end_date               DATE NULL,                    -- last session date (derived once sessions are generated)
  min_students           INT NOT NULL DEFAULT 3,       -- GL-08: below this, effectively a private lesson
  max_students           INT NOT NULL DEFAULT 12,      -- GL-08: hard cap
  price                  DECIMAL(10,2) NOT NULL DEFAULT 0.00,  -- price for the full 10-lesson package
  status                 ENUM('draft','open','full','in_progress','completed','cancelled') NOT NULL DEFAULT 'draft',
  created_by             VARCHAR(36) NULL,
  created_at             TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at             TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_class_season_type (season_id, type_id),
  KEY idx_class_instructor (instructor_id),
  KEY idx_class_status (status),
  KEY idx_class_level (level_id),
  CONSTRAINT fk_group_class_season FOREIGN KEY (season_id)
    REFERENCES group_seasons(season_id) ON DELETE CASCADE,
  CONSTRAINT fk_group_class_type FOREIGN KEY (type_id)
    REFERENCES lesson_types(type_id),
  CONSTRAINT fk_group_class_level FOREIGN KEY (level_id)
    REFERENCES lesson_type_levels(level_id) ON DELETE SET NULL,
  CONSTRAINT fk_group_class_instructor FOREIGN KEY (instructor_id)
    REFERENCES instructors(instructor_id) ON DELETE SET NULL,
  CONSTRAINT chk_group_class_size CHECK (min_students >= 1 AND max_students >= min_students)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 3. Enrollments — Level 4 "Students": multi-student roster per class
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS group_class_enrollments (
  enrollment_id          INT AUTO_INCREMENT PRIMARY KEY,
  class_id               INT NOT NULL,
  student_id             VARCHAR(36) NOT NULL,         -- FK -> Users (account holder / parent)
  dependent_id           INT NULL,                     -- FK -> student_dependents (nullable: enrolling self vs. a child)
  dependent_key          INT AS (IFNULL(dependent_id, 0)) STORED,
  status                 ENUM('enrolled','waitlisted','dropped','completed') NOT NULL DEFAULT 'enrolled',
  package_purchase_id    INT NULL,                     -- FK -> group_lesson_package_purchases
  enrolled_at            TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  dropped_at             TIMESTAMP NULL,
  notes                  TEXT,
  created_at             TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at             TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_class_learner (class_id, student_id, dependent_key),
  KEY idx_enrollment_student (student_id),
  KEY idx_enrollment_dependent (dependent_id),
  KEY idx_enrollment_status (status),
  KEY idx_enrollment_purchase (package_purchase_id),
  CONSTRAINT fk_group_enrollment_class FOREIGN KEY (class_id)
    REFERENCES group_classes(class_id) ON DELETE CASCADE,
  -- No ON DELETE CASCADE here: dependent_id feeds the dependent_key generated
  -- column above, and MySQL forbids CASCADE/SET NULL/SET DEFAULT actions on a
  -- generated column's base columns (errno 1215 at CREATE TABLE time). Default
  -- RESTRICT also matches the existing fk_booking_dependent convention.
  CONSTRAINT fk_group_enrollment_dependent FOREIGN KEY (dependent_id)
    REFERENCES student_dependents(dependent_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 4. Package purchases — the single 10-lesson package (GL-03)
--    Deliberately separate from student_package_purchases/lesson_packages:
--    those model per-instructor-tier private-lesson bundles with
--    "remaining_classes" depletion semantics that don't apply to a
--    fixed-roster, fixed-schedule group class.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS group_lesson_package_purchases (
  purchase_id            INT AUTO_INCREMENT PRIMARY KEY,
  class_id               INT NOT NULL,
  student_id             VARCHAR(36) NOT NULL,
  dependent_id           INT NULL,
  total_sessions         INT NOT NULL DEFAULT 10,
  price_paid             DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  payment_status         ENUM('pending','paid','refunded','partial') NOT NULL DEFAULT 'pending',
  payment_method         ENUM('cash','card','paypal','other','pending') NULL,
  purchased_at           TIMESTAMP NULL,
  created_at             TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at             TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_purchase_class (class_id),
  KEY idx_purchase_student (student_id),
  KEY idx_purchase_dependent (dependent_id),
  KEY idx_purchase_payment_status (payment_status),
  CONSTRAINT fk_group_purchase_class FOREIGN KEY (class_id)
    REFERENCES group_classes(class_id) ON DELETE CASCADE,
  CONSTRAINT fk_group_purchase_dependent FOREIGN KEY (dependent_id)
    REFERENCES student_dependents(dependent_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Now that group_lesson_package_purchases exists, attach the FK from enrollments to it.
ALTER TABLE group_class_enrollments
  ADD CONSTRAINT fk_group_enrollment_purchase FOREIGN KEY (package_purchase_id)
    REFERENCES group_lesson_package_purchases(purchase_id) ON DELETE SET NULL;

-- ---------------------------------------------------------------------
-- 5. Sessions — individual occurrences; the calendar backbone (GL-09).
--    Auto-generated (10 rows, one per week, skipping closure days)
--    when a class is created/published. instructor_id override here
--    (nullable) is the foundation Phase 2 substitution will use —
--    no schema change needed when that ships.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS group_class_sessions (
  session_id             INT AUTO_INCREMENT PRIMARY KEY,
  class_id               INT NOT NULL,
  session_number         INT NOT NULL,                 -- 1..total_sessions
  session_date           DATE NOT NULL,
  start_time             TIME NOT NULL,
  end_time               TIME NOT NULL,
  status                 ENUM('scheduled','completed','cancelled','rescheduled') NOT NULL DEFAULT 'scheduled',
  instructor_id          INT NULL,                     -- override of group_classes.instructor_id for this single session
  notes                  TEXT,
  created_at             TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at             TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_class_session_number (class_id, session_number),
  KEY idx_session_class_date (class_id, session_date),
  KEY idx_session_instructor (instructor_id),
  KEY idx_session_status (status),
  CONSTRAINT fk_group_session_class FOREIGN KEY (class_id)
    REFERENCES group_classes(class_id) ON DELETE CASCADE,
  CONSTRAINT fk_group_session_instructor FOREIGN KEY (instructor_id)
    REFERENCES instructors(instructor_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
