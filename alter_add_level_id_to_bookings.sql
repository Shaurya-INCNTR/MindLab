-- =====================================================================
-- Add level_id (curriculum level) to booking / cart / purchase tables.
-- Idempotent: each ALTER is wrapped via information_schema check.
-- =====================================================================

DELIMITER $$

DROP PROCEDURE IF EXISTS add_col_if_missing$$
CREATE PROCEDURE add_col_if_missing(
  IN p_table  VARCHAR(64),
  IN p_column VARCHAR(64),
  IN p_ddl    VARCHAR(255)
)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME   = p_table
      AND COLUMN_NAME  = p_column
  ) THEN
    SET @ddl = CONCAT('ALTER TABLE `', p_table, '` ADD COLUMN ', p_ddl);
    PREPARE s FROM @ddl; EXECUTE s; DEALLOCATE PREPARE s;
  END IF;
END$$

DROP PROCEDURE IF EXISTS add_fk_if_missing$$
CREATE PROCEDURE add_fk_if_missing(
  IN p_table VARCHAR(64),
  IN p_fk    VARCHAR(64),
  IN p_ddl   VARCHAR(500)
)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.TABLE_CONSTRAINTS
    WHERE TABLE_SCHEMA   = DATABASE()
      AND TABLE_NAME     = p_table
      AND CONSTRAINT_NAME = p_fk
  ) THEN
    SET @ddl = CONCAT('ALTER TABLE `', p_table, '` ADD CONSTRAINT `', p_fk, '` ', p_ddl);
    PREPARE s FROM @ddl; EXECUTE s; DEALLOCATE PREPARE s;
  END IF;
END$$

DELIMITER ;

-- ---- private_lesson_bookings ----------------------------------------
CALL add_col_if_missing('private_lesson_bookings', 'level_id',
  'level_id INT NULL AFTER `type_id`');
CALL add_fk_if_missing('private_lesson_bookings', 'fk_plb_level',
  'FOREIGN KEY (level_id) REFERENCES lesson_type_levels(level_id) ON DELETE SET NULL');

-- ---- student_package_purchases --------------------------------------
CALL add_col_if_missing('student_package_purchases', 'level_id',
  'level_id INT NULL AFTER `lesson_type_id`');
CALL add_fk_if_missing('student_package_purchases', 'fk_spp_level',
  'FOREIGN KEY (level_id) REFERENCES lesson_type_levels(level_id) ON DELETE SET NULL');

-- ---- booking_cart ----------------------------------------------------
CALL add_col_if_missing('booking_cart', 'level_id',
  'level_id INT NULL AFTER `type_id`');
CALL add_fk_if_missing('booking_cart', 'fk_bc_level',
  'FOREIGN KEY (level_id) REFERENCES lesson_type_levels(level_id) ON DELETE SET NULL');

-- ---- package_purchase_cart ------------------------------------------
CALL add_col_if_missing('package_purchase_cart', 'level_id',
  'level_id INT NULL AFTER `lesson_type_id`');
CALL add_fk_if_missing('package_purchase_cart', 'fk_ppc_level',
  'FOREIGN KEY (level_id) REFERENCES lesson_type_levels(level_id) ON DELETE SET NULL');

-- Helpful index for "sticky last level" lookup (MySQL has no CREATE INDEX IF NOT EXISTS)
DELIMITER $$
DROP PROCEDURE IF EXISTS add_index_if_missing$$
CREATE PROCEDURE add_index_if_missing(
  IN p_table VARCHAR(64),
  IN p_index VARCHAR(64),
  IN p_cols  VARCHAR(255)
)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME   = p_table
      AND INDEX_NAME   = p_index
  ) THEN
    SET @ddl = CONCAT('CREATE INDEX `', p_index, '` ON `', p_table, '` (', p_cols, ')');
    PREPARE s FROM @ddl; EXECUTE s; DEALLOCATE PREPARE s;
  END IF;
END$$
DELIMITER ;

CALL add_index_if_missing('private_lesson_bookings', 'idx_plb_student_type_date',
  'student_id, dependent_id, type_id, lesson_date');

DROP PROCEDURE IF EXISTS add_col_if_missing;
DROP PROCEDURE IF EXISTS add_fk_if_missing;
DROP PROCEDURE IF EXISTS add_index_if_missing;
