-- Package Purchase System Schema
-- This adds a new workflow where students can purchase packages first,
-- then admin assigns instructors based on availability

-- =========================================
-- 1. Package Purchases Table
-- Tracks when a student purchases a package (multiple classes)
-- =========================================

use sjincdb;

CREATE TABLE IF NOT EXISTS sjincdb.student_package_purchases (
    purchase_id INT AUTO_INCREMENT PRIMARY KEY,
    student_id VARCHAR(36) NOT NULL,
    student_name VARCHAR(100),
    student_email VARCHAR(100),
    student_age INT,
    package_id INT NOT NULL,
    lesson_type_id INT NOT NULL,
    total_classes INT NOT NULL,
    remaining_classes INT NOT NULL,
    scheduled_classes INT DEFAULT 0,
    price_paid DECIMAL(10,2) NOT NULL,
    payment_status ENUM('pending', 'paid', 'refunded', 'partial') DEFAULT 'pending',
    payment_method ENUM('cash', 'card', 'paypal', 'other') DEFAULT 'other',
    purchased_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at DATE NULL,  -- Optional package expiry
    status ENUM('active', 'completed', 'expired', 'cancelled') DEFAULT 'active',
    special_requests TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (package_id) REFERENCES lesson_packages(package_id),
    FOREIGN KEY (lesson_type_id) REFERENCES lesson_types(type_id),
    INDEX idx_student_id (student_id),
    INDEX idx_status (status),
    INDEX idx_payment_status (payment_status)
);

-- =========================================
-- 2. Package Scheduled Lessons Table
-- Tracks individual lessons scheduled from a package purchase
-- Links to private_lesson_bookings when instructor is assigned
-- =========================================
CREATE TABLE IF NOT EXISTS sjincdb.package_scheduled_lessons (
    scheduled_id INT AUTO_INCREMENT PRIMARY KEY,
    purchase_id INT NOT NULL,
    lesson_number INT NOT NULL,  -- 1, 2, 3... up to total_classes
    preferred_date DATE,
    preferred_time TIME,
    preferred_day_of_week ENUM('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'),
    duration_minutes INT NOT NULL DEFAULT 60,
    
    -- Assignment fields (filled when admin assigns instructor)
    instructor_id INT NULL,
    assigned_date DATE NULL,
    assigned_time TIME NULL,
    availability_id INT NULL,
    booking_id INT NULL,  -- Links to private_lesson_bookings once confirmed
    
    -- Status tracking
    status ENUM('pending_assignment', 'assigned', 'confirmed', 'completed', 'cancelled', 'rescheduled') DEFAULT 'pending_assignment',
    assigned_by VARCHAR(36) NULL,
    assigned_at TIMESTAMP NULL,
    
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    FOREIGN KEY (purchase_id) REFERENCES student_package_purchases(purchase_id),
    FOREIGN KEY (instructor_id) REFERENCES instructors(instructor_id),
    FOREIGN KEY (availability_id) REFERENCES instructor_availability(availability_id),
    FOREIGN KEY (booking_id) REFERENCES private_lesson_bookings(booking_id),
    INDEX idx_purchase_id (purchase_id),
    INDEX idx_instructor_id (instructor_id),
    INDEX idx_status (status),
    INDEX idx_preferred_date (preferred_date),
    UNIQUE KEY unique_purchase_lesson (purchase_id, lesson_number)
);

-- =========================================
-- 3. Add booking_type to private_lesson_bookings
-- To distinguish between direct bookings and package-based bookings
-- Run these ALTER statements one at a time; skip if column already exists
-- =========================================

-- Check and add booking_type column
SET @col_exists = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS 
    WHERE TABLE_SCHEMA = 'sjincdb' AND TABLE_NAME = 'private_lesson_bookings' AND COLUMN_NAME = 'booking_type');
SET @sql = IF(@col_exists = 0, 
    'ALTER TABLE sjincdb.private_lesson_bookings ADD COLUMN booking_type ENUM(''direct'', ''package'') DEFAULT ''direct'' AFTER booking_id', 
    'SELECT ''Column booking_type already exists''');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Check and add purchase_id column
SET @col_exists = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS 
    WHERE TABLE_SCHEMA = 'sjincdb' AND TABLE_NAME = 'private_lesson_bookings' AND COLUMN_NAME = 'purchase_id');
SET @sql = IF(@col_exists = 0, 
    'ALTER TABLE sjincdb.private_lesson_bookings ADD COLUMN purchase_id INT NULL AFTER booking_type', 
    'SELECT ''Column purchase_id already exists''');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Check and add scheduled_lesson_id column
SET @col_exists = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS 
    WHERE TABLE_SCHEMA = 'sjincdb' AND TABLE_NAME = 'private_lesson_bookings' AND COLUMN_NAME = 'scheduled_lesson_id');
SET @sql = IF(@col_exists = 0, 
    'ALTER TABLE sjincdb.private_lesson_bookings ADD COLUMN scheduled_lesson_id INT NULL AFTER purchase_id', 
    'SELECT ''Column scheduled_lesson_id already exists''');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Add indexes (ignore errors if they already exist)
-- ALTER TABLE sjincdb.private_lesson_bookings ADD INDEX idx_booking_type (booking_type);
-- ALTER TABLE sjincdb.private_lesson_bookings ADD INDEX idx_purchase_id (purchase_id);

-- =========================================
-- 4. Package Purchase Cart (temporary storage before payment)
-- =========================================
CREATE TABLE IF NOT EXISTS sjincdb.package_purchase_cart (
    cart_id INT AUTO_INCREMENT PRIMARY KEY,
    session_id VARCHAR(255) NOT NULL,
    users_id VARCHAR(255),
    student_name VARCHAR(100),
    student_email VARCHAR(100),
    student_age INT,
    package_id INT NOT NULL,
    lesson_type_id INT NOT NULL,
    total_price DECIMAL(10,2) NOT NULL,
    payment_method ENUM('cash', 'card', 'paypal', 'other'),
    special_requests TEXT,
    
    -- Preferred schedule (JSON array of preferred days/times)
    preferred_schedule JSON,
    -- Example: [{"day": "Monday", "time": "16:00"}, {"day": "Wednesday", "time": "16:00"}]
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP DEFAULT (NOW() + INTERVAL 30 MINUTE),
    
    FOREIGN KEY (package_id) REFERENCES lesson_packages(package_id),
    FOREIGN KEY (lesson_type_id) REFERENCES lesson_types(type_id),
    INDEX idx_session_id (session_id),
    INDEX idx_expires_at (expires_at)
);

-- =========================================
-- 5. View for pending instructor assignments
-- Helps admin see which lessons need instructors assigned
-- =========================================
CREATE OR REPLACE VIEW sjincdb.v_pending_instructor_assignments AS
SELECT 
    psl.scheduled_id,
    psl.purchase_id,
    psl.lesson_number,
    psl.preferred_date,
    psl.preferred_time,
    psl.preferred_day_of_week,
    psl.duration_minutes,
    psl.status,
    spp.student_id,
    spp.student_name,
    spp.student_email,
    spp.package_id,
    spp.lesson_type_id,
    lt.name AS lesson_type_name,
    lp.class_count AS package_class_count,
    pc.tier_name AS category_name,
    spp.remaining_classes,
    spp.total_classes,
    psl.created_at
FROM sjincdb.package_scheduled_lessons psl
JOIN sjincdb.student_package_purchases spp ON psl.purchase_id = spp.purchase_id
JOIN sjincdb.lesson_types lt ON spp.lesson_type_id = lt.type_id
JOIN sjincdb.lesson_packages lp ON spp.package_id = lp.package_id
LEFT JOIN sjincdb.package_categories pc ON lp.category_id = pc.category_id
WHERE psl.status = 'pending_assignment'
ORDER BY psl.preferred_date, psl.preferred_time;

-- =========================================
-- 6. View for available instructors by lesson type
-- Helps admin find instructors for assignments
-- =========================================
CREATE OR REPLACE VIEW sjincdb.v_instructor_availability_by_type AS
SELECT 
    i.instructor_id,
    i.first_name,
    i.last_name,
    i.email,
    i.hourly_rate,
    i.rating,
    lt.type_id AS lesson_type_id,
    lt.name AS lesson_type_name,
    ia.availability_id,
    ia.availability_date,
    ia.start_time,
    ia.end_time,
    ia.duration_minutes,
    ia.is_available,
    -- Check if slot is already booked
    CASE 
        WHEN EXISTS (
            SELECT 1 FROM sjincdb.time_slot_bookings tsb 
            WHERE tsb.availability_id = ia.availability_id 
            AND tsb.status IN ('reserved', 'confirmed')
        ) THEN FALSE 
        ELSE TRUE 
    END AS slot_available
FROM sjincdb.instructors i
JOIN sjincdb.instructor_specialties isp ON i.instructor_id = isp.instructor_id
JOIN sjincdb.lesson_types lt ON isp.type_id = lt.type_id
LEFT JOIN sjincdb.instructor_availability ia ON i.instructor_id = ia.instructor_id
WHERE i.is_active = 1
AND ia.is_available = 1
AND ia.availability_date >= CURDATE()
ORDER BY lt.name, ia.availability_date, ia.start_time;

-- =========================================
-- Sample queries for the new workflow
-- =========================================

-- Query 1: Get all pending assignments for a lesson type
-- SELECT * FROM v_pending_instructor_assignments WHERE lesson_type_id = 1;

-- Query 2: Find available instructors for a specific date/time and lesson type
-- SELECT DISTINCT instructor_id, first_name, last_name, rating
-- FROM v_instructor_availability_by_type 
-- WHERE lesson_type_id = 1 
-- AND availability_date = '2025-01-15'
-- AND start_time <= '16:00:00' 
-- AND end_time >= '17:00:00'
-- AND slot_available = TRUE;

-- Query 3: Get student's package purchases
-- SELECT spp.*, lt.name as lesson_type_name, lp.class_count, pc.tier_name
-- FROM student_package_purchases spp
-- JOIN lesson_types lt ON spp.lesson_type_id = lt.type_id
-- JOIN lesson_packages lp ON spp.package_id = lp.package_id
-- LEFT JOIN package_categories pc ON lp.category_id = pc.category_id
-- WHERE spp.student_id = 'user-uuid-here'
-- AND spp.status = 'active';
