-- Generic key/value store for admin-editable text shown in the app (as
-- opposed to sjincdb_feature_flags, which is boolean on/off switches only).
-- New, isolated table. Never edit existing schema files (CLAUDE.md).

CREATE TABLE IF NOT EXISTS sjincdb_app_settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    setting_key VARCHAR(100) NOT NULL UNIQUE,
    setting_value TEXT,
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE INDEX idx_app_setting_key ON sjincdb_app_settings(setting_key);

INSERT INTO sjincdb_app_settings (setting_key, setting_value, description) VALUES
('home_schedule_season', 'Summer', 'Season word shown in the Home screen calendar heading, e.g. "Summer Class Schedule"')
ON DUPLICATE KEY UPDATE setting_key = setting_key;
