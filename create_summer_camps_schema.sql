-- =====================================================================
-- Summer Camps schema (Phase 1 — new, fully isolated module)
--
-- IMPORTANT — ISOLATION FROM PRIVATE LESSONS AND GROUP LESSONS:
--   These tables are entirely new and summer-camp-specific. They are
--   NEVER written to by any private-lesson or group-lesson code path,
--   and no private_lesson_* / group_* table is written to by
--   summer-camp code. Summer Camps is a third isolated vertical, not a
--   mode of Group Lessons.
--
--   They DO read-reference (FK only, never mutate) the following
--   shared lookup/identity tables already used by Private Lessons and
--   Group Lessons:
--     - lesson_types            (Subject catalog: Chess, Python, ...)
--     - instructors             (instructor roster)
--     - Users / student_dependents (learner & parent identity)
--
-- Tables created (all idempotent via IF NOT EXISTS):
--   1. camp_seasons          - time container (Summer Camp 2026)
--   2. camps                 - a single camp week offering
--   3. camp_sessions         - individual daily occurrences (calendar backbone)
--   4. camp_addons           - optional add-ons per camp (e.g. Extended Care)
--   5. camp_purchases        - one purchase row per learner per camp
--   6. camp_enrollments      - roster row per learner per camp
--   7. camp_addon_selections - audit/breakdown of addons chosen on a purchase
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Seasons — time container (e.g. "Summer Camp 2026")
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS camp_seasons (
  season_id   INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  start_date  DATE NOT NULL,
  end_date    DATE NOT NULL,
  status      ENUM('draft','published','archived') NOT NULL DEFAULT 'draft',
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_camp_season_name (name),
  KEY idx_camp_season_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 2. Camps — one Mon-Fri (or custom days) camp week offering
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS camps (
  camp_id           INT AUTO_INCREMENT PRIMARY KEY,
  season_id         INT NOT NULL,
  name              VARCHAR(150) NOT NULL,
  description       TEXT,
  type_id           INT NULL,            -- FK -> lesson_types (Subject; read-only ref)
  instructor_id     INT NULL,            -- FK -> instructors (read-only ref; assigned later)
  week_start_date   DATE NOT NULL,
  week_end_date     DATE NOT NULL,
  days_of_week      SET('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday') NOT NULL,
  daily_start_time  TIME NOT NULL,
  daily_end_time    TIME NOT NULL,
  price             DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  max_students      INT NOT NULL DEFAULT 12,
  status            ENUM('draft','open','full','cancelled','completed') NOT NULL DEFAULT 'draft',
  created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_camp_season (season_id),
  KEY idx_camp_type (type_id),
  KEY idx_camp_instructor (instructor_id),
  KEY idx_camp_status (status),
  KEY idx_camp_week_dates (week_start_date, week_end_date),
  CONSTRAINT fk_camp_season FOREIGN KEY (season_id)
    REFERENCES camp_seasons(season_id) ON DELETE CASCADE,
  CONSTRAINT fk_camp_type FOREIGN KEY (type_id)
    REFERENCES lesson_types(type_id),
  CONSTRAINT fk_camp_instructor FOREIGN KEY (instructor_id)
    REFERENCES instructors(instructor_id) ON DELETE SET NULL,
  CONSTRAINT chk_camp_size CHECK (max_students >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 3. Sessions — individual daily occurrences within a camp week.
--    Auto-generated when a camp is created, skipping closure days via
--    the existing _fetch_closure_dates_set helper.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS camp_sessions (
  session_id    INT AUTO_INCREMENT PRIMARY KEY,
  camp_id       INT NOT NULL,
  session_date  DATE NOT NULL,
  start_time    TIME NOT NULL,
  end_time      TIME NOT NULL,
  instructor_id INT NULL,                -- override of camps.instructor_id for this single session
  status        ENUM('scheduled','completed','cancelled') NOT NULL DEFAULT 'scheduled',
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_camp_session_date (camp_id, session_date),
  KEY idx_camp_session_camp (camp_id),
  KEY idx_camp_session_instructor (instructor_id),
  CONSTRAINT fk_camp_session_camp FOREIGN KEY (camp_id)
    REFERENCES camps(camp_id) ON DELETE CASCADE,
  CONSTRAINT fk_camp_session_instructor FOREIGN KEY (instructor_id)
    REFERENCES instructors(instructor_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 4. Add-ons — optional per-camp extras (e.g. "Extended Care — $10/drop-in").
--    One flat price_per_unit * unit_label pricing shape; not a pluggable
--    add-on framework, just the one model SJIC actually needs.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS camp_addons (
  addon_id       INT AUTO_INCREMENT PRIMARY KEY,
  camp_id        INT NOT NULL,
  name           VARCHAR(100) NOT NULL,
  description    TEXT,
  price_per_unit DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  unit_label     VARCHAR(40) NOT NULL DEFAULT 'drop-in',
  is_active      TINYINT(1) NOT NULL DEFAULT 1,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_camp_addon_camp (camp_id),
  KEY idx_camp_addon_active (is_active),
  CONSTRAINT fk_camp_addon_camp FOREIGN KEY (camp_id)
    REFERENCES camps(camp_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 5. Purchases — one purchase row per learner per camp. price_paid is
--    inclusive of any addon cost and is the sole source of truth for
--    payment reconciliation (never recomputed from camps.price).
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS camp_purchases (
  purchase_id               INT AUTO_INCREMENT PRIMARY KEY,
  camp_id                   INT NOT NULL,
  dependent_id              INT NOT NULL,         -- FK -> student_dependents
  student_id                VARCHAR(36) NOT NULL, -- FK -> Users.users_id (paying parent)
  price_paid                DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  payment_status            ENUM('pending','paid','refunded') NOT NULL DEFAULT 'pending',
  payment_method            ENUM('cash','card','paypal','gift_card','other','pending') NULL,
  paypal_order_id           VARCHAR(64) NULL,
  paypal_transaction_id     VARCHAR(64) NULL,
  gift_card_redeemed_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  purchased_at              TIMESTAMP NULL,
  created_at                TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at                TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_camp_purchase_camp (camp_id),
  KEY idx_camp_purchase_student (student_id),
  KEY idx_camp_purchase_dependent (dependent_id),
  KEY idx_camp_purchase_payment_status (payment_status),
  CONSTRAINT fk_camp_purchase_camp FOREIGN KEY (camp_id)
    REFERENCES camps(camp_id) ON DELETE CASCADE,
  CONSTRAINT fk_camp_purchase_dependent FOREIGN KEY (dependent_id)
    REFERENCES student_dependents(dependent_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 6. Enrollments — roster row per learner per camp.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS camp_enrollments (
  enrollment_id  INT AUTO_INCREMENT PRIMARY KEY,
  camp_id        INT NOT NULL,
  dependent_id   INT NOT NULL,
  purchase_id    INT NOT NULL,
  status         ENUM('enrolled','waitlisted','dropped') NOT NULL DEFAULT 'enrolled',
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  dropped_at     TIMESTAMP NULL,
  UNIQUE KEY uq_camp_dependent (camp_id, dependent_id),
  KEY idx_camp_enrollment_camp (camp_id),
  KEY idx_camp_enrollment_dependent (dependent_id),
  KEY idx_camp_enrollment_status (status),
  KEY idx_camp_enrollment_purchase (purchase_id),
  CONSTRAINT fk_camp_enrollment_camp FOREIGN KEY (camp_id)
    REFERENCES camps(camp_id) ON DELETE CASCADE,
  CONSTRAINT fk_camp_enrollment_dependent FOREIGN KEY (dependent_id)
    REFERENCES student_dependents(dependent_id),
  CONSTRAINT fk_camp_enrollment_purchase FOREIGN KEY (purchase_id)
    REFERENCES camp_purchases(purchase_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 7. Add-on selections — audit/breakdown of addons chosen on a purchase.
--    quantity/price_per_unit are snapshotted at selection time, same
--    rationale as why camp_purchases.price_paid is snapshotted and not
--    live-joined against camps.price / camp_addons.price_per_unit.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS camp_addon_selections (
  selection_id    INT AUTO_INCREMENT PRIMARY KEY,
  purchase_id     INT NOT NULL,
  addon_id        INT NOT NULL,
  quantity        INT NOT NULL DEFAULT 1,
  price_per_unit  DECIMAL(10,2) NOT NULL,
  amount          DECIMAL(10,2) NOT NULL,
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_camp_addon_selection_purchase (purchase_id),
  KEY idx_camp_addon_selection_addon (addon_id),
  CONSTRAINT fk_camp_addon_selection_purchase FOREIGN KEY (purchase_id)
    REFERENCES camp_purchases(purchase_id) ON DELETE CASCADE,
  CONSTRAINT fk_camp_addon_selection_addon FOREIGN KEY (addon_id)
    REFERENCES camp_addons(addon_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
