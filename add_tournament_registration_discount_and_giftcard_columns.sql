-- =====================================================================
-- Tournament registration discount code / gift card support.
--
-- Mirrors add_group_lesson_purchase_gift_card_columns.sql /
-- add_group_lesson_purchase_discount_columns.sql: gift_cards and
-- discount_codes are shared, product-agnostic tables (no scope column),
-- so tournaments reuse them unmodified -- Tournament_Players just needs
-- the same bookkeeping columns group_lesson_package_purchases already
-- has, to record what was applied to a given registration.
--
-- Idempotent: safe to re-run.
-- =====================================================================

USE sjincdb;

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'Tournament_Players'
    AND COLUMN_NAME = 'discount_code'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE Tournament_Players
     ADD COLUMN discount_code VARCHAR(50) NULL AFTER paypal_transaction_id,
     ADD COLUMN discount_amount DECIMAL(10,2) NULL AFTER discount_code,
     ADD COLUMN gift_card_id INT NULL AFTER discount_amount,
     ADD COLUMN gift_card_redeemed_amount DECIMAL(10,2) NULL AFTER gift_card_id',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
