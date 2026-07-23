-- ============================================================
-- Group Lessons visibility feature flag
-- Run against sjincdb (DEV: YOUR_DEV_RDS_HOST / PROD: YOUR_PROD_RDS_HOST)
-- Idempotent â€” safe to re-run.
-- ============================================================

USE `sjincdb`;

INSERT INTO `sjincdb_feature_flags`
  (`feature_key`, `feature_value`, `description`)
VALUES
  ('group_lessons', 1, 'Controls visibility of the Group Lessons option on the Welcome screen')
ON DUPLICATE KEY UPDATE
  `description` = VALUES(`description`);
