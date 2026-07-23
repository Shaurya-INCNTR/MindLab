-- =====================================================================
-- Tournament payment collection / refund support.
--
-- Tournament_Players.paypal_transaction_id: mirrors
-- camp_purchases.paypal_transaction_id. Lets the admin refund route
-- issue a real PayPal capture refund (POST .../captures/<id>/refund)
-- instead of only flipping PAYMENT_STATUS, and lets the staff
-- "generate PayPal link -> QR code -> check-payment" flow (mirroring
-- the existing group-lesson / camp staff payment-link flow) record
-- which capture paid a given registration.
--
-- Idempotent: safe to re-run.
-- =====================================================================

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'Tournament_Players'
    AND COLUMN_NAME = 'paypal_transaction_id'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE Tournament_Players
     ADD COLUMN paypal_transaction_id VARCHAR(64) NULL AFTER dropped_at',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
