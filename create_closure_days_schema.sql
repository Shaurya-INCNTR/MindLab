-- Closure days: dates on which NO private lessons can be booked
-- and instructors are considered unavailable.
-- Admin can CRUD entries; "federal_holiday" rows are seeded but still editable/deletable.

CREATE TABLE IF NOT EXISTS closure_days (
    closure_id    INT AUTO_INCREMENT PRIMARY KEY,
    closure_date  DATE NOT NULL,
    label         VARCHAR(150) NOT NULL,
    type          ENUM('federal_holiday', 'custom') NOT NULL DEFAULT 'custom',
    notes         TEXT NULL,
    created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_closure_days_date (closure_date),
    KEY idx_closure_days_date (closure_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Seed US Federal Holidays (2026-2027). Admin can edit/delete from UI.
INSERT IGNORE INTO closure_days (closure_date, label, type, notes) VALUES
-- 2026
('2026-01-01', "New Year's Day",                  'federal_holiday', 'US federal holiday'),
('2026-01-19', "Martin Luther King Jr. Day",      'federal_holiday', 'US federal holiday'),
('2026-02-16', "Presidents' Day",                 'federal_holiday', 'US federal holiday'),
('2026-05-25', "Memorial Day",                    'federal_holiday', 'US federal holiday'),
('2026-06-19', "Juneteenth National Independence Day", 'federal_holiday', 'US federal holiday'),
('2026-07-03', "Independence Day (observed)",     'federal_holiday', 'US federal holiday - Jul 4 falls on Saturday'),
('2026-07-04', "Independence Day",                'federal_holiday', 'US federal holiday'),
('2026-09-07', "Labor Day",                       'federal_holiday', 'US federal holiday'),
('2026-10-12', "Columbus Day",                    'federal_holiday', 'US federal holiday'),
('2026-11-11', "Veterans Day",                    'federal_holiday', 'US federal holiday'),
('2026-11-26', "Thanksgiving Day",                'federal_holiday', 'US federal holiday'),
('2026-12-25', "Christmas Day",                   'federal_holiday', 'US federal holiday'),
-- 2027
('2027-01-01', "New Year's Day",                  'federal_holiday', 'US federal holiday'),
('2027-01-18', "Martin Luther King Jr. Day",      'federal_holiday', 'US federal holiday'),
('2027-02-15', "Presidents' Day",                 'federal_holiday', 'US federal holiday'),
('2027-05-31', "Memorial Day",                    'federal_holiday', 'US federal holiday'),
('2027-06-18', "Juneteenth (observed)",           'federal_holiday', 'US federal holiday - Jun 19 falls on Saturday'),
('2027-06-19', "Juneteenth National Independence Day", 'federal_holiday', 'US federal holiday'),
('2027-07-04', "Independence Day",                'federal_holiday', 'US federal holiday'),
('2027-07-05', "Independence Day (observed)",     'federal_holiday', 'US federal holiday - Jul 4 falls on Sunday'),
('2027-09-06', "Labor Day",                       'federal_holiday', 'US federal holiday'),
('2027-10-11', "Columbus Day",                    'federal_holiday', 'US federal holiday'),
('2027-11-11', "Veterans Day",                    'federal_holiday', 'US federal holiday'),
('2027-11-25', "Thanksgiving Day",                'federal_holiday', 'US federal holiday'),
('2027-12-24', "Christmas Day (observed)",        'federal_holiday', 'US federal holiday - Dec 25 falls on Saturday'),
('2027-12-25', "Christmas Day",                   'federal_holiday', 'US federal holiday');
