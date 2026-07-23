-- =====================================================================
-- One-time data fix: classes stuck showing as 'full' after a learner
-- was dropped (group_classes.status was never reverted to 'open').
-- The application now keeps this in sync going forward
-- (admin_update_group_enrollment in authentication.py); this statement
-- corrects any rows that already drifted before that fix.
--
-- Idempotent: only touches rows where status = 'full' AND a seat is
-- actually free. Re-running after the fact is a harmless no-op.
-- =====================================================================

UPDATE group_classes gc
SET gc.status = 'open'
WHERE gc.status = 'full'
  AND (
    SELECT COUNT(*) FROM group_class_enrollments gce
    WHERE gce.class_id = gc.class_id AND gce.status = 'enrolled'
  ) < gc.max_students;
