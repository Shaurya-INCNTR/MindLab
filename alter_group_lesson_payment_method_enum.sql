-- =====================================================================
-- Add 'pending' as a valid payment_method value on
-- group_lesson_package_purchases (group-lesson-only table; never
-- touches private_lesson_bookings or any private-lesson schema).
--
-- Needed so the admin "Payment Pending" enrollment choice can store
-- payment_method = 'pending' literally (per the agreed payment-status
-- spec), distinct from 'cash'/'card'/'paypal'/'other'.
--
-- ALTER ... MODIFY COLUMN is naturally idempotent here — re-running it
-- against a column that already has this exact ENUM definition is a
-- harmless no-op, so no information_schema guard is required.
-- =====================================================================

ALTER TABLE group_lesson_package_purchases
  MODIFY COLUMN payment_method ENUM('cash','card','paypal','other','pending') NULL;
