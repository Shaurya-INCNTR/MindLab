-- Add time-slot support to Extended Care addons.
-- has_time_slots: when 1, the enrollment UI offers Before Care (8-9am) and After Care (4-5pm)
--                 as separate counters instead of a single quantity stepper.
-- slot_type: records which time slot was chosen per addon_selection row.
--            NULL = no time-slot distinction (legacy / non-EC addons).

ALTER TABLE camp_addons
  ADD COLUMN has_time_slots TINYINT(1) NOT NULL DEFAULT 0
  AFTER unit_label;

ALTER TABLE camp_addon_selections
  ADD COLUMN slot_type ENUM('before_care','after_care') NULL DEFAULT NULL
  AFTER quantity;
