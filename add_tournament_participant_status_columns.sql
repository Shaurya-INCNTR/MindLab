-- =====================================================================
-- Tournament participant drop / waitlist support.
--
-- Mirrors the status model already used by group_class_enrollments and
-- camp_enrollments: a 'registered' participant can be 'dropped' (with a
-- timestamp) and, if a tournament fills up, new registrations land as
-- 'waitlisted' instead of 'registered' until a spot frees up.
--
-- Tournament_Players.participant_id: the table's primary key today is the
-- composite (tournament_id, uscf_id, email), which is awkward to address
-- from a single REST route. A surrogate auto-increment id makes
-- /tournaments/<id>/participants/<participant_id>/drop etc. possible.
--
-- Tournament_Players.registered_at: lets waitlist promotion pick the
-- earliest-registered waitlisted player, same as enrolled_at does for
-- group lessons.
--
-- Idempotent: safe to re-run.
-- =====================================================================

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'Tournament_Players'
    AND COLUMN_NAME = 'participant_id'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE Tournament_Players
     ADD COLUMN participant_id INT AUTO_INCREMENT UNIQUE FIRST',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'Tournament_Players'
    AND COLUMN_NAME = 'status'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE Tournament_Players
     ADD COLUMN status ENUM(''registered'', ''waitlisted'', ''dropped'') NOT NULL DEFAULT ''registered'' AFTER registered_via,
     ADD COLUMN registered_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER status,
     ADD COLUMN dropped_at TIMESTAMP NULL AFTER registered_at',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
