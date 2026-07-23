-- =====================================================================
-- Group Lessons: track the discount-code-applied portion of a purchase
-- directly on the purchase row, mirroring the gift_card_id /
-- gift_card_redeemed_amount columns added in
-- add_group_lesson_purchase_gift_card_columns.sql.
--
-- Gap this fixes: the admin Enroll Student flow had no way to apply a
-- discount code or a gift card the way the Private Lessons booking flow
-- does -- AdminGroupEnrollmentScreen never collected either, and
-- group_lesson_package_purchases had nowhere to record a discount even
-- if one had been applied.
--
-- Group-lesson-only change to group_lesson_package_purchases; the shared
-- discount_codes table (already used read-only by the private-lesson
-- flow) is unaffected.
--
-- Idempotent: safe to re-run.
-- =====================================================================

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'group_lesson_package_purchases'
    AND COLUMN_NAME = 'discount_code'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE group_lesson_package_purchases
     ADD COLUMN discount_code VARCHAR(50) NULL AFTER gift_card_redeemed_amount,
     ADD COLUMN discount_amount DECIMAL(10,2) NULL AFTER discount_code',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
