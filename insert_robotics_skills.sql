-- =====================================================================
-- Robotics (lesson_type_id = 27) skills for lesson_type_levels 8-17
-- Each skill is derived from the level's learning objectives.
-- icon defaults to 'ribbon-outline', badge_color defaults to '#16a34a'
-- Tier color scheme:
--   Beginner     -> #16a34a (green)
--   Junior       -> #0284c7 (blue)
--   Intermediate -> #7c3aed (purple)
--   Advanced     -> #ea580c (orange)
--   Elite        -> #dc2626 (red)
-- Run on DEV (sjincdb). Safe to re-run only after clearing prior inserts.
-- =====================================================================

-- Disable safe update mode for this session so the script runs cleanly.
SET SQL_SAFE_UPDATES = 0;

-- ----- Level 8: Beginner- Level 1 -----
INSERT INTO sjincdb.lesson_type_skills (level_id, name, description, icon, badge_color, sort_order, is_active) VALUES
(8, 'Identify Robot Parts',        'Identify important robot parts.',            'hardware-chip-outline', '#16a34a', 10, 1),
(8, 'Build Basic EV3 Robot',       'Build a basic EV3 robot.',                   'build-outline',         '#16a34a', 20, 1),
(8, 'Learn Teamwork',              'Learn teamwork while building and coding.',  'people-outline',        '#16a34a', 30, 1),
(8, 'Understand Real Robotics',    'Understand how real-world robotics works.',  'globe-outline',         '#16a34a', 40, 1),
(8, 'Connect Motors',              'Connect motors to the EV3 brick.',           'flash-outline',         '#16a34a', 50, 1),
(8, 'Basic Robot Movement',        'Learn basic robot movement.',                'navigate-outline',      '#16a34a', 60, 1),
(8, 'Forward and Backward',        'Move forward and backward.',                 'swap-vertical-outline', '#16a34a', 70, 1),
(8, 'Turn Left and Right',         'Turn left and right.',                       'git-compare-outline',   '#16a34a', 80, 1),
(8, 'Stop Correctly',              'Stop a robot correctly.',                    'stop-circle-outline',   '#16a34a', 90, 1),
(8, 'Sequential Programming',      'Understand sequential programming.',         'list-outline',          '#16a34a', 100, 1),
(8, 'Program Simple Movement',     'Program a simple movement sequence.',        'code-slash-outline',    '#16a34a', 110, 1),
(8, 'Engineering Safety',          'Practice engineering safety.',              'shield-checkmark-outline', '#16a34a', 120, 1);

-- ----- Level 9: Junior- Level 1 -----
INSERT INTO sjincdb.lesson_type_skills (level_id, name, description, icon, badge_color, sort_order, is_active) VALUES
(9, 'Understand Loops',            'Understand loops.',                          'repeat-outline',        '#0284c7', 10, 1),
(9, 'Create a Forever Loop',       'Create a forever loop.',                     'infinite-outline',      '#0284c7', 20, 1),
(9, 'Program Repeated Movements',  'Program repeated movements.',                'sync-outline',          '#0284c7', 30, 1),
(9, 'Condition Statements',        'Learn condition statements.',                'git-branch-outline',    '#0284c7', 40, 1),
(9, 'Use the Color Sensor',        'Use the Color Sensor.',                      'color-palette-outline', '#0284c7', 50, 1),
(9, 'Red/Green Reactions',         'Program Red/Green light reactions.',         'flash-outline',         '#0284c7', 60, 1),
(9, 'Detect Colors',               'Detect colors successfully.',                'eye-outline',           '#0284c7', 70, 1),
(9, 'Use Ultrasonic Sensor',       'Use the Ultrasonic Sensor.',                 'radio-outline',         '#0284c7', 80, 1),
(9, 'Detect Obstacles',            'Detect nearby obstacles.',                   'warning-outline',       '#0284c7', 90, 1),
(9, 'Use the Touch Sensor',        'Use the Touch Sensor.',                      'finger-print-outline',  '#0284c7', 100, 1),
(9, 'Reverse After Collision',     'Program reverse after collision.',           'arrow-undo-outline',    '#0284c7', 110, 1),
(9, 'Obstacle Avoider Challenge',  'Complete the Obstacle Avoider challenge.',   'trophy-outline',        '#0284c7', 120, 1);

-- ----- Level 10: Intermediate- Level 1 -----
INSERT INTO sjincdb.lesson_type_skills (level_id, name, description, icon, badge_color, sort_order, is_active) VALUES
(10, 'Understand Gyro Sensor',     'Understand the Gyro Sensor.',                'compass-outline',       '#7c3aed', 10, 1),
(10, 'Reset Gyro Values',          'Reset gyro values.',                         'refresh-outline',       '#7c3aed', 20, 1),
(10, 'Program a Degree Turn',      'Program a precise degree turn.',             'git-compare-outline',   '#7c3aed', 30, 1),
(10, 'Drive in a Square',          'Drive in a square.',                         'square-outline',        '#7c3aed', 40, 1),
(10, 'Drive a Custom Shape',       'Drive in a custom shape.',                   'shapes-outline',        '#7c3aed', 50, 1),
(10, 'Combine Multiple Sensors',   'Combine multiple sensors.',                  'layers-outline',        '#7c3aed', 60, 1),
(10, 'Color + Ultrasonic',         'Use Color + Ultrasonic together.',           'options-outline',       '#7c3aed', 70, 1),
(10, 'Touch + Gyro',               'Use Touch + Gyro together.',                 'options-outline',       '#7c3aed', 80, 1),
(10, 'Debug a Program',            'Debug a robot program.',                     'bug-outline',           '#7c3aed', 90, 1),
(10, 'Improve Accuracy',           'Improve robot accuracy.',                    'speedometer-outline',   '#7c3aed', 100, 1),
(10, 'Explain Sensor Reaction',    'Explain a sensor reaction.',                 'chatbubble-outline',    '#7c3aed', 110, 1),
(10, 'Perfect Shape Challenge',    'Complete the Perfect Shape challenge.',      'trophy-outline',        '#7c3aed', 120, 1);

-- ----- Level 11: Advanced- Level 1 -----
INSERT INTO sjincdb.lesson_type_skills (level_id, name, description, icon, badge_color, sort_order, is_active) VALUES
(11, 'Program Wall-Follower',      'Program a wall-follower.',                   'git-merge-outline',     '#ea580c', 10, 1),
(11, 'Program Line-Follower',      'Program a line-follower.',                   'trail-sign-outline',    '#ea580c', 20, 1),
(11, 'Maze Strategy',              'Create a maze strategy.',                    'map-outline',           '#ea580c', 30, 1),
(11, 'React to Conditions',        'React to multiple conditions.',              'git-branch-outline',    '#ea580c', 40, 1),
(11, 'Reliable Sensor Loop',       'Build a reliable sensor loop.',              'repeat-outline',        '#ea580c', 50, 1),
(11, 'Improve Efficiency',         'Improve robot efficiency.',                  'speedometer-outline',   '#ea580c', 60, 1),
(11, 'Solve Creatively',           'Solve challenges creatively.',               'bulb-outline',          '#ea580c', 70, 1),
(11, 'Improve Robot Design',       'Improve a robot design.',                    'construct-outline',     '#ea580c', 80, 1),
(11, 'Take Peer Advice',           'Take advice from peers.',                    'people-outline',        '#ea580c', 90, 1),
(11, 'Present a Project',          'Present a robot project.',                   'easel-outline',         '#ea580c', 100, 1),
(11, 'Troubleshoot Coding',        'Troubleshoot coding issues.',                'bug-outline',           '#ea580c', 110, 1),
(11, 'Hybrid Navigation',          'Complete the Hybrid Navigation challenge.',  'trophy-outline',        '#ea580c', 120, 1);

-- ----- Level 12: Elite- Level 1 -----
INSERT INTO sjincdb.lesson_type_skills (level_id, name, description, icon, badge_color, sort_order, is_active) VALUES
(12, 'Design Original Challenge',  'Design an original challenge.',              'create-outline',        '#dc2626', 10, 1),
(12, 'Custom Robot Behavior',      'Create a custom robot behavior.',            'sparkles-outline',      '#dc2626', 20, 1),
(12, 'Use All EV3 Sensors',        'Use all EV3 sensors.',                       'layers-outline',        '#dc2626', 30, 1),
(12, 'Build Autonomous Robot',     'Build an autonomous robot.',                 'rocket-outline',        '#dc2626', 40, 1),
(12, 'Create Original Strategy',   'Create an original strategy.',               'bulb-outline',          '#dc2626', 50, 1),
(12, 'Advanced Coding',            'Demonstrate advanced coding.',               'code-slash-outline',    '#dc2626', 60, 1),
(12, 'Explain Sensor Roles',       'Explain how each sensor contributes.',       'chatbubble-outline',    '#dc2626', 70, 1),
(12, 'Optimize Movements',         'Optimize robot movements.',                  'speedometer-outline',   '#dc2626', 80, 1),
(12, 'Demonstrate Leadership',     'Demonstrate leadership.',                    'ribbon-outline',        '#dc2626', 90, 1),
(12, 'Demonstrate Creativity',     'Demonstrate creativity.',                    'sparkles-outline',      '#dc2626', 100, 1),
(12, 'Complete Final Challenge',   'Complete the final challenge.',              'flag-outline',          '#dc2626', 110, 1),
(12, 'Legendary Engineer',         'Earn the Legendary Engineer title.',         'trophy-outline',        '#dc2626', 120, 1);

-- ----- Level 13: Beginner- Level 2 -----
INSERT INTO sjincdb.lesson_type_skills (level_id, name, description, icon, badge_color, sort_order, is_active) VALUES
(13, 'Navigation Basics',          'Understand robot navigation basics.',        'navigate-outline',      '#16a34a', 10, 1),
(13, 'Random vs Planned',          'Explain random vs. planned movements.',      'shuffle-outline',       '#16a34a', 20, 1),
(13, 'Move to a Target',           'Move a robot to a target location.',         'locate-outline',        '#16a34a', 30, 1),
(13, 'Program Forward Movement',   'Program forward movement.',                  'arrow-up-outline',      '#16a34a', 40, 1),
(13, 'Left and Right Turns',       'Program left and right turns.',              'git-compare-outline',   '#16a34a', 50, 1),
(13, 'Repeatable Patterns',        'Use repeatable movement patterns.',          'repeat-outline',        '#16a34a', 60, 1),
(13, 'Timing and Control',         'Understand movement timing and control.',    'timer-outline',         '#16a34a', 70, 1),
(13, 'Navigate with Motors',       'Navigate with motor commands.',              'cog-outline',           '#16a34a', 80, 1),
(13, 'Create a Navigation Path',   'Create a navigation path.',                  'map-outline',           '#16a34a', 90, 1),
(13, 'Plans into Code',            'Convert movement plans into code.',          'code-slash-outline',    '#16a34a', 100, 1),
(13, 'Navigation Challenge',       'Complete a navigation challenge.',           'trophy-outline',        '#16a34a', 110, 1),
(13, 'Demonstrate Teamwork',       'Demonstrate teamwork.',                      'people-outline',        '#16a34a', 120, 1);

-- ----- Level 14: Junior- Level 2 -----
INSERT INTO sjincdb.lesson_type_skills (level_id, name, description, icon, badge_color, sort_order, is_active) VALUES
(14, 'Understand Dead Reckoning',  'Understand dead reckoning.',                 'compass-outline',       '#0284c7', 10, 1),
(14, 'Maze by Timing',             'Navigate a maze by timing only.',            'timer-outline',         '#0284c7', 20, 1),
(14, 'Reverse a Path',             'Reverse a navigation path.',                 'arrow-undo-outline',    '#0284c7', 30, 1),
(14, 'Modify Instead of Rewrite',  'Modify code instead of rewriting it.',       'create-outline',        '#0284c7', 40, 1),
(14, 'Opposite Turn Logic',        'Understand opposite turn logic.',            'git-compare-outline',   '#0284c7', 50, 1),
(14, 'Create Functions',           'Create original functions.',                 'cube-outline',          '#0284c7', 60, 1),
(14, 'Improve Efficiency',         'Improve navigation efficiency.',             'speedometer-outline',   '#0284c7', 70, 1),
(14, 'Analyze Mistakes',           'Analyze navigation mistakes.',               'search-outline',        '#0284c7', 80, 1),
(14, 'Optimize Accuracy',          'Optimize movement accuracy.',                'locate-outline',        '#0284c7', 90, 1),
(14, 'Race Through a Maze',        'Race through a maze.',                       'flag-outline',          '#0284c7', 100, 1),
(14, 'Code Recycling',             'Demonstrate code recycling.',                'sync-outline',          '#0284c7', 110, 1),
(14, 'Reverse Navigation',         'Complete the Reverse Navigation challenge.', 'trophy-outline',        '#0284c7', 120, 1);

-- ----- Level 15: Intermediate- Level 2 -----
INSERT INTO sjincdb.lesson_type_skills (level_id, name, description, icon, badge_color, sort_order, is_active) VALUES
(15, 'Reactive Robotics',          'Understand reactive robotics.',              'flash-outline',         '#7c3aed', 10, 1),
(15, 'React to Color',             'Program a reaction to color.',               'color-palette-outline', '#7c3aed', 20, 1),
(15, 'Use the Color Sensor',       'Use the Color Sensor.',                      'eye-outline',           '#7c3aed', 30, 1),
(15, 'Color-Based Movement',       'Create color-based movement.',               'navigate-outline',      '#7c3aed', 40, 1),
(15, 'Color-Guided Pathway',       'Build a color-guided pathway.',              'trail-sign-outline',    '#7c3aed', 50, 1),
(15, 'Program Conditions',         'Program conditions.',                        'git-branch-outline',    '#7c3aed', 60, 1),
(15, 'Use Ultrasonic Sensor',      'Use the Ultrasonic Sensor.',                 'radio-outline',         '#7c3aed', 70, 1),
(15, 'Detect Obstacles',           'Detect nearby obstacles.',                   'warning-outline',       '#7c3aed', 80, 1),
(15, 'Use the Touch Sensor',       'Use the Touch Sensor.',                      'finger-print-outline',  '#7c3aed', 90, 1),
(15, 'Combine Sensor Conditions',  'Combine multiple sensor conditions.',        'layers-outline',        '#7c3aed', 100, 1),
(15, 'Sensor Priority',            'Understand sensor priority.',                'swap-vertical-outline', '#7c3aed', 110, 1),
(15, 'Color Zone Challenge',       'Complete the Color Zone challenge.',         'trophy-outline',        '#7c3aed', 120, 1);

-- ----- Level 16: Advanced- Level 2 -----
INSERT INTO sjincdb.lesson_type_skills (level_id, name, description, icon, badge_color, sort_order, is_active) VALUES
(16, 'Understand Gyro Role',       'Understand the gyro role.',                  'compass-outline',       '#ea580c', 10, 1),
(16, 'Program 90-Degree Turns',    'Program 90-degree turns.',                   'git-compare-outline',   '#ea580c', 20, 1),
(16, 'Create Sensor Movement',     'Create sensor-driven movement.',             'navigate-outline',      '#ea580c', 30, 1),
(16, 'Timed vs Gyro Turns',        'Compare timed turns vs. gyro turns.',        'swap-horizontal-outline', '#ea580c', 40, 1),
(16, 'Improve Maze Navigation',    'Improve maze navigation.',                   'map-outline',           '#ea580c', 50, 1),
(16, 'Layered Sensor Logic',       'Build layered sensor logic.',                'layers-outline',        '#ea580c', 60, 1),
(16, 'Obstacle Avoidance',         'Program obstacle avoidance strategies.',     'warning-outline',       '#ea580c', 70, 1),
(16, 'Wall-Following',             'Program wall-following.',                    'git-merge-outline',     '#ea580c', 80, 1),
(16, 'Color-Guided Routing',       'Program color-guided routing.',              'trail-sign-outline',    '#ea580c', 90, 1),
(16, 'Hybrid Navigation System',   'Build a hybrid navigation system.',          'git-network-outline',   '#ea580c', 100, 1),
(16, 'Troubleshoot Navigation',    'Troubleshoot navigation problems.',          'bug-outline',           '#ea580c', 110, 1),
(16, 'Smart Maze Challenge',       'Complete the Smart Maze challenge.',         'trophy-outline',        '#ea580c', 120, 1);

-- ----- Level 17: Elite- Level 2 -----
INSERT INTO sjincdb.lesson_type_skills (level_id, name, description, icon, badge_color, sort_order, is_active) VALUES
(17, 'Combine All Sensors',        'Combine all EV3 sensors.',                   'layers-outline',        '#dc2626', 10, 1),
(17, 'Auto-Maze Robot',            'Build an auto-maze robot.',                  'rocket-outline',        '#dc2626', 20, 1),
(17, 'Advanced Navigation',        'Create advanced navigation strategies.',     'map-outline',           '#dc2626', 30, 1),
(17, 'Design a Challenge',         'Design a custom robotics challenge.',        'create-outline',        '#dc2626', 40, 1),
(17, 'Optimize Efficiency',        'Optimize robot efficiency.',                 'speedometer-outline',   '#dc2626', 50, 1),
(17, 'Build Adaptive Robot',       'Build an adaptive robot.',                   'sparkles-outline',      '#dc2626', 60, 1),
(17, 'Multi-Condition Logic',      'Create multi-condition logic.',              'git-branch-outline',    '#dc2626', 70, 1),
(17, 'Demonstrate Leadership',     'Demonstrate leadership.',                    'ribbon-outline',        '#dc2626', 80, 1),
(17, 'Demonstrate Troubleshooting','Demonstrate troubleshooting.',               'bug-outline',           '#dc2626', 90, 1),
(17, 'Present Your Robot',         'Present your robot.',                        'easel-outline',         '#dc2626', 100, 1),
(17, 'Complete Final Maze',        'Complete the final maze.',                   'flag-outline',          '#dc2626', 110, 1),
(17, 'Master Engineer',            'Earn the Master Engineer title.',            'trophy-outline',        '#dc2626', 120, 1);

-- Re-enable safe update mode.
SET SQL_SAFE_UPDATES = 1;
