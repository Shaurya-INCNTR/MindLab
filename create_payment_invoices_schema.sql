-- Payment Invoices: ad-hoc, admin-issued PayPal invoices not tied to any
-- existing private-lesson booking or group-lesson package purchase
-- (e.g. drop-in classes, tournament entries, materials fees, etc.)
--
-- Cross-cutting / shared infrastructure (like paypal_orders) — not part of
-- the Private Lesson or Group Lesson isolated code paths.

CREATE TABLE IF NOT EXISTS payment_invoices (
    invoice_id INT AUTO_INCREMENT PRIMARY KEY,
    recipient_users_id VARCHAR(36) NOT NULL,   -- Users.users_id to bill/email (parent or account holder)
    dependent_id INT NULL,                     -- student_dependents.dependent_id, if the student is a dependent
    student_name VARCHAR(255) NOT NULL,        -- display name of the student the invoice is for
    reason_code VARCHAR(50) NOT NULL,
    reason_note VARCHAR(500) NULL,             -- required text when reason_code='other'
    amount DECIMAL(10,2) NOT NULL,
    status ENUM('pending','paid') NOT NULL DEFAULT 'pending',
    created_by_users_id VARCHAR(36) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    paid_at TIMESTAMP NULL,
    CONSTRAINT fk_payment_invoice_recipient FOREIGN KEY (recipient_users_id) REFERENCES Users(users_id),
    CONSTRAINT fk_payment_invoice_dependent FOREIGN KEY (dependent_id) REFERENCES student_dependents(dependent_id),
    INDEX idx_payment_invoices_recipient (recipient_users_id),
    INDEX idx_payment_invoices_status (status)
);
