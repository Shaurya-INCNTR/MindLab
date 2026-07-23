-- =====================================================================
-- Links a Playersdb (USCF player) row to the student_dependents row it
-- belongs to, so tournament registration can be scoped to "my children"
-- the same way group lessons / camps / private lessons already are.
--
-- Nothing in the schema connected these two tables before this migration
-- -- Playersdb rows were matched to Tournament_Players purely by
-- uscf_id/email string equality, with no ownership concept at all. A
-- dependent can have at most one linked player record (UNIQUE), and a
-- player record identifies at most one dependent.
--
-- Idempotent: safe to re-run.
-- =====================================================================

USE sjincdb;

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'Playersdb'
    AND COLUMN_NAME = 'dependent_id'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE Playersdb
     ADD COLUMN dependent_id INT NULL UNIQUE AFTER uscf_id,
     ADD CONSTRAINT fk_playersdb_dependent FOREIGN KEY (dependent_id) REFERENCES student_dependents(dependent_id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
