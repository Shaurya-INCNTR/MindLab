-- =====================================================
-- ALTER TABLES FOR INSTRUCTOR-SPECIFIC PACKAGES
-- Run this on both DEV and PROD databases
-- =====================================================

USE sjincdb;

-- =====================================================
-- 1. Add instructor_id to lesson_packages table
--    Packages can now be instructor-specific (NULL = any instructor)
-- =====================================================

-- Add instructor_id column
ALTER TABLE lesson_packages
ADD COLUMN instructor_id INT NULL AFTER lesson_type_id,
ADD COLUMN instructor_name VARCHAR(100) NULL AFTER instructor_id,
ADD INDEX idx_instructor_id (instructor_id),
ADD FOREIGN KEY fk_instructor (instructor_id) REFERENCES instructors(instructor_id) ON DELETE SET NULL;

-- Update unique key to include instructor_id (drop old, add new)
-- First check existing unique key name and drop it
ALTER TABLE lesson_packages
DROP INDEX unique_package;

-- Add new unique key that includes instructor_id
ALTER TABLE lesson_packages
ADD UNIQUE KEY unique_package (lesson_type_id, instructor_id, category_id, subject_id, class_count);


-- =====================================================
-- 2. Add preferred_instructor_id to student_package_purchases
--    Records which instructor the student preferred when purchasing
-- =====================================================

ALTER TABLE student_package_purchases
ADD COLUMN preferred_instructor_id INT NULL AFTER package_id,
ADD COLUMN preferred_instructor_name VARCHAR(100) NULL AFTER preferred_instructor_id,
ADD INDEX idx_preferred_instructor (preferred_instructor_id);


-- =====================================================
-- 3. Add instructor_id to package_purchase_cart
--    For cart session before payment
-- =====================================================

ALTER TABLE package_purchase_cart
ADD COLUMN preferred_instructor_id INT NULL AFTER lesson_type_id;


-- =====================================================
-- VIEW: Get packages with instructor info
-- =====================================================

CREATE OR REPLACE VIEW v_lesson_packages_with_instructor AS
SELECT 
    lp.package_id,
    lp.lesson_type_id,
    lt.name AS lesson_type_name,
    lp.instructor_id,
    COALESCE(lp.instructor_name, CONCAT(i.first_name, ' ', i.last_name)) AS instructor_name,
    lp.category_id,
    pc.tier_name AS category_name,
    pc.tier_level,
    lp.subject_id,
    ps.subject_name,
    lp.class_count,
    lp.duration_minutes,
    lp.price,
    lp.is_active,
    lp.created_at,
    lp.updated_at
FROM lesson_packages lp
LEFT JOIN lesson_types lt ON lp.lesson_type_id = lt.type_id
LEFT JOIN instructors i ON lp.instructor_id = i.instructor_id
LEFT JOIN package_categories pc ON lp.category_id = pc.category_id
LEFT JOIN package_subjects ps ON lp.subject_id = ps.subject_id
WHERE lp.is_active = 1;


-- =====================================================
-- HELPFUL QUERIES
-- =====================================================

-- Get all packages for a specific instructor:
-- SELECT * FROM v_lesson_packages_with_instructor WHERE instructor_id = ?;

-- Get generic packages (not instructor-specific):
-- SELECT * FROM v_lesson_packages_with_instructor WHERE instructor_id IS NULL;

-- Get packages for a lesson type, including generic and instructor-specific:
-- SELECT * FROM v_lesson_packages_with_instructor WHERE lesson_type_id = ?;
