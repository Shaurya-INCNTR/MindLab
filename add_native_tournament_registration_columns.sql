-- =====================================================================
-- Native (non-Jotform) chess tournament registration support.
--
-- Tournament.venue_name / venue_address: today's Jotform template
-- hardcodes the SJIC venue block for every tournament, but some
-- tournaments (e.g. township/school championships) are off-site.
-- Nullable so existing tournaments fall back to the SJIC default text
-- in the frontend when unset.
--
-- Tournament_Players.section: which section of Tournament.sections the
-- parent picked at registration -- not tracked today since Jotform
-- submissions weren't structured.
--
-- Tournament_Players.registered_via: lets admin/debug screens tell
-- native registrations apart from legacy jotform_sync rows without
-- guessing from tournament_url alone.
--
-- Idempotent: safe to re-run.
-- =====================================================================

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'Tournament'
    AND COLUMN_NAME = 'venue_name'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE Tournament
     ADD COLUMN venue_name VARCHAR(255) NULL AFTER tournament_description,
     ADD COLUMN venue_address VARCHAR(255) NULL AFTER venue_name',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'Tournament_Players'
    AND COLUMN_NAME = 'section'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE Tournament_Players
     ADD COLUMN section VARCHAR(100) NULL AFTER PAYMENT_STATUS,
     ADD COLUMN registered_via VARCHAR(20) NULL DEFAULT "native" AFTER section',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
