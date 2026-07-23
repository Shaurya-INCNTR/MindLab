# Staff Activity Audit Log — Implementation Plan

## Goal
Every time a staff/admin user creates, edits, or deletes something through the admin dashboard or admin API, record **who** did it (name, email, staff user ID), **from where** (IP address), **when** (timestamp), and **what** (a human-readable description plus, where practical, before/after values).

## Decisions Made
- **No password field.** Storing passwords (even hashed) in a log table is a security risk and unnecessary — the staff member's identity (name, email, user ID) is already enough to know who acted. *(Confirmed with you.)*
- **Scope:** CREATE / UPDATE / DELETE operations on `/admin/...` (and equivalent staff-only) routes. Read-only GETs and the login event itself are out of scope for now — this can be added later as an `action_type` of `'LOGIN'` if wanted, since the schema below doesn't hard-code an enum.
- **"Staff"** = any user identified via `request.current_user['users_id']` on a route that already requires `@require_auth` + admin/staff access. No new auth logic is needed — we're reading identity that's already available.

---

## New Table: `staff_activity_log`

New file: **`create_staff_activity_log_schema.sql`** (repo root, idempotent `CREATE TABLE IF NOT EXISTS`, matching the convention of `create_group_lessons_phase2_schema.sql` etc.)

```sql
CREATE TABLE IF NOT EXISTS `staff_activity_log` (
  `id` int NOT NULL AUTO_INCREMENT,
  `staff_user_id` varchar(36) DEFAULT NULL,
  `staff_firstname` varchar(255) DEFAULT NULL,
  `staff_lastname` varchar(255) DEFAULT NULL,
  `staff_email` varchar(255) DEFAULT NULL,
  `ip_address` varchar(45) DEFAULT NULL,
  `action_type` varchar(20) NOT NULL,        -- 'CREATE' | 'UPDATE' | 'DELETE'
  `resource_type` varchar(100) NOT NULL,     -- e.g. 'instructor', 'student', 'group_class', 'booking_payment'
  `resource_id` varchar(100) DEFAULT NULL,
  `description` text NOT NULL,               -- e.g. "Updated instructor John Smith (id=42): rate 25 -> 30"
  `old_values` json DEFAULT NULL,
  `new_values` json DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_staff_user_id` (`staff_user_id`),
  KEY `idx_resource` (`resource_type`, `resource_id`),
  KEY `idx_created_at` (`created_at`),
  CONSTRAINT `staff_activity_log_ibfk_1`
    FOREIGN KEY (`staff_user_id`) REFERENCES `Users` (`users_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
```

**Why the name/email columns are snapshotted (not just joined via `staff_user_id`):** if a staff account is later renamed, deactivated, or deleted, the log entry should still show who it was *at the time of the action* — same approach already used by `system_settings_audit.changed_by` and `private_lesson_enrollment_history`.

`old_values`/`new_values` are optional JSON, filled in only where a route already has a "before" row handy (e.g. an UPDATE that does a SELECT first). Not every route needs to populate these — `description` is the mandatory, always-present summary.

---

## New Helper Module: `activity_log.py`

A small standalone module at the repo root, mirroring the existing `session_auth.py` pattern, imported into `authentication.py`.

```python
def get_client_ip(req):
    """Resolve client IP, preferring X-Forwarded-For if present (reverse proxy)."""
    forwarded = req.headers.get('X-Forwarded-For')
    if forwarded:
        return forwarded.split(',')[0].strip()
    return req.remote_addr


def log_staff_activity(action_type, resource_type, resource_id, description,
                        old_values=None, new_values=None):
    """Insert a row into staff_activity_log for the currently authenticated staff user."""
    # Reads request.current_user['users_id'] + Users table for name/email
    # Reads get_client_ip(request) for ip_address
    # INSERTs into staff_activity_log
```

Each instrumented route calls `log_staff_activity(...)` once, right after a successful commit:

```python
log_staff_activity('UPDATE', 'instructor', instructor_id,
    f"Updated instructor {first} {last} (id={instructor_id})",
    old_values=before, new_values=after)
```

---

## New Retrieval Endpoint

`GET /admin/staff-activity-log` — admin-only. Filters: `staff_user_id`, `action_type`, `resource_type`, `start_date`, `end_date`, plus pagination. Mirrors the existing `/system-settings/audit-log` endpoint (authentication.py:4969-5027).

## New Admin UI

A new "Activity Log" section in `admin_dashboard.html` / `admin_dashboard.js`: a filterable, paginated table —

| Date/Time | Staff | Email | IP | Action | Resource | Description |
|---|---|---|---|---|---|---|

with an expandable row for old/new values where present.

---

## Phased Rollout

The monolith has 30+ admin CREATE/UPDATE/DELETE routes (likely more once fully enumerated). Rolling all of them out at once isn't practical, so this follows the same phased approach as the Group Lessons work (GL-01...GL-23 style).

| Phase | Scope | Status |
|-------|-------|--------|
| AL-1 | Foundation (schema, helper module, retrieval endpoint, UI page) + People & Access routes | Not started |
| AL-2 | Private Lesson catalog: lesson types, packages, package categories, instructor specialties/availability | Not started |
| AL-3 | Private Lesson bookings & payments: payment/refund routes, soft-deletion approvals | Not started |
| AL-4 | Group Lessons: seasons, classes, enrollments, sessions, payments/refunds, notes, substitution | Not started |
| AL-5 | Sweep: grep-based checklist of any remaining `/admin/...` POST/PUT/DELETE routes not yet covered | Not started |

### AL-1 — Foundation (first phase)
- `create_staff_activity_log_schema.sql`
- `activity_log.py` (`get_client_ip`, `log_staff_activity`)
- `GET /admin/staff-activity-log` endpoint
- Admin UI "Activity Log" page
- Instrument **People & Access** routes (highest sensitivity — these control who can do what):
  - Instructors: `POST /admin/instructors`, `PUT /admin/instructors/<id>`, `DELETE /admin/instructors/<id>`
  - Students/users: `POST /students/admin-create`, `PUT /students/<id>`, `PUT /students/<id>/deactivate`, `DELETE /students/<id>`
  - Permissions/admin role: `PUT /admin/users/<id>/permissions`, `PUT /admin/update-user-permissions`, `PUT /admin/manage-admin-role`

### AL-2 — Private Lesson Catalog & Packages
- `POST/PUT/DELETE /admin/lesson-types[/<id>]`
- `POST/PUT/DELETE /admin/lesson-packages[/<id>]`
- `POST/DELETE /admin/package-categories[/<id>]`
- `POST/DELETE /admin/instructor-specialties/...`, `POST/PUT/DELETE /admin/instructor-availability[/<id>]`

### AL-3 — Private Lesson Bookings & Payments
- `PUT /admin/booking/<id>/payment`, `POST /admin/booking/<id>/refund`
- `POST /admin/payment-invoices`
- `POST /admin/approve-deletion`, `POST /admin/cancel-deletion`

### AL-4 — Group Lessons
- `POST/PUT/DELETE /admin/group-lessons/seasons[/<id>]`
- `POST/PUT/DELETE /admin/group-lessons/classes[/<id>]` + instructor assignment
- `PUT /admin/group-lessons/enrollments/<id>`
- `PUT /admin/group-lessons/purchases/<id>/payment`, `POST /admin/group-lessons/purchases/<id>/refund`
- Session cancel/makeup, per-session notes, instructor substitution routes

### AL-5 — Sweep
- Grep `authentication.py` for every remaining `methods=['POST'|'PUT'|'DELETE']` route under `/admin/...` not yet covered (discount codes, closure days, etc.), build a checklist, instrument each.

---

## What I'll Do Next
1. You review this plan and flag anything you want changed (table columns, phase grouping, naming, etc.).
2. Once approved, I implement **AL-1** end to end: schema file, helper module, retrieval endpoint, admin UI page, and the People & Access routes — then verify nothing in the existing flows regressed.
3. AL-2 through AL-5 ship as separate follow-up batches, each independently testable, same as the Group Lessons phases.
