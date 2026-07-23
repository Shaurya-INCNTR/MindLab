-- password_reset_tokens: short-lived proof that a user answered their
-- security question correctly, required by /resetpassword before it will
-- change a password. Replaces the prior design where the plaintext answer
-- was sent to the browser and compared client-side (an unauthenticated
-- account-takeover oracle).
CREATE TABLE IF NOT EXISTS password_reset_tokens (
    token_id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    reset_token VARCHAR(64) NOT NULL UNIQUE,
    consumed_at TIMESTAMP NULL DEFAULT NULL,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_password_reset_token ON password_reset_tokens(reset_token);
CREATE INDEX idx_password_reset_email ON password_reset_tokens(email);
