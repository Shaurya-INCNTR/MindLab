-- ============================================
-- Student Dependents Schema
-- Allows parent/guardian accounts to add
-- minor children as dependents for booking.
-- ============================================

-- 1. Create the student_dependents table
CREATE TABLE IF NOT EXISTS sjincdb.student_dependents (
    dependent_id INT AUTO_INCREMENT PRIMARY KEY,
    parent_users_id VARCHAR(36) NOT NULL,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    date_of_birth DATE NOT NULL,
    relationship ENUM('parent', 'guardian') NOT NULL DEFAULT 'parent',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_dependent_parent FOREIGN KEY (parent_users_id) REFERENCES Users(users_id),
    UNIQUE KEY uq_parent_child (parent_users_id, first_name, last_name, date_of_birth)
);

-- 2. Add dependent_id to private_lesson_bookings
ALTER TABLE sjincdb.private_lesson_bookings
    ADD COLUMN dependent_id INT NULL AFTER student_id,
    ADD CONSTRAINT fk_booking_dependent FOREIGN KEY (dependent_id) REFERENCES student_dependents(dependent_id);

-- 3. Add dependent_id to student_package_purchases
ALTER TABLE sjincdb.student_package_purchases
    ADD COLUMN dependent_id INT NULL AFTER student_id,
    ADD CONSTRAINT fk_purchase_dependent FOREIGN KEY (dependent_id) REFERENCES student_dependents(dependent_id);

-- 4. Add dependent_id to booking_cart
ALTER TABLE sjincdb.booking_cart
    ADD COLUMN dependent_id INT NULL AFTER users_id,
    ADD CONSTRAINT fk_cart_dependent FOREIGN KEY (dependent_id) REFERENCES student_dependents(dependent_id);

-- 5. Add dependent_id to package_purchase_cart
ALTER TABLE sjincdb.package_purchase_cart
    ADD COLUMN dependent_id INT NULL AFTER users_id,
    ADD CONSTRAINT fk_pkg_cart_dependent FOREIGN KEY (dependent_id) REFERENCES student_dependents(dependent_id);

-- 6. Add cell_number column to Users table (for phone numbers)
ALTER TABLE sjincdb.Users
    ADD COLUMN cell_number VARCHAR(20) NULL AFTER zip;

-- 7. Add 'parent' to user_type ENUM so admin can distinguish parents from students
ALTER TABLE sjincdb.Users
    MODIFY COLUMN user_type ENUM('student', 'staff', 'player', 'parent') NOT NULL DEFAULT 'staff';
