-- E-Gift Cards: OTP-verified, PayPal-only purchase flow
-- New, isolated tables. Never edit existing schema files (CLAUDE.md).

-- email_otp_codes: generic one-time-passcode store, scoped by `purpose` so it
-- can be reused for future verification flows beyond gift cards.
CREATE TABLE IF NOT EXISTS email_otp_codes (
    otp_id INT AUTO_INCREMENT PRIMARY KEY,
    users_id VARCHAR(36) NOT NULL,
    email VARCHAR(255) NOT NULL,
    purpose VARCHAR(50) NOT NULL DEFAULT 'gift_card_purchase',
    otp_code VARCHAR(10) NOT NULL,
    attempts INT NOT NULL DEFAULT 0,
    verification_token VARCHAR(64) DEFAULT NULL,
    consumed_at TIMESTAMP NULL DEFAULT NULL,
    purchase_completed_at TIMESTAMP NULL DEFAULT NULL,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_email_otp_user FOREIGN KEY (users_id) REFERENCES Users(users_id)
);

CREATE INDEX idx_email_otp_lookup ON email_otp_codes(users_id, purpose, consumed_at);

-- gift_cards: purchased E-Gift Cards. Always emailed to the purchaser's own
-- account email (recipient_email kept distinct from Users for an immutable
-- record even if the account email later changes).
CREATE TABLE IF NOT EXISTS gift_cards (
    gift_card_id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    purchaser_users_id VARCHAR(36) NOT NULL,
    recipient_email VARCHAR(255) NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'USD',
    balance DECIMAL(10,2) NOT NULL,
    status ENUM('active','redeemed','cancelled') NOT NULL DEFAULT 'active',
    paypal_order_id VARCHAR(64) DEFAULT NULL,
    paypal_transaction_id VARCHAR(64) DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    redeemed_at TIMESTAMP NULL DEFAULT NULL,
    CONSTRAINT fk_gift_card_purchaser FOREIGN KEY (purchaser_users_id) REFERENCES Users(users_id)
);

CREATE INDEX idx_gift_cards_code ON gift_cards(code);
CREATE INDEX idx_gift_cards_purchaser ON gift_cards(purchaser_users_id);

-- gift_card_transactions: full audit log of every purchase and redemption.
-- Never deleted; every deduction from _apply_gift_card writes a row here.
CREATE TABLE IF NOT EXISTS gift_card_transactions (
    txn_id          INT AUTO_INCREMENT PRIMARY KEY,
    gift_card_id    INT NOT NULL,
    transaction_type ENUM('purchase','redemption') NOT NULL,
    amount          DECIMAL(10,2) NOT NULL,
    balance_before  DECIMAL(10,2) NOT NULL,
    balance_after   DECIMAL(10,2) NOT NULL,
    used_by_users_id VARCHAR(36) NULL,
    used_by_name    VARCHAR(255) NULL,
    used_by_email   VARCHAR(255) NULL,
    used_by_phone   VARCHAR(50)  NULL,
    used_for        VARCHAR(500) NULL,
    booking_id      INT NULL,
    ip_address      VARCHAR(45)  NULL,
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_gct_gift_card FOREIGN KEY (gift_card_id) REFERENCES gift_cards(gift_card_id)
);
CREATE INDEX idx_gct_gift_card ON gift_card_transactions(gift_card_id);
CREATE INDEX idx_gct_used_by   ON gift_card_transactions(used_by_users_id);
