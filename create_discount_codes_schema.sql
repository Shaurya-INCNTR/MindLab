-- Discount Codes Schema for MindLab
-- Run this SQL to create the discount codes feature

-- Create discount_codes table
CREATE TABLE IF NOT EXISTS discount_codes (
    discount_id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(50) NOT NULL UNIQUE,
    description VARCHAR(255),
    discount_type ENUM('percentage', 'fixed') NOT NULL DEFAULT 'percentage',
    discount_value DECIMAL(10,2) NOT NULL,
    min_purchase_amount DECIMAL(10,2) DEFAULT 0.00,
    max_discount_amount DECIMAL(10,2) DEFAULT NULL,  -- Cap for percentage discounts
    max_uses INT DEFAULT NULL,  -- NULL = unlimited
    current_uses INT DEFAULT 0,
    valid_from DATETIME DEFAULT CURRENT_TIMESTAMP,
    valid_until DATETIME DEFAULT NULL,  -- NULL = no expiry
    applies_to ENUM('all', 'packages', 'weekly_bookings', 'single_lessons') DEFAULT 'all',
    is_active TINYINT(1) DEFAULT 1,
    created_by VARCHAR(100) DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Add discount columns to student_package_purchases
ALTER TABLE student_package_purchases
ADD COLUMN discount_code VARCHAR(50) DEFAULT NULL,
ADD COLUMN discount_amount DECIMAL(10,2) DEFAULT 0.00,
ADD COLUMN original_price DECIMAL(10,2) DEFAULT NULL;

-- Add discount columns to private_lesson_bookings  
ALTER TABLE private_lesson_bookings
ADD COLUMN discount_code VARCHAR(50) DEFAULT NULL,
ADD COLUMN discount_amount DECIMAL(10,2) DEFAULT 0.00,
ADD COLUMN original_price DECIMAL(10,2) DEFAULT NULL;

-- Insert some sample discount codes for testing
INSERT INTO discount_codes (code, description, discount_type, discount_value, min_purchase_amount, max_uses, valid_until, applies_to) VALUES
('SJICWELCOME2026', 'Welcome discount - 10% off', 'percentage', 10.00, 0.00, NULL, DATE_ADD(NOW(), INTERVAL 1 YEAR), 'all'),
('SJIC20OFF2026', '20% off all packages', 'percentage', 20.00, 50.00, 100, DATE_ADD(NOW(), INTERVAL 6 MONTH), 'packages'),
('SJIC15OFF2026', '$15 off any purchase', 'fixed', 15.00, 30.00, 50, DATE_ADD(NOW(), INTERVAL 3 MONTH), 'all'),
('SJICHALFOFFEMPLOYEE', 'Employee Discount - 50% off', 'percentage', 50.00, 0.00, NULL, NULL, 'all');

-- Index for faster lookups
CREATE INDEX idx_discount_codes_code ON discount_codes(code);
CREATE INDEX idx_discount_codes_active ON discount_codes(is_active, valid_from, valid_until);
