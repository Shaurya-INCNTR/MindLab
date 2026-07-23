-- Insert availability for instructors 11 and 27 only
-- Date range: Dec 1, 2025 to Dec 31, 2026
-- Time slots: 8:00 AM to 8:00 PM (12 hourly slots per day)
-- Total rows: 396 days × 12 slots × 2 instructors = 9,504 rows

SET NAMES utf8mb4;

INSERT INTO sjincdb.instructor_availability
  (instructor_id, availability_date, start_time, end_time, duration_minutes, is_available)
WITH RECURSIVE dates AS (
    SELECT DATE('2025-12-01') AS d
    UNION ALL
    SELECT d + INTERVAL 1 DAY FROM dates WHERE d < '2026-12-31'
),
hours AS (
    SELECT 8 AS h
    UNION ALL
    SELECT h + 1 FROM hours WHERE h < 21
),
instructors AS (
    SELECT 11 AS id
    UNION ALL SELECT 27
)
SELECT
    i.id,
    d.d,
    MAKETIME(h.h, 0, 0),
    MAKETIME(h.h + 1, 0, 0),
    60,
    1
FROM dates d
CROSS JOIN hours h
CROSS JOIN instructors i
ORDER BY i.id, d.d, h.h;
