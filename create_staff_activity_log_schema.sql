-- Staff activity audit log: who (staff member), where (IP), when, and what
-- (human-readable description + optional before/after JSON) for every
-- CREATE/UPDATE/DELETE a staff member performs through an admin route.
--
-- Cross-cutting / shared infrastructure (like paypal_orders, payment_invoices)
-- — not part of the Private Lesson or Group Lesson isolated code paths.
--
-- staff_firstname/lastname/email are snapshotted at the time of the action
-- (not just joined via staff_user_id) so the log entry still shows who it
-- was even if the staff account is later renamed, deactivated, or deleted.

CREATE TABLE IF NOT EXISTS staff_activity_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    staff_user_id VARCHAR(36) NULL,
    staff_firstname VARCHAR(255) NULL,
    staff_lastname VARCHAR(255) NULL,
    staff_email VARCHAR(255) NULL,
    ip_address VARCHAR(45) NULL,
    action_type VARCHAR(20) NOT NULL,        -- 'CREATE' | 'UPDATE' | 'DELETE'
    resource_type VARCHAR(100) NOT NULL,     -- e.g. 'instructor', 'student', 'group_class', 'booking_payment'
    resource_id VARCHAR(100) NULL,
    description TEXT NOT NULL,               -- e.g. "Updated instructor John Smith (id=42): rate 25 -> 30"
    old_values JSON NULL,
    new_values JSON NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_staff_activity_log_staff FOREIGN KEY (staff_user_id) REFERENCES Users(users_id) ON DELETE SET NULL,
    INDEX idx_staff_activity_log_staff_user_id (staff_user_id),
    INDEX idx_staff_activity_log_resource (resource_type, resource_id),
    INDEX idx_staff_activity_log_created_at (created_at)
);
