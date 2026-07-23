-- =====================================================================
-- Replace the numbered skill lists in lesson_type_levels.description
-- with concise, meaningful level summaries (robotics, lesson_type_id 27).
-- The individual skills now live in lesson_type_skills.
-- Run on DEV (sjincdb).
-- =====================================================================

SET SQL_SAFE_UPDATES = 0;

UPDATE sjincdb.lesson_type_levels SET description =
  'Get started with robotics by identifying robot parts, building your first EV3 robot, and programming basic movements. Learn sequential programming and engineering safety while working as a team.'
WHERE level_id = 8;

UPDATE sjincdb.lesson_type_levels SET description =
  'Make robots smarter with loops and conditions. Use the Color, Ultrasonic, and Touch sensors to detect colors and obstacles, and program reactions that complete the Obstacle Avoider challenge.'
WHERE level_id = 9;

UPDATE sjincdb.lesson_type_levels SET description =
  'Add precision with the Gyro Sensor. Program exact turns, drive defined shapes, combine multiple sensors, and debug your code to improve accuracy in the Perfect Shape challenge.'
WHERE level_id = 10;

UPDATE sjincdb.lesson_type_levels SET description =
  'Tackle real navigation problems with wall- and line-following, maze strategies, and reliable sensor loops. Improve efficiency, troubleshoot code, and present your work in the Hybrid Navigation challenge.'
WHERE level_id = 11;

UPDATE sjincdb.lesson_type_levels SET description =
  'Design your own challenges and build a fully autonomous robot using all EV3 sensors. Demonstrate advanced coding, creativity, and leadership to earn the Legendary Engineer title.'
WHERE level_id = 12;

UPDATE sjincdb.lesson_type_levels SET description =
  'Explore navigation fundamentals: planned vs. random movement, timing and control, and reaching target locations. Turn movement plans into code and complete a guided navigation challenge.'
WHERE level_id = 13;

UPDATE sjincdb.lesson_type_levels SET description =
  'Master dead reckoning by navigating mazes with timing alone. Reverse paths, reuse and modify code with original functions, and optimize accuracy to win the Reverse Navigation challenge.'
WHERE level_id = 14;

UPDATE sjincdb.lesson_type_levels SET description =
  'Build reactive robots that respond to their environment. Use the Color, Ultrasonic, and Touch sensors together, set sensor priorities, and create color-guided paths in the Color Zone challenge.'
WHERE level_id = 15;

UPDATE sjincdb.lesson_type_levels SET description =
  'Combine gyro precision with layered sensor logic to build advanced navigation. Compare timed vs. gyro turns, program obstacle avoidance and color-guided routing, and conquer the Smart Maze.'
WHERE level_id = 16;

UPDATE sjincdb.lesson_type_levels SET description =
  'Bring it all together by combining every EV3 sensor into an adaptive, auto-maze robot. Create advanced multi-condition strategies, design your own challenge, and present your final maze solution.'
WHERE level_id = 17;

SET SQL_SAFE_UPDATES = 1;
