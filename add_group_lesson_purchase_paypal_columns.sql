-- =====================================================================
-- Group Lessons: store the PayPal order/capture id directly on the
-- purchase row instead of relying on string-matching paypal_orders by
-- reference_id.
--
-- Bug this fixes: the real customer checkout flow (GroupPaymentScreen.js
-- -> /paypal/create-order) stores reference_id = 'group_purchases_<id>'
-- (plural), while every refund lookup searched for
-- 'group_purchase_<id>' (singular) -- a permanent mismatch that meant a
-- genuine, captured PayPal payment could never be found at refund time.
-- The refund code then silently fell back to marking payment_status =
-- 'refunded' in the DB without ever calling PayPal's refund API, so
-- parents were charged but never actually refunded.
--
-- Group-lesson-only change; group_lesson_package_purchases is never
-- touched by private-lesson code.
--
-- Idempotent: safe to re-run.
-- =====================================================================

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'group_lesson_package_purchases'
    AND COLUMN_NAME = 'paypal_order_id'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE group_lesson_package_purchases
     ADD COLUMN paypal_order_id VARCHAR(64) NULL AFTER payment_method,
     ADD COLUMN paypal_transaction_id VARCHAR(64) NULL AFTER paypal_order_id',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
