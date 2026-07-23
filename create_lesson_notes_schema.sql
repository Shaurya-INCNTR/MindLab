-- ---------------------------------------------------------------------
-- Per-lesson agenda + instructor notes
-- Replaces the single shared note in booking_subject_notes with one row
-- per private_lesson_bookings.booking_id.
--
-- Idempotent: safe to re-run.
-- ---------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS lesson_notes (
  note_id          INT AUTO_INCREMENT PRIMARY KEY,
  booking_id       INT NOT NULL,
  agenda_covered   TEXT,
  instructor_notes TEXT,
  updated_by_id    VARCHAR(64),
  updated_by_name  VARCHAR(255),
  created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_lesson_notes_booking (booking_id),
  KEY idx_lesson_notes_booking (booking_id),
  CONSTRAINT fk_lesson_notes_booking
    FOREIGN KEY (booking_id) REFERENCES private_lesson_bookings(booking_id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- One-time migration: copy each existing booking_subject_notes row into
-- the most recent past lesson for that (student, dependent, subject).
-- Skips rows already present in lesson_notes so it is safe to re-run.
-- ---------------------------------------------------------------------
INSERT INTO lesson_notes (booking_id, instructor_notes, updated_by_name, updated_at)
SELECT
  latest.booking_id,
  bsn.note,
  bsn.updated_by_name,
  bsn.updated_at
FROM booking_subject_notes bsn
JOIN (
  SELECT b.booking_id, b.student_id, b.dependent_id, b.type_id
  FROM private_lesson_bookings b
  WHERE b.lesson_date <= CURDATE()
    AND b.booking_id = (
      SELECT b2.booking_id
      FROM private_lesson_bookings b2
      WHERE b2.student_id = b.student_id
        AND IFNULL(b2.dependent_id, 0) = IFNULL(b.dependent_id, 0)
        AND b2.type_id = b.type_id
        AND b2.lesson_date <= CURDATE()
      ORDER BY b2.lesson_date DESC, b2.lesson_time DESC
      LIMIT 1
    )
) AS latest
  ON latest.student_id = bsn.student_id
 AND IFNULL(latest.dependent_id, 0) = IFNULL(bsn.dependent_id, 0)
 AND latest.type_id = bsn.type_id
LEFT JOIN lesson_notes ln ON ln.booking_id = latest.booking_id
WHERE ln.note_id IS NULL
  AND bsn.note IS NOT NULL
  AND TRIM(bsn.note) <> '';
