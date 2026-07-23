# Group Lessons — Implementation Plan

## Status Overview

| Phase | Scope | Status |
|-------|-------|--------|
| Phase 1 (GL-01–GL-10) | Core CRUD, enrollment, packages, seasons, levels, catalog, instructor assignment, capacity, calendar .ics fix, email notifications, payment flow | ✅ Complete |
| Phase 2 (GL-11–GL-23) | Skill progression/badges, instructor substitution, per-session notes, session cancel/makeup, roster-aware refund | ✅ Complete |
| Phase 3 (GL-24–GL-30) | Family/dependent linking, SMS notifications | ⏳ Deferred |

---

## Phase 1 — MVP (COMPLETE)

All deliverables shipped and verified:
- Season & class CRUD (admin APIs + UI)
- Multi-student enrollment with capacity enforcement (min 3, max 12)
- 10-lesson package (single package type)
- Class levels via lesson_type_levels FK
- Subject catalog browsing (public + admin)
- Instructor assignment to classes
- Calendar invite (.ics) with correct time + 10-occurrence recurrence (fixed the "right day, wrong time" bug)
- Email notifications: group_enrollment_confirmed, group_class_changed, group_lesson_refunded, group_placeholder_assigned
- Parent/student browse → enroll flow (BrowseGroupLessons → GroupClassDetail → GroupEnrollment)
- Admin roster management (GroupClassRosterScreen)
- **Payment flow** (pulled forward from Phase 3): Pay Later, PayPal, cash, admin-generated PayPal link, refunds, merged Payment Management UI

### Phase 1 Tables (all created)
- `group_seasons`
- `group_classes`
- `group_class_enrollments`
- `group_lesson_package_purchases`
- `group_class_sessions`

---

## Phase 2 — Badges, Substitution & Notes (ACTIVE)

### What Phase 2 Covers
Building on Phase 1's read-only wiring of the skill/badge tables, Phase 2 adds:
- **Skill progression / badges (GL-11, GL-12):** Award skills to group-lesson students using the existing `lesson_type_skills` / `student_skill_awards` model (a skill is a property of the learner, not the lesson format — a badge earned in private lessons carries into group classes)
- **Instructor substitution (GL-16, GL-17):** Per-session instructor override using the nullable `group_class_sessions.instructor_id` column already in place from Phase 1
- **Per-session notes (GL-20):** Instructor notes per session so substitutes can pick up mid-class (the Felipe scenario from the PRD)
- **Session cancel/makeup (GL-22, GL-23):** Cancel individual sessions, link to makeup sessions, roster-aware refund/deletion when an admin cancels a class with active enrollees
- **USCF rating capture (GL-13, GL-14, GL-15):** Deferred to Phase 2b or Phase 3 depending on bandwidth

### Phase 2 Schema (Stage 1 — DONE)
- `group_session_notes` table created
- `group_class_sessions` extended with `reschedule_to_session_id` and `cancellation_reason`

### Phase 2 Stages

#### Stage 1 — Database Schema ✅ DONE
- Created `create_group_lessons_phase2_schema.sql`
- Added `group_session_notes` table (session_id FK, instructor_id, note_text, created_at, updated_at)
- ALTERed `group_class_sessions` with `reschedule_to_session_id` (self-FK for makeup linking) and `cancellation_reason`

#### Stage 2 — Backend: Per-Session Notes API ✅ DONE
Routes added (under `# ===== GROUP LESSONS: Phase 2 — Notes =====`):
- `GET /admin/group-lessons/sessions/<session_id>/notes` — retrieve note (returns empty defaults if none yet)
- `PUT /admin/group-lessons/sessions/<session_id>/notes` — upsert note (INSERT ... ON DUPLICATE KEY UPDATE pattern, mirroring private-lesson upsert_lesson_note at authentication.py:14619 but isolated to group tables)

Deliverable: shipped, file parses clean

#### Stage 3 — Backend: Per-Session Instructor Substitution ✅ DONE
Route added (authentication.py:20951):
- `PUT /admin/group-lessons/sessions/<session_id>/instructor` — assign/clear substitute instructor for a specific session (writes to nullable `instructor_id` override on `group_class_sessions`, never touches `group_classes.instructor_id`)
- Validates: session exists, instructor active, instructor listed in `instructor_specialties` for class subject
- `null` clears the override, reverting to class lead instructor

Email event added (email_service.py:890):
- `group_session_instructor_changed` — notifies enrolled roster when substitute assigned
- New `_fetch_group_session_for_notice` helper resolves effective instructor via COALESCE
- New `_group_session_card` renders session-specific details
- `notify_group_lesson_email` gained optional `session_id` param (additive, existing calls unaffected)

Deliverable: shipped, both files pass py_compile

#### Stage 4 — Backend: Skill Awards for Group Lessons ✅ DONE
#### Stage 5 — Backend: Session Cancel/Makeup + Roster-Aware Delete (GL-22/GL-23) ✅ DONE
#### Stage 6 — Admin UI: GroupClassSessionsScreen.js ✅ DONE
#### Stage 7 — Admin UI: Award Skill in GroupClassRosterScreen.js ✅ DONE
#### Stage 8 — Admin UI: Cancel/Makeup Session + Cascading Delete Confirmation ✅ DONE
#### Stage 9 — Integration & Regression Pass ✅ DONE

---

## Phase 3 — Family Linking & SMS (DEFERRED)

Scope reduced since payments were completed in Phase 1. Remaining items:

### Family / Dependent Linking (GL-24, GL-25)
- Link parent account to multiple child profiles with unified activity view
- Show each child's current and historical enrollment (all lessons, classes, badges) under one parent account
- Cross-enrollment view: siblings enrolling together, shared billing visibility

### SMS Notifications (GL-28)
- Mass text messaging: one button → 500+ phone numbers
- Use cases: Math Festival, new session announcements, chess tournament invitations
- **Must NOT be a developer-only service** (Twilio lesson learned — when the developer left, the system broke)
- Research non-developer SMS platforms with simple admin UI, delivery reporting, contact list management
- Support both Android and iPhone

### Remaining Items
- GL-29: Replace Constant Contact for email blasts (nice-to-have)
- GL-30: Workshop entity for < 10 session offerings (nice-to-have)
- GL-13/14/15: USCF rating capture, Hall of Fame, filter-by-rating (if not covered in Phase 2)

---

## PRD Reference
The full Product Requirements Document with all 30 requirements (GL-01 through GL-30) is in `docs/SJIC_Lab_Group_Lessons_PRD.docx`. Priority classifications:
- **Must-Have:** GL-01–GL-12, GL-16–17, GL-19–20, GL-22–23
- **Should-Have:** GL-13–15, GL-18, GL-21, GL-24–25, GL-28
- **Nice-to-Have:** GL-26–27 (done), GL-29–30
