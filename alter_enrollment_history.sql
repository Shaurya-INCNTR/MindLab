-- Alter private_lesson_enrollment_history table to track reschedule details
-- Run this SQL on your database

ALTER TABLE private_lesson_enrollment_history
ADD COLUMN change_type VARCHAR(30) DEFAULT 'status_change' AFTER booking_id,
ADD COLUMN old_instructor_id INT NULL AFTER change_type,
ADD COLUMN new_instructor_id INT NULL AFTER old_instructor_id,
ADD COLUMN old_lesson_date DATE NULL AFTER new_instructor_id,
ADD COLUMN new_lesson_date DATE NULL AFTER old_lesson_date,
ADD COLUMN old_lesson_time TIME NULL AFTER new_lesson_date,
ADD COLUMN new_lesson_time TIME NULL AFTER old_lesson_time;

-- Add index for change_type for faster filtering
ALTER TABLE private_lesson_enrollment_history
ADD INDEX idx_change_type (change_type);

-- Updated table schema will be:
-- history_id (PK, auto_increment)
-- booking_id (FK to private_lesson_bookings)
-- change_type ('reschedule', 'status_change', 'cancellation', etc.)
-- old_instructor_id
-- new_instructor_id
-- old_lesson_date
-- new_lesson_date
-- old_lesson_time
-- new_lesson_time
-- old_status
-- new_status
-- changed_by (user_id who made the change)
-- change_reason (optional notes)
-- changed_at (timestamp)
