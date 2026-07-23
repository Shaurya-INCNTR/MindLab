-- =====================================================================
-- Group Lessons: track the gift-card-paid portion of a purchase directly
-- on the purchase row, and add a transaction_type for gift cards minted
-- as refund compensation (rather than purchased with real money).
--
-- Bug this fixes: group_lesson_package_purchases never recorded which
-- gift card (or how much) was redeemed against it -- that only existed
-- as free text in gift_card_transactions.used_for. At refund time there
-- was no reliable way to know a purchase had a gift-card-paid portion,
-- so refunding only returned the PayPal-paid part and silently dropped
-- the gift-card-paid part. Storing it directly on the purchase row (same
-- pattern as paypal_transaction_id) makes the refund flow able to look
-- this up directly instead of string-matching free text.
--
-- Group-lesson-only change to group_lesson_package_purchases; the shared
-- gift_card_transactions enum addition is additive (new value only) and
-- does not change behavior for existing 'purchase'/'redemption' rows.
--
-- Idempotent: safe to re-run.
-- =====================================================================

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'group_lesson_package_purchases'
    AND COLUMN_NAME = 'gift_card_id'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE group_lesson_package_purchases
     ADD COLUMN gift_card_id INT NULL AFTER paypal_transaction_id,
     ADD COLUMN gift_card_redeemed_amount DECIMAL(10,2) NULL AFTER gift_card_id',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @enum_has_refund_credit := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'gift_card_transactions'
    AND COLUMN_NAME = 'transaction_type'
    AND COLUMN_TYPE LIKE '%refund_credit%'
);
SET @sql2 := IF(@enum_has_refund_credit = 0,
  "ALTER TABLE gift_card_transactions
     MODIFY COLUMN transaction_type ENUM('purchase','redemption','refund_credit') NOT NULL",
  'SELECT 1'
);
PREPARE stmt2 FROM @sql2;
EXECUTE stmt2;
DEALLOCATE PREPARE stmt2;
