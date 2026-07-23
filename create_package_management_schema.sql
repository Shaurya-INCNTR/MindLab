-- Package Management System Database Schema
-- This replaces hardcoded packages with a dynamic database-driven system
use sjincdb;

-- Create package categories table (Bronze, Gold tiers)
CREATE TABLE IF NOT EXISTS package_categories (
    category_id INT PRIMARY KEY AUTO_INCREMENT,
    tier_name VARCHAR(50) NOT NULL,
    tier_level INT NOT NULL,
    description TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY unique_tier (tier_name)
);

-- Create package subjects table (Math, Chess, etc.)
CREATE TABLE IF NOT EXISTS package_subjects (
    subject_id INT PRIMARY KEY AUTO_INCREMENT,
    subject_name VARCHAR(100) NOT NULL,
    description TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY unique_subject (subject_name)
);

-- Create lesson packages table (main package definitions)
CREATE TABLE IF NOT EXISTS lesson_packages (
    package_id INT PRIMARY KEY AUTO_INCREMENT,
    lesson_type_id INT NOT NULL,
    category_id INT NOT NULL,
    subject_id INT NOT NULL,
    class_count INT NOT NULL,
    duration_minutes INT NOT NULL DEFAULT 60,
    price DECIMAL(10,2) NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    FOREIGN KEY (lesson_type_id) REFERENCES lesson_types(type_id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES package_categories(category_id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES package_subjects(subject_id) ON DELETE CASCADE,
    
    UNIQUE KEY unique_package (lesson_type_id, category_id, subject_id, class_count)
);

-- Insert default package categories
INSERT INTO package_categories (tier_name, tier_level, description) VALUES
('Bronze', 1, 'Standard tier with basic features'),
('Gold', 2, 'Premium tier with enhanced features')
ON DUPLICATE KEY UPDATE 
    tier_level = VALUES(tier_level),
    description = VALUES(description);

-- Insert subjects based on existing lesson_types table
INSERT INTO package_subjects (subject_name, description) VALUES
('AI', 'Artificial Intelligence and Machine Learning concepts'),
('Math', 'Mathematics tutoring and problem solving'),
('Coding', 'Programming and software development'),
('Chess', 'Chess strategy and gameplay improvement'),
('Other', 'Custom lesson topics'),
('Video', 'Video production, editing, and digital media creation')
ON DUPLICATE KEY UPDATE 
    description = VALUES(description);
-- Get IDs for package categories and subjects
SET @bronze_id = (SELECT category_id FROM package_categories WHERE tier_name = 'Bronze');
SET @gold_id = (SELECT category_id FROM package_categories WHERE tier_name = 'Gold');
SET @ai_id = (SELECT subject_id FROM package_subjects WHERE subject_name = 'AI');
SET @math_id = (SELECT subject_id FROM package_subjects WHERE subject_name = 'Math');
SET @coding_id = (SELECT subject_id FROM package_subjects WHERE subject_name = 'Coding');
SET @chess_id = (SELECT subject_id FROM package_subjects WHERE subject_name = 'Chess');
SET @other_id = (SELECT subject_id FROM package_subjects WHERE subject_name = 'Other');
SET @video_id = (SELECT subject_id FROM package_subjects WHERE subject_name = 'Video');

-- Get lesson type IDs from your existing lesson_types table
SET @ai_lesson_id = (SELECT type_id FROM lesson_types WHERE name = 'AI');
SET @math_lesson_id = (SELECT type_id FROM lesson_types WHERE name = 'Math');
SET @coding_lesson_id = (SELECT type_id FROM lesson_types WHERE name = 'Coding');
SET @chess_lesson_id = (SELECT type_id FROM lesson_types WHERE name = 'Chess');
SET @other_lesson_id = (SELECT type_id FROM lesson_types WHERE name = 'Other');
SET @video_lesson_id = (SELECT type_id FROM lesson_types WHERE name = 'Video');

-- Insert lesson packages based on your existing lesson_types and their base prices
-- AI packages (base price: $65.00)
INSERT INTO lesson_packages (lesson_type_id, category_id, subject_id, class_count, duration_minutes, price) VALUES
-- Bronze AI packages
(@ai_lesson_id, @bronze_id, @ai_id, 1, 60, 65.00),
(@ai_lesson_id, @bronze_id, @ai_id, 5, 60, 300.00),   -- 5 * 60 = $60/class
(@ai_lesson_id, @bronze_id, @ai_id, 10, 60, 550.00),  -- 10 * 55 = $55/class  
(@ai_lesson_id, @bronze_id, @ai_id, 25, 60, 1250.00), -- 25 * 50 = $50/class
-- Gold AI packages (premium pricing)
(@ai_lesson_id, @gold_id, @ai_id, 1, 60, 75.00),
(@ai_lesson_id, @gold_id, @ai_id, 5, 60, 350.00),     -- 5 * 70 = $70/class
(@ai_lesson_id, @gold_id, @ai_id, 10, 60, 650.00),    -- 10 * 65 = $65/class
(@ai_lesson_id, @gold_id, @ai_id, 25, 60, 1500.00),   -- 25 * 60 = $60/class

-- Math packages (base price: $65.00)
-- Bronze Math packages
(@math_lesson_id, @bronze_id, @math_id, 1, 60, 65.00),
(@math_lesson_id, @bronze_id, @math_id, 5, 60, 300.00),
(@math_lesson_id, @bronze_id, @math_id, 10, 60, 550.00),
(@math_lesson_id, @bronze_id, @math_id, 25, 60, 1250.00),
-- Gold Math packages
(@math_lesson_id, @gold_id, @math_id, 1, 60, 65.00),   -- From screenshot: $65
(@math_lesson_id, @gold_id, @math_id, 5, 60, 300.00),   -- From screenshot: $300
(@math_lesson_id, @gold_id, @math_id, 10, 60, 575.00),  -- From screenshot: $575
(@math_lesson_id, @gold_id, @math_id, 25, 60, 1450.00), -- From screenshot: $1,450

-- Coding packages (base price: $65.00)
-- Bronze Coding packages
(@coding_lesson_id, @bronze_id, @coding_id, 1, 60, 65.00),
(@coding_lesson_id, @bronze_id, @coding_id, 5, 60, 300.00),
(@coding_lesson_id, @bronze_id, @coding_id, 10, 60, 550.00),
(@coding_lesson_id, @bronze_id, @coding_id, 25, 60, 1250.00),
-- Gold Coding packages
(@coding_lesson_id, @gold_id, @coding_id, 1, 60, 65.00),   -- From screenshot: $65
(@coding_lesson_id, @gold_id, @coding_id, 5, 60, 300.00),   -- From screenshot: $300
(@coding_lesson_id, @gold_id, @coding_id, 10, 60, 575.00),  -- From screenshot: $575
(@coding_lesson_id, @gold_id, @coding_id, 25, 60, 1450.00), -- From screenshot: $1,450

-- Chess packages (base price: $45.00 - different pricing!)
-- Bronze Chess packages
(@chess_lesson_id, @bronze_id, @chess_id, 1, 60, 45.00),
(@chess_lesson_id, @bronze_id, @chess_id, 5, 60, 200.00),   -- From screenshot: $200
(@chess_lesson_id, @bronze_id, @chess_id, 10, 60, 375.00),  -- From screenshot: $375
(@chess_lesson_id, @bronze_id, @chess_id, 25, 60, 950.00),  -- From screenshot: $950
-- Gold Chess packages
(@chess_lesson_id, @gold_id, @chess_id, 1, 60, 65.00),      -- From screenshot: $65
(@chess_lesson_id, @gold_id, @chess_id, 5, 60, 300.00),     -- From screenshot: $300
(@chess_lesson_id, @gold_id, @chess_id, 10, 60, 575.00),    -- From screenshot: $575
(@chess_lesson_id, @gold_id, @chess_id, 25, 60, 1450.00),   -- From screenshot: $1,450

-- Video packages (base price: $65.00)
-- Bronze Video packages
(@video_lesson_id, @bronze_id, @video_id, 1, 60, 65.00),
(@video_lesson_id, @bronze_id, @video_id, 5, 60, 300.00),
(@video_lesson_id, @bronze_id, @video_id, 10, 60, 550.00),
(@video_lesson_id, @bronze_id, @video_id, 25, 60, 1250.00),
-- Gold Video packages
(@video_lesson_id, @gold_id, @video_id, 1, 60, 65.00),   -- From screenshot: $65
(@video_lesson_id, @gold_id, @video_id, 5, 60, 300.00),   -- From screenshot: $300
(@video_lesson_id, @gold_id, @video_id, 10, 60, 575.00),  -- From screenshot: $575
(@video_lesson_id, @gold_id, @video_id, 25, 60, 1450.00), -- From screenshot: $1,450

-- Other packages (base price: $55.00)
-- Bronze Other packages
(@other_lesson_id, @bronze_id, @other_id, 1, 60, 55.00),
(@other_lesson_id, @bronze_id, @other_id, 5, 60, 250.00),   -- 5 * 50 = $50/class
(@other_lesson_id, @bronze_id, @other_id, 10, 60, 450.00),  -- 10 * 45 = $45/class
(@other_lesson_id, @bronze_id, @other_id, 25, 60, 1000.00), -- 25 * 40 = $40/class
-- Gold Other packages
(@other_lesson_id, @gold_id, @other_id, 1, 60, 65.00),
(@other_lesson_id, @gold_id, @other_id, 5, 60, 300.00),     -- 5 * 60 = $60/class
(@other_lesson_id, @gold_id, @other_id, 10, 60, 550.00),    -- 10 * 55 = $55/class
(@other_lesson_id, @gold_id, @other_id, 25, 60, 1250.00)    -- 25 * 50 = $50/class
ON DUPLICATE KEY UPDATE 
    duration_minutes = VALUES(duration_minutes),
    price = VALUES(price);

-- Create indexes for better performance
CREATE INDEX idx_lesson_packages_type_id ON lesson_packages(lesson_type_id);
CREATE INDEX idx_lesson_packages_category_id ON lesson_packages(category_id);
CREATE INDEX idx_lesson_packages_subject_id ON lesson_packages(subject_id);
CREATE INDEX idx_lesson_packages_active ON lesson_packages(is_active);

-- Display the created packages for verification
SELECT 
    lp.package_id,
    lt.name as lesson_type,
    pc.tier_name as tier,
    ps.subject_name as subject,
    lp.class_count,
    lp.duration_minutes,
    lp.price,
    lp.is_active
FROM lesson_packages lp
JOIN lesson_types lt ON lp.lesson_type_id = lt.type_id
JOIN package_categories pc ON lp.category_id = pc.category_id  
JOIN package_subjects ps ON lp.subject_id = ps.subject_id
ORDER BY lt.name, pc.tier_level, ps.subject_name, lp.class_count;