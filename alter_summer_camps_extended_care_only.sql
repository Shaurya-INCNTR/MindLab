-- Summer Camps — add extended_care_only flag to camp_purchases
-- Allows purchasing Extended Care drop-ins for a camp week without
-- reserving a camp enrollment seat.  Idempotent: safe to run more than once.

ALTER TABLE camp_purchases
  ADD COLUMN extended_care_only TINYINT(1) NOT NULL DEFAULT 0
    COMMENT '1 = addon-only purchase; no camp_enrollments row is created';
