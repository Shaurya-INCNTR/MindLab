# Staff Capabilities Inventory

What a staff member (admin or non-admin) can do in MindLab, derived from a full scan of every `@app.route` in `authentication.py` (291 routes). Read-only `GET` list/search endpoints are omitted unless they represent a distinct capability (e.g. viewing an audit log). Endpoints are grouped by functional domain, not by file order.

**Auth key:** ✅ = an explicit auth check was found in the route (decorator or inline). ⚠️ = no auth check was found in the route body — anyone who can reach the URL can perform the action; the frontend may hide the button, but the API itself doesn't gate it.

---

## 1. Accounts, Identity & Access

| Capability | Endpoint | Auth |
|---|---|---|
| Create a student/parent account on someone's behalf | `POST /students/admin-create` | ⚠️ none found |
| Edit a student/parent profile | `PUT /students/<id>` | ⚠️ none found |
| Deactivate or reactivate a student account | `PUT /students/<id>/deactivate` | ⚠️ none found |
| Soft-delete a student account | `DELETE /students/<id>` | ⚠️ none found |
| View accounts pending self-requested deletion | `GET /admin/pending-deletions` | ⚠️ none found |
| Approve a pending account deletion | `POST /admin/approve-deletion` | ✅ admin_user check |
| Cancel a pending account deletion | `POST /admin/cancel-deletion` | ✅ admin_user check |
| Promote a staff member to admin / demote from admin | `PUT /admin/manage-admin-role` | ✅ checks requester is admin |
| Update a staff member's module permissions | `PUT /admin/users/<id>/permissions` | ✅ `@require_admin` |
| Update an individual permission flag | `PUT /admin/update-user-permissions` | ✅ checks requester admin status |
| Bulk-update permissions across multiple staff | `PUT /admin/users/bulk-permissions` | ⚠️ none found |
| Add a dependent/child to a parent account | `POST /dependents` | ⚠️ none found |
| Edit a dependent's info (name, DOB, relationship) | `PUT /dependents/update/<id>` | ⚠️ none found |
| Delete a dependent (if no active lessons) | `DELETE /dependents/delete/<id>` | ⚠️ none found |
| Admin-specific login | `POST /admin/login` | ⚠️ none found |
| View the staff activity audit log | `GET /admin/staff-activity-log` | ✅ admin_user check |
| View the system-settings change audit log | `GET /system-settings/audit-log` | ✅ admin_user check |

## 2. Instructors

| Capability | Endpoint | Auth |
|---|---|---|
| Create a new instructor | `POST /admin/instructors` | ⚠️ none found |
| Create an instructor with specialties + availability in one step | `POST /admin/instructors/create-complete` | ⚠️ none found |
| Edit an instructor (profile, specialties, availability) | `PUT /admin/instructors/<id>` | ⚠️ none found |
| Deactivate an instructor (soft delete) | `DELETE /admin/instructors/<id>` | ⚠️ none found |
| Assign a subject specialty to an instructor | `POST /admin/instructor-specialties` | ⚠️ none found |
| Remove a specialty from an instructor | `DELETE /admin/instructor-specialties/<iid>/<tid>` | ⚠️ none found |
| Add instructor availability slots | `POST /admin/instructor-availability` | ⚠️ none found |
| Edit an availability slot | `PUT /admin/instructor-availability/<id>` | ⚠️ none found |
| Delete an availability slot | `DELETE /admin/instructor-availability/<id>` | ⚠️ none found |

## 3. Private Lessons — Catalog (subjects, lesson types, packages)

| Capability | Endpoint | Auth |
|---|---|---|
| Create/edit/delete a lesson category (Chess, Math, Robotics...) | `POST` / `PUT` / `DELETE /categories[/<id>]` | ⚠️ none found |
| Create/edit/delete a private lesson type (legacy catalog) | `POST` / `PUT` / `DELETE /private-lessons[/<id>]` | ⚠️ none found |
| Create/edit/deactivate a lesson type (current admin catalog) | `POST` / `PUT` / `DELETE /admin/lesson-types[/<id>]` | ⚠️ none found |
| Create/edit/delete a package tier (Bronze/Silver/Gold) | `POST` / `PUT` / `DELETE /admin/package-categories[/<id>]` | ⚠️ none found |
| Create/edit/delete a lesson package (5/10/20-lesson bundle) | `POST` / `PUT` / `DELETE /admin/lesson-packages[/<id>]` | ⚠️ none found |
| Create a curriculum level for a lesson type | `POST /admin/lesson-types/<id>/levels` | ⚠️ none found |
| Edit/delete a curriculum level | `PUT` / `DELETE /admin/levels/<id>` | ⚠️ none found |
| Create/edit/delete a skill within a level | `POST /admin/levels/<id>/skills`, `PUT`/`DELETE /admin/skills/<id>` | ⚠️ none found |
| Create a program instance with auto-generated weekly sessions | `POST /programs/<id>/instances` | ⚠️ none found |
| Create a standalone à-la-carte session | `POST /sessions/standalone` | ⚠️ none found |

> **Note:** there are two parallel lesson-type/category systems (`/private-lessons` + `/categories` vs. `/admin/lesson-types`) and the legacy one still has live CRUD routes. Worth confirming with the team which is actually in use before instrumenting both for the activity log.

## 4. Private Lessons — Bookings & Scheduling

| Capability | Endpoint | Auth |
|---|---|---|
| Book a private lesson for a student | `POST /private-lesson-enrollments` | ⚠️ none found |
| Change a booking's status (pending/confirmed/completed/cancelled) | `PUT /private-lesson-enrollments/<id>` | ⚠️ none found |
| Reserve / release an instructor time slot during checkout | `POST /availability/reserve`, `/reserve-multiple`, `/release`, `/release-all-student-reservations` | ⚠️ none found |
| Build a booking via cart, then complete it | `POST /booking-cart`, `PUT /booking-cart/<id>`, `POST /booking-cart/<id>/complete` | ⚠️ none found |
| Create a recurring weekly booking series | `POST /admin/create-weekly-booking` | ⚠️ none found |
| Create bookings across multiple specific date/time slots | `POST /admin/create-multi-slot-booking` | ⚠️ none found |
| Reschedule an entire weekly series to a new instructor/time | `POST /admin/cascade-reschedule` | ⚠️ none found |
| Reschedule a single booking | `POST /admin/reschedule-booking` | ⚠️ none found |
| Assign an instructor to a pending booking | `POST /assign-instructor` | ⚠️ none found |
| Bulk-assign instructors to multiple pending bookings | `POST /assign-instructor-bulk` | ⚠️ none found |
| Purchase a lesson package and create its bookings | `POST /package-purchases` | ⚠️ none found |
| Add/edit a shared subject note or a per-lesson note | `PUT /bookings/subject-note`, `PUT /bookings/<id>/lesson-note` | ⚠️ none found |
| Award / revoke a skill badge for a student | `POST /instructor/student-skill-awards`, `DELETE /instructor/student-skill-awards/<id>` | ⚠️ none found |

## 5. Private Lessons — Payments & Refunds

| Capability | Endpoint | Auth |
|---|---|---|
| Mark a booking's payment status (paid/refunded/failed) | `PUT /admin/booking/<id>/payment`, `PUT /private-lesson-bookings/<id>/payment` | ⚠️ none found |
| Refund a paid booking (PayPal or manual) | `POST /admin/booking/<id>/refund` | ⚠️ none found |
| Update a package purchase's payment status | `PUT /package-purchases/<id>/update-payment` | ⚠️ none found |
| Generate a PayPal payment link for a booking | `POST /admin/paypal/generate-payment-link` | ⚠️ none found |
| Create an ad-hoc payment invoice and email it | `POST /admin/payment-invoices` | ✅ `@require_admin` |
| Resend an invoice's payment/receipt email | `POST /admin/payment-invoices/<id>/resend-email` | ✅ `@require_admin` |
| Reconcile/poll a PayPal invoice payment | `GET /admin/payment-invoices/<id>/check-payment` | ✅ `@require_admin` |
| Create a discount code | `POST /admin/discount-codes` | ⚠️ none found |
| Process a manual/fallback payment | `POST /process-payment` | ⚠️ none found |

## 6. Group Lessons — Seasons & Classes

| Capability | Endpoint | Auth |
|---|---|---|
| Create/edit/delete a season (Fall 2026, Summer Camp...) | `POST` / `PUT` / `DELETE /admin/group-lessons/seasons[/<id>]` | ✅ `@require_auth` |
| Create a class (auto-generates its session calendar) | `POST /admin/group-lessons/classes` | ✅ `@require_auth` |
| Edit a class | `PUT /admin/group-lessons/classes/<id>` | ✅ `@require_auth` |
| Reschedule every session in a class to new dates | `PUT /admin/group-lessons/classes/<id>/reschedule` | ✅ `@require_auth` |
| Delete a class and all its sessions | `DELETE /admin/group-lessons/classes/<id>` | ✅ `@require_auth` |
| Archive a completed/cancelled class | `POST /admin/group-lessons/classes/<id>/archive` | ✅ `@require_auth` |
| Assign an instructor to a class | `PUT /admin/group-lessons/classes/<id>/assign-instructor` | ✅ `@require_auth` |
| Create a makeup session for a class | `POST /admin/group-lessons/classes/<id>/makeup-session` | ✅ `@require_auth` |
| Assign/clear a substitute instructor for one session | `PUT /admin/group-lessons/sessions/<id>/instructor` | ✅ `@require_auth` |
| Cancel a single session (with optional reschedule link) | `PUT /admin/group-lessons/sessions/<id>/cancel` | ✅ `@require_auth` |
| Add/edit per-session agenda notes | `PUT /admin/group-lessons/sessions/<id>/notes` | ✅ `@require_auth` |

## 7. Group Lessons — Enrollment, Payments & Skills

| Capability | Endpoint | Auth |
|---|---|---|
| Enroll students/dependents in a class | `POST /group-lessons/classes/<id>/enroll` | ⚠️ none found |
| Change an enrollment's status | `PUT /admin/group-lessons/enrollments/<id>` | ✅ `@require_auth` |
| Edit enrollment notes | `PUT /admin/group-lessons/enrollments/<id>/notes` | ✅ `@require_auth` |
| Update a group package purchase's payment status | `PUT /admin/group-lessons/purchases/<id>/payment` | ✅ `@require_auth` |
| Generate a PayPal link for a pending group purchase | `POST /admin/group-lessons/purchases/<id>/generate-paypal-link` | ✅ `@require_auth` |
| Refund a group lesson purchase | `POST /admin/group-lessons/purchases/<id>/refund` | ✅ `@require_auth` |
| Confirm a PayPal payment on a group purchase | `POST /group-lessons/purchases/confirm-paypal-payment` | ⚠️ none found |
| Award a skill badge to a group-class enrollee | `POST /admin/group-lessons/enrollments/<id>/award-skill` | ✅ `@require_auth` |

> Group Lessons routes are consistently gated with `@require_auth` (matches the project's phased Group Lessons build-out); Private Lessons equivalents largely are not — see §9.

## 8. Tournaments & Players

| Capability | Endpoint | Auth |
|---|---|---|
| Create a tournament | `POST /tournaments` | ✅ feature flag gate |
| Edit a tournament | `PUT /tournaments/<id>` | ✅ feature flag gate |
| Delete a tournament | `DELETE /tournaments/<id>` | ✅ feature flag gate |
| Create a player record | `POST /players` | ✅ feature flag gate |
| Update a player's USCF rating | `PUT /players/<id>/update-rating` | ⚠️ none found |
| Register a player into a tournament | `POST /tournaments/<id>/register-player` | ⚠️ none found |
| Remove duplicate tournament registrations | `POST /tournaments/<id>/clean-duplicates` | ⚠️ none found |
| Mark a tournament registration paid / change payment method | `PUT /tournaments/<id>/update-payment-status` | ⚠️ none found |
| Send a payment reminder email for a registration | `POST /tournaments/<id>/send-payment-reminder` | ⚠️ none found |
| Sync tournaments/players from JotForm | `POST /tournaments/sync`, `/sync-jotform-players` | ✅ on the players sync; ⚠️ on tournament sync |
| Create a JotForm registration form for a tournament | `POST /create-jotform` | ⚠️ none found |

## 9. System Settings, Feature Flags & Maintenance

| Capability | Endpoint | Auth |
|---|---|---|
| Update feature flags / maintenance mode / global settings | `PUT /system-settings` | ✅ admin_user check |
| Toggle maintenance mode with a custom message | `POST /admin/maintenance` | ⚠️ none found |
| Configure forced app-update requirements | `POST /admin/force-update` | ⚠️ none found |
| Create/edit/delete a feature flag | `POST`/`PUT`/`DELETE /feature-flags[/<key>]` | ⚠️ none found |
| Create/edit an admin text setting | `PUT /app-settings/<key>` | ✅ `@require_admin` |
| Create/edit a closure day (holiday/custom closure) | `POST`/`PUT`/`DELETE /admin/closure-days[/<id>]` | ⚠️ none found |

## 10. Raw Database Admin Tool

| Capability | Endpoint | Auth |
|---|---|---|
| List every DB table with row counts | `GET /admin/tables` | ✅ Bearer token check |
| Create a record in **any** table | `POST /admin/table/<table_name>/record` | ✅ Bearer token check |
| Update a record in **any** table | `PUT /admin/table/<table_name>/record` | ✅ Bearer token check |
| Delete a record from **any** table | `DELETE /admin/table/<table_name>/record` | ✅ Bearer token check |
| Export any table to CSV | `GET /admin/table/<table_name>/export` | ✅ Bearer token check |

> This is a generic table editor that bypasses all business-logic validation (booking rules, payment reconciliation, isolation between Private/Group Lessons, etc.) — anyone with a valid bearer token, staff or not, can write to any table directly. Worth scoping down or removing from production if it's a leftover dev tool.

## 11. Gift Cards (staff and self-serve)

| Capability | Endpoint | Auth |
|---|---|---|
| Request/verify a gift-card purchase OTP | `POST /gift-cards/request-otp`, `/verify-otp` | ✅ `@require_auth` |
| Complete a gift card purchase | `POST /gift-cards/confirm-purchase` | ✅ `@require_auth` |
| Validate a gift card code's balance | `POST /gift-cards/validate-code` | ⚠️ none found |

---

## Notable Findings

1. **Most Private Lesson admin routes have no server-side auth check at all** (⚠️ throughout §2–5): instructor CRUD, lesson-type/package CRUD, booking creation, payment status changes, and refunds. Anyone who can reach the API (not just the admin UI) can perform these — there's no `@require_auth`/`@require_admin` decorator and no inline token check in the function body. Group Lessons routes (§6–7), by contrast, are consistently gated with `@require_auth`.
2. **The raw `/admin/table/...` editor (§10)** can write to any table, including ones outside the normal route logic — it's the highest-blast-radius capability in the app and has no role check beyond "has a bearer token."
3. **Two parallel private-lesson catalogs exist** (`/private-lessons` + `/categories` vs. `/admin/lesson-types`), both with live CRUD — confirm which is current before extending either.
4. This inventory is also the natural checklist for the in-progress **Staff Activity Log** (see `STAFF_ACTIVITY_LOG_PLAN.md`, AL-1 through AL-5): AL-1 (People & Access) covers §1–2 above; AL-2 covers §3; AL-3 covers §4–5; AL-4 covers §6–7; AL-5 is the sweep for anything still missed (§8–10 are not yet in any AL phase).
</content>
