-- Add tiered registration pricing support to the Tournament table.
-- pricing_tiers stores a JSON array of objects:
--   [{ "label": "Early Bird", "fee": 50.00, "days_before": 14 }, ...]
-- Tiers are evaluated at registration time: the applied fee is the one whose
-- days_before threshold is highest (most in advance) while still being <=
-- the number of days until the tournament start date.
-- If pricing_tiers is NULL or empty, the plain entry_fee column is used.

SET @col_exists = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'Tournament'
    AND COLUMN_NAME = 'pricing_tiers'
);

SET @sql = IF(@col_exists = 0,
  'ALTER TABLE Tournament ADD COLUMN pricing_tiers TEXT NULL AFTER entry_fee',
  'SELECT ''pricing_tiers column already exists'' AS msg'
);

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
