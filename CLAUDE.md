# SJIC Lab / MindLab â€” Project Context

## What This App Is
MindLab is the management application for **South Jersey Innovation Center (SJIC)**, a learning center in Cherry Hill, NJ that offers chess, math, robotics, coding (Scratch/Python/AI), and other enrichment programs for kids. The app handles:
- **Private Lessons** â€” 1-on-1 instructor-student bookings with tiered instructors (Bronze/Silver/Gold), flexible packages (5/10/20 lessons), scheduling, rescheduling, refunds, and payment processing
- **Group Lessons** â€” multi-student classes organized by season/subject/level (Phase 1 complete, Phase 2 in progress)
- **Admin Dashboard** â€” web-based management for instructors, students, enrollment, payments, scheduling
- **Parent/Student App** â€” React Native (Expo) mobile app for browsing, enrolling, and managing lessons

## Tech Stack
- **Backend:** Python/Flask (`application.py` is the main server â€” ~20,000+ lines, single-file monolith)
- **Database:** MySQL on AWS RDS
- **Frontend (mobile):** React Native with Expo, React Navigation
- **Frontend (admin):** HTML/CSS/JS served by Flask (`admin_dashboard.html`, `admin_dashboard.js`)
- **Email:** Amazon SES (`email_service.notify_lesson_email`)
- **Payments:** PayPal API + cash/manual recording + admin-generated PayPal links
- **Hosting:** AWS EC2 (dev server: YOUR_DEV_SERVER_IP:80)
- **Config:** `config/apiConfig.web.js` for API endpoints

## Project Structure
```
MindLab/
â”œâ”€â”€ config/             # API config (apiConfig.web.js)
â”œâ”€â”€ data/               # Static data files
â”œâ”€â”€ functions/          # Shared utility functions
â”œâ”€â”€ hooks/              # React hooks
â”œâ”€â”€ screens/            # React Native screens (one file per screen)
â”œâ”€â”€ services/           # API service modules
â”œâ”€â”€ utils/              # Utility helpers
â”œâ”€â”€ web/                # Web-specific assets
â”œâ”€â”€ application.py      # Main Flask backend (monolith â€” all routes)
â”œâ”€â”€ admin_dashboard.*   # Admin web UI (HTML/CSS/JS)
â”œâ”€â”€ App.js              # React Navigation route definitions
â”œâ”€â”€ app.json            # Expo config
â””â”€â”€ *.sql               # Schema creation and migration files
```

## Architecture Rules â€” CRITICAL
1. **Private Lessons and Group Lessons are isolated code paths.** Group Lesson code NEVER writes to private-lesson tables. Shared tables (lesson_types, instructors, Users, student_dependents) are read-only references from group lesson code.
2. **New Flask routes** live under `/group-lessons/...` and `/admin/group-lessons/...` â€” physically separated from `/private-lessons/...` routes in application.py using clear comment delimiters (`# ===== GROUP LESSONS: ... =====`).
3. **New React Navigation routes** are prefixed `Group...` (e.g., `GroupSeasonManagement`, `GroupClassCatalog`, `GroupClassRoster`) â€” zero collision with existing Private Lesson screen names.
4. **New SQL** lives in new files (e.g., `create_group_lessons_schema.sql`, `create_group_lessons_phase2_schema.sql`), never editing existing schema files.
5. **Email notifications** are extended additively with new event-type branches â€” existing private-lesson email branches are never modified.
6. **No regressions to Private Lessons.** The private lesson booking flow is revenue-critical. Every stage must include a regression check.

## Shared Tables (read-only from Group Lessons)
- `lesson_types` â€” subject catalog (Chess, Python, Robotics, AI...)
- `instructors`, `instructor_specialties` â€” instructor roster & qualifications
- `lesson_type_levels`, `lesson_type_skills`, `student_skill_awards` â€” curriculum/badge data
- `student_dependents`, `Users` â€” learner/parent identity

## Group Lesson Tables (Phase 1 â€” all created)
- `group_seasons` â€” season containers (Fall 2026, Summer Camp Week 3, etc.)
- `group_classes` â€” specific class offerings (subject + level + schedule + capacity + price)
- `group_class_enrollments` â€” multi-student roster per class
- `group_lesson_package_purchases` â€” 10-lesson package purchase records
- `group_class_sessions` â€” individual session occurrences (calendar backbone)

## Group Lesson Tables (Phase 2 â€” schema created)
- `group_session_notes` â€” per-session instructor notes
- `group_class_sessions` extended with `reschedule_to_session_id` and `cancellation_reason`

## Current Work
**Phase 2 is complete.** See `docs/GROUP_LESSONS_PLAN.md` for the full history. Phases 1 and 2 are shipped. Phase 3 (family/dependent linking + SMS notifications) remains deferred.

Current focus: bug fixes, UI polish, and testing of the Phase 2 features (badges/skills, instructor substitution, per-session notes, session cancel/makeup).

## Conventions
- SQL files use `CREATE TABLE IF NOT EXISTS` (idempotent)
- Route blocks in application.py are delimited with comment headers
- Screens are one-per-file in `screens/` directory
- Stack.Screen entries added to App.js are additive only
- Closure-day skipping uses the existing `_is_closure_day()` helper
- Payment flow supports: Pay Later, PayPal, cash, admin-generated PayPal link
