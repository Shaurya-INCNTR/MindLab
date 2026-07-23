-- PayPal Orders Table for tracking payment transactions
-- Run this on your sjincdb database
use sjincdb;
CREATE TABLE IF NOT EXISTS paypal_orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id VARCHAR(50) NOT NULL UNIQUE,           -- PayPal order ID
    reference_id VARCHAR(100),                       -- Your internal reference (purchase_id, booking_id)
    booking_type ENUM('package_purchase', 'weekly_booking', 'single_lesson') DEFAULT 'single_lesson',
    amount DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(3) DEFAULT 'USD',
    status VARCHAR(20) DEFAULT 'CREATED',           -- CREATED, APPROVED, COMPLETED, CANCELLED
    transaction_id VARCHAR(50),                      -- PayPal capture/transaction ID
    payer_email VARCHAR(255),
    payer_name VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    captured_at TIMESTAMP NULL,
    INDEX idx_order_id (order_id),
    INDEX idx_reference_id (reference_id),
    INDEX idx_status (status)
);

-- To check if table exists and view structure:
-- DESCRIBE paypal_orders;

-- To view all PayPal orders:
-- SELECT * FROM paypal_orders ORDER BY created_at DESC;
