-- ============================================================
-- Email Notification feature schema changes
-- Run against sjincdb (DEV: YOUR_DEV_RDS_HOST / PROD: YOUR_PROD_RDS_HOST)
-- Fully idempotent + safe-update-mode friendly. Safe to re-run.
-- ============================================================

-- Make sure we are on the right database.
USE `sjincdb`;

-- ------------------------------------------------------------
-- 1) Add the communication_email column on Users (if missing).
--    MySQL has no "ADD COLUMN IF NOT EXISTS", so we check
--    information_schema and only run the ALTER when needed.
-- ------------------------------------------------------------
SET @col_exists := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME   = 'Users'
    AND COLUMN_NAME  = 'communication_email'
);

SET @ddl := IF(@col_exists = 0,
  'ALTER TABLE `Users` ADD COLUMN `communication_email` VARCHAR(255) NULL AFTER `email`',
  'DO 0'
);

PREPARE add_col_stmt FROM @ddl;
EXECUTE add_col_stmt;
DEALLOCATE PREPARE add_col_stmt;

-- ------------------------------------------------------------
-- 2) Backfill communication_email from the login email.
--    users_id is a string (UUID) primary key, so a key-based
--    WHERE can't be used as a range under safe-update mode.
--    Disable safe updates just for this backfill, then restore.
-- ------------------------------------------------------------
SET @old_safe_updates := @@SQL_SAFE_UPDATES;
SET SQL_SAFE_UPDATES = 0;

UPDATE `Users`
  SET `communication_email` = `email`
  WHERE `communication_email` IS NULL OR `communication_email` = '';

SET SQL_SAFE_UPDATES = @old_safe_updates;

-- ------------------------------------------------------------
-- 3) Master on/off toggle for email notifications.
--    Stored in system_settings (camelCase key, consistent with
--    the other admin toggles). ON DUPLICATE keeps it re-runnable.
-- ------------------------------------------------------------
INSERT INTO `system_settings`
  (`setting_key`, `setting_value`, `description`, `category`, `last_updated_by`)
VALUES
  ('emailNotifications', 1,
   'Send email notifications for lesson booking, cancellation, reschedule, and instructor assignment',
   'notifications', 'system')
ON DUPLICATE KEY UPDATE
  `description` = VALUES(`description`),
  `category`    = VALUES(`category`);
