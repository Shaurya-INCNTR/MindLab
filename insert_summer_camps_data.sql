-- =============================================================================
-- Summer Camp 2026 â€” Data Migration Script
-- Generated from dev DB (YOUR_DEV_SERVER_IP) on 2026-07-08
--
-- BEFORE RUNNING ON PROD, verify:
--   1. lesson_types IDs exist:  3=Coding, 4=Chess, 5=Other, 26=Physics, 27=Robotics
--      SELECT type_id, name FROM lesson_types WHERE type_id IN (3,4,5,26,27);
--   2. instructor_id=27 exists in prod instructors table (all camps reference it).
--      If not, change 27 â†’ NULL in the camps INSERT below, or the correct prod ID.
--      SELECT instructor_id, first_name, last_name FROM instructors WHERE instructor_id = 27;
--
-- Script is idempotent: INSERT IGNORE skips rows whose primary key already exists.
-- =============================================================================

-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 1. camp_seasons
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
INSERT IGNORE INTO camp_seasons (season_id, name, start_date, end_date, status)
VALUES (1, 'Summer Camp 2026', '2026-06-22', '2026-08-28', 'published');


-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 2. camps  (instructor_id=27 on all rows â€” verify above)
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
INSERT IGNORE INTO camps
  (camp_id, season_id, name, description, type_id, instructor_id,
   week_start_date, week_end_date, days_of_week,
   daily_start_time, daily_end_time, price, max_students, status)
VALUES

(1, 1, 'Chess & Games of Strategy (June)',
 'Chess for all levels, grades K-12. We\'ll help you stretch your skills and build your strategy to a winning, streamlined choreography. We teach in small groups and pair students with competitive opponents, ensuring that every level of chess player will progress.',
 4, 27, '2026-06-22', '2026-06-28', 'Monday,Tuesday,Wednesday,Thursday,Friday',
 '09:00:00', '16:00:00', 450.00, 12, 'completed'),

(2, 1, 'LEGO Engineering: Bricks to Bots',
 'This camp is about everything LEGO: building with classic lego bricks, completing Technic and robotic challenges. You\'ll also hone your building skills with design activities and structural engineering challenges.\n\nThis week is NUT FREE. Please do not send any items in packed lunches or snack that contain any nuts.',
 27, 27, '2026-06-29', '2026-07-05', 'Monday,Tuesday,Wednesday,Thursday,Friday',
 '09:00:00', '16:00:00', 450.00, 12, 'open'),

(3, 1, 'Energy Quest: Powering our World',
 'Learn about the sources of energy that power our world, from sun and wind to waves and plants. Through thought experiments and engineering challenges, students will discover how energy is generated, transformed, and used every day. Activities might include building circuits, investigating phototropism, or making a potential energy powered vehicle.\n\nThis week is NUT FREE. Please do not send any items in packed lunches or snack that contain any nuts.',
 5, 27, '2026-07-06', '2026-07-12', 'Monday,Tuesday,Wednesday,Thursday,Friday',
 '09:00:00', '16:00:00', 450.00, 12, 'open'),

(4, 1, 'Beginner Chess',
 'SJIC has over 10 years of experience developing players\' chess skills from first games to national championships, and our beginner\'s summer camp is the perfect place to start a chess journey. Students are introduced to the game, learning how pieces move & capture, chess rules, and how to start & finish a game successfully. We build good habits from the beginning, teaching students key strategies for each piece. Between games & lessons, we make sure to schedule other STEM activities, giving students a fun way to practice other problem solving skills.\n\nThis week is NUT FREE. Please do not send any items in packed lunches or snack that contain any nuts.',
 4, 27, '2026-07-13', '2026-07-19', 'Monday,Tuesday,Wednesday,Thursday,Friday',
 '09:00:00', '16:00:00', 450.00, 12, 'open'),

(5, 1, '3D Printing & Engineering Design',
 'At this engineering bootcamp, you\'ll learn how to think in 3D! We\'ll teach you the fundamentals of 3D Computer Aided Design in Tinkercad, and you\'ll see your models printed in real life with our Bambu Lab 3D printer. We also have other building challenges planned - projects may include building attachments for a LEGO EV3 robot or constructing a drone obstacle course.\n\nThis week is NUT FREE. Please do not send any items in packed lunches or snack that contain any nuts.',
 27, 27, '2026-07-20', '2026-07-26', 'Monday,Tuesday,Wednesday,Thursday,Friday',
 '09:00:00', '16:00:00', 450.00, 12, 'open'),

(6, 1, 'Worldbuilding: Plot to Pixels',
 'Bring your creativity to life across media platforms. Design your own stories from the ground up, stepping into the shoes of game developers, book writers, screenwriters, and more. Participants will create in-depth original characters and develop interactive stories by exploring what drives a plot and engages the audience in your character\'s dilemma. We will learn how to set a scene and design rich worlds to explore a virtual reality. Through the week we will explore using visual and sound choices to engage a player or audience. Using tools and activities inspired by game design, filmmaking, creative writing, sound engineering, and visual storytelling, students will experiment with everything from character arcs and dialogue to music, motion, and digital storytelling techniques.',
 5, 27, '2026-07-27', '2026-08-02', 'Monday,Tuesday,Wednesday,Thursday,Friday',
 '09:00:00', '16:00:00', 450.00, 12, 'open'),

(7, 1, 'Planet Quest',
 'Blast off with us into this space-themed camp! This week, we\'re building rockets, making telescopes, and learning the science behind some of the craziest things in space. If you\'ve ever wondered how black holes work or why the Milky Way is shaped like a spiral, you\'ll learn through this week through hands-on experiments. Other activities may include making a model of the solar system, measuring the distance between stars, and doing space-themed engineering challenges.',
 5, 27, '2026-08-03', '2026-08-09', 'Monday,Tuesday,Wednesday,Thursday,Friday',
 '09:00:00', '16:00:00', 450.00, 12, 'open'),

(8, 1, 'Coding and Decoding',
 'Ever wonder how the phone works? Or how soldiers passed information during the world wars? This camp is programming meets detective work and uses for codes throughout history. Example activities include: build a morse code machine, programming a robot, learn to write your name in binary, learn about connectivity between devices (like telegrams, Bluetooth, Internet of Things) and more!',
 3, 27, '2026-08-10', '2026-08-16', 'Monday,Tuesday,Wednesday,Thursday,Friday',
 '09:00:00', '16:00:00', 450.00, 12, 'open'),

(9, 1, 'Entrepreneurship & R&D Innovation Experience',
 'Summer Camp Week 9: August 17th-21st, 2026\n\nEntrepreneurship & R&D Innovation Experience is for curious middle schoolers who want to turn ideas into impact.\n\nWe will pair students in small, collaborative teams of 2-3 campers with different strengthsâ€”such as coding, engineering, design, and problem-solving. Each team will identify a real-world challenge and develop a product-based solution from concept to prototype. This can be a solution of a service, app, company or machine.\n\nOur students will be guided by professional engineers and programmers, experiencing the full innovation cycle: brainstorming, research, design, testing, iteration, and presentation. Mentors will provide structure, technical guidance, tools, materials, and dedicated workspace while encouraging teamwork, logical independent thinking and creativity.\n\nBy the end of the week, campers will have built and refined an original invention or service experience with a business plan like a real start-up. They will gain hands-on experience in R&D and entrepreneurship, and learn how collaboration and innovation drive real world solutions.\n\nThis week is designed to take you through the product development process, starting with creating original ideas and ending with an actual prototype and a plan to bring it to market. Participants will have access to SJIC\'s makerspace resources, from 3D printers to tools to microcontrollers, to realize their ideas. Our teachers will guide them through the process with workshops on Computer Aided Design, coding, finance, and more.\n\nThis week is NUT FREE. Please do not send any items in packed lunches or snack that contain any nuts.',
 5, 27, '2026-08-17', '2026-08-23', 'Monday,Tuesday,Wednesday,Thursday,Friday',
 '09:00:00', '16:00:00', 450.00, 12, 'open'),

(10, 1, 'Chess & Games of Strategy (August)',
 'Chess for all levels, grades K-12. We\'ll help you stretch your skills and build your strategy to a winning, streamlined choreography. We teach in small groups and pair students with competitive opponents, ensuring that every level of chess player will progress.',
 4, 27, '2026-08-24', '2026-08-30', 'Monday,Tuesday,Wednesday,Thursday,Friday',
 '09:00:00', '16:00:00', 450.00, 12, 'open');


-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 3. camp_addons  (one Extended Care addon per camp)
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
INSERT IGNORE INTO camp_addons
  (addon_id, camp_id, name, description, price_per_unit, unit_label, is_active)
VALUES
(1,  1,  'Extended Care', 'Extended care is available from 8-9 am and 4-5 pm, and must be purchased at least 24 hours in advance.', 10.00, 'drop-in', 1),
(2,  2,  'Extended Care', 'Extended care is available from 8-9 am and 4-5 pm, and must be purchased at least 24 hours in advance.', 10.00, 'drop-in', 1),
(3,  3,  'Extended Care', 'Extended care is available from 8-9 am and 4-5 pm, and must be purchased at least 24 hours in advance.', 10.00, 'drop-in', 1),
(4,  4,  'Extended Care', 'Extended care is available from 8-9 am and 4-5 pm, and must be purchased at least 24 hours in advance.', 10.00, 'drop-in', 1),
(5,  5,  'Extended Care', 'Extended care is available from 8-9 am and 4-5 pm, and must be purchased at least 24 hours in advance.', 10.00, 'drop-in', 1),
(6,  6,  'Extended Care', 'Extended care is available from 8-9 am and 4-5 pm, and must be purchased at least 24 hours in advance.', 10.00, 'drop-in', 1),
(7,  7,  'Extended Care', 'Extended care is available from 8-9 am and 4-5 pm, and must be purchased at least 24 hours in advance.', 10.00, 'drop-in', 1),
(8,  8,  'Extended Care', 'Extended care is available from 8-9 am and 4-5 pm, and must be purchased at least 24 hours in advance.', 10.00, 'drop-in', 1),
(9,  9,  'Extended Care', 'Extended care is available from 8-9 am and 4-5 pm, and must be purchased at least 24 hours in advance.', 10.00, 'drop-in', 1),
(10, 10, 'Extended Care', 'Extended care is available from 8-9 am and 4-5 pm, and must be purchased at least 24 hours in advance.', 10.00, 'drop-in', 1);
