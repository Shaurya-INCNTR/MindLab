"""
admin_help_faq.py
------------------
Knowledge base + keyword matcher for the admin "Help Assistant" chatbot shown
on the Welcome screen. Pure rule-based lookup over a curated list of
how-do-I-... questions covering Private Lessons, Group Lessons, Payments,
Instructors, Students, Curriculum, Tournaments, and Admin Tools.

No external API calls, no LLM, no database access — this module is just
static reference content plus a small scoring function, so it can be unit
tested and updated independently of any other feature area.
"""

import re


FAQ_ENTRIES = [
    # ---------------------------------------------------------------
    # Private Lessons
    # ---------------------------------------------------------------
    {
        'id': 'priv-book-lesson',
        'category': 'private_lessons',
        'question': 'How do I book a private lesson for a student?',
        'keywords': [
            'book a private lesson', 'book private lesson', 'schedule a lesson',
            'new booking', 'book lesson', 'create a booking', 'book', 'booking',
        ],
        'answer': (
            "Go to Welcome > Lessons tab > Private Lessons (Staff Admin Dashboard) "
            "and choose \"Book Lessons\". From there:\n"
            "1. Search for or add the student/family.\n"
            "2. Pick the lesson type/subject.\n"
            "3. Choose an instructor (filtered by who teaches that subject and is "
            "available).\n"
            "4. Pick a package size (5, 10, or 20 lessons) and tier "
            "(Bronze/Silver/Gold) — pricing is based on the instructor's tier.\n"
            "5. Pick date/time slots (closure days are automatically blocked).\n"
            "6. Choose a payment method (Pay Later, PayPal, cash, or generate a "
            "PayPal link) to finish."
        ),
    },
    {
        'id': 'priv-instructor-tiers',
        'category': 'private_lessons',
        'question': 'What are the Bronze, Silver, and Gold instructor tiers?',
        'keywords': [
            'bronze silver gold', 'instructor tier', 'instructor tiers', 'tier pricing',
            'package tier', 'gold instructor', 'silver instructor', 'bronze instructor',
        ],
        'answer': (
            "Bronze/Silver/Gold are pricing tiers for private-lesson instructors, "
            "usually reflecting experience level. Each tier has its own pricing for "
            "the 5/10/20-lesson packages, configured in Package Management. An "
            "instructor's tier is set in Instructor/Specialty Management, and the "
            "booking flow automatically prices a package based on the chosen "
            "instructor's tier."
        ),
    },
    {
        'id': 'priv-reschedule',
        'category': 'private_lessons',
        'question': 'How do I reschedule a private lesson?',
        'keywords': [
            'reschedule', 'reschedule lesson', 'change lesson time', 'move a lesson',
            'change booking date', 'reschedule booking',
        ],
        'answer': (
            "Open Booking Management (under Lessons > All Bookings), find the "
            "lesson under the Upcoming or Current tab, and use the \"Reschedule\" "
            "action. Pick a new date/time — the system checks the instructor's "
            "availability and skips closure days automatically. The student/family "
            "gets an email with the updated schedule."
        ),
    },
    {
        'id': 'priv-cancel-refund',
        'category': 'private_lessons',
        'question': 'How do I cancel and refund a private lesson?',
        'keywords': [
            'cancel lesson', 'cancel private lesson', 'refund private lesson',
            'cancel booking', 'refund a booking', 'cancel and refund',
        ],
        'answer': (
            "In Booking Management, open the booking and choose Cancel/Refund. If "
            "it was paid via PayPal, the refund is issued automatically through the "
            "PayPal API; cash/card payments are marked \"Refunded\" so you can "
            "return the money manually. If the lesson is part of a 5/10/20-lesson "
            "package, you'll see a warning explaining how the refund affects the "
            "remaining package balance before you confirm."
        ),
    },
    {
        'id': 'priv-payment-methods',
        'category': 'private_lessons',
        'question': 'What payment methods are supported for private lessons?',
        'keywords': [
            'payment methods', 'how can parents pay', 'pay later', 'cash payment',
            'paypal payment', 'ways to pay',
        ],
        'answer': (
            "Four options are supported: \"Pay Later\" (book now, pay before the "
            "lesson), PayPal (the parent pays online), Cash (recorded by an admin "
            "after the fact), and an admin-generated PayPal payment link that you "
            "can email, text, or share via WhatsApp for the parent to pay remotely."
        ),
    },
    {
        'id': 'priv-package-pricing',
        'category': 'private_lessons',
        'question': 'How do I change pricing for lesson packages?',
        'keywords': [
            'change package price', 'edit package', 'package pricing', '5 10 20 lesson',
            'lesson package price', 'update price',
        ],
        'answer': (
            "Use Package Management. \"General Packages\" apply to all instructors "
            "of a lesson type; \"Instructor-Specific Packages\" let you set custom "
            "pricing for one instructor/tier. Each package defines a class count "
            "(5/10/20), session duration, and price, and can be toggled "
            "active/inactive without deleting it."
        ),
    },
    {
        'id': 'priv-lesson-types',
        'category': 'private_lessons',
        'question': 'How do I add a new subject or lesson type?',
        'keywords': [
            'add a new subject', 'new lesson type', 'create lesson type',
            'add subject', 'add a class type',
        ],
        'answer': (
            "Go to Lesson Type Management and create a new lesson type with a name, "
            "description, category, icon, base price, age restrictions, and "
            "visibility toggle. Once it exists, you can add package tiers (Package "
            "Management) and curriculum levels/skills (Curriculum Management) for "
            "it."
        ),
    },

    # ---------------------------------------------------------------
    # Group Lessons
    # ---------------------------------------------------------------
    {
        'id': 'grp-create-season',
        'category': 'group_lessons',
        'question': 'How do I create a new group lesson season?',
        'keywords': [
            'create a season', 'new season', 'group season', 'season management',
            'add season', 'summer camp season',
        ],
        'answer': (
            "Go to Group Lessons > Season Management and create a season (e.g., "
            "\"Fall 2026\" or \"Summer Camp Week 3\"). Set the season type (school "
            "season or summer camp), start/end dates, and registration open/close "
            "dates. Seasons are just containers — you create individual classes "
            "separately and assign them to a season."
        ),
    },
    {
        'id': 'grp-create-class',
        'category': 'group_lessons',
        'question': 'How do I create a new group class?',
        'keywords': [
            'create a group class', 'new group class', 'add a class', 'class catalog',
            'create class', 'group class catalog',
        ],
        'answer': (
            "Go to Group Lessons > Class Catalog > Add Class. Choose the season, "
            "subject, instructor, level, weekly schedule (days/times), number of "
            "sessions, max capacity, and price per seat. New classes typically start "
            "as \"draft\" or \"open\" — open classes accept enrollments until "
            "capacity is reached, after which the status becomes \"full\"."
        ),
    },
    {
        'id': 'grp-enroll-student',
        'category': 'group_lessons',
        'question': 'How do I enroll a student in a group class?',
        'keywords': [
            'enroll a student', 'enroll student', 'add student to class',
            'group enrollment', 'sign up for group class', 'enroll in group lesson',
            'book group lesson', 'book a group lesson', 'book group class',
            'sign up for group lesson', 'register for group class', 'group lesson sign up',
        ],
        'answer': (
            "From the Class Catalog, open the class and use \"Enroll Students\" (or "
            "go to Admin Group Enrollment). Search for the family by name, select "
            "which account holder/dependent(s) to enroll, choose a payment method "
            "(cash, a PayPal link, or pending), and confirm. If the class is full, "
            "the student is automatically placed on the waitlist and the family is "
            "emailed to let them know."
        ),
    },
    {
        'id': 'grp-waitlist',
        'category': 'group_lessons',
        'question': 'How does the waitlist work for group classes?',
        'keywords': [
            'waitlist', 'wait list', 'waiting list', 'class is full', 'promote from waitlist',
            'move to waitlist',
        ],
        'answer': (
            "When a class has no open seats, a new enrollment (or a previously "
            "dropped student moved back via the \"Waitlist\" button) gets "
            "'waitlisted' status, and the family receives an email confirming "
            "they're on the waitlist. When a seat opens — for example, after "
            "another student drops — open the class roster and \"Promote\" the "
            "waitlisted student to Enrolled; they'll get an enrollment-confirmed "
            "email with the calendar invite for every session."
        ),
    },
    {
        'id': 'grp-drop-student',
        'category': 'group_lessons',
        'question': 'How do I drop a student from a group class?',
        'keywords': [
            'drop a student', 'remove student from class', 'unenroll', 'drop from roster',
            'remove from group class', 'drop student',
        ],
        'answer': (
            "Open the class roster (Group Lessons > Class Catalog > select the "
            "class > Roster), find the student under Enrolled or Waitlisted, and "
            "tap \"Drop\". They move to the Dropped section and receive an email "
            "letting them know they've been removed from the roster, including a "
            "note to contact you about their payment/refund status if they'd "
            "already paid."
        ),
    },
    {
        'id': 'grp-reenroll',
        'category': 'group_lessons',
        'question': 'How do I re-enroll a previously dropped student?',
        'keywords': [
            're-enroll', 'reenroll', 'add dropped student back', 'restore enrollment',
            'undo drop', 'put back on roster',
        ],
        'answer': (
            "In the class roster's Dropped section, use \"Re-enroll\" (puts them "
            "back as Enrolled, capacity permitting) or \"Waitlist\" (puts them back "
            "as Waitlisted). If their original payment had been refunded, "
            "reinstating resets their payment status to \"Pending\" so they can be "
            "charged again. Re-enrolling sends an enrollment-confirmed email; "
            "moving back to the waitlist sends a waitlist-confirmation email."
        ),
    },
    {
        'id': 'grp-refund-dropped',
        'category': 'group_lessons',
        'question': 'How do I refund a dropped student who already paid?',
        'keywords': [
            'refund dropped student', 'refund a dropped student', 'refund roster',
            'refund group lesson payment', 'refund icon',
        ],
        'answer': (
            "On the class roster, the Dropped section shows a small refund icon "
            "(cash icon) next to the payment badge for any dropped student whose "
            "payment status is \"Paid\". Tap it to open the refund confirmation — "
            "it works exactly like \"Process Refund\" in Payment Management: PayPal "
            "payments are refunded automatically via the PayPal API, and cash/card "
            "payments are marked \"Refunded\" for you to process manually. Either "
            "way, the family gets a refund-confirmation email."
        ),
    },
    {
        'id': 'grp-skill-badges',
        'category': 'group_lessons',
        'question': 'How do I award a skill badge to a student in a group class?',
        'keywords': [
            'award a skill', 'award badge', 'skill badge', 'give a badge',
            'award skill', 'student badges',
        ],
        'answer': (
            "On the class roster, find the student (Enrolled or Completed) and tap "
            "\"Award Skill\". Pick a skill/badge from that subject's curriculum "
            "(set up in Curriculum Management). The badge then appears on the "
            "student's roster row and on their profile."
        ),
    },
    {
        'id': 'grp-instructor-substitute',
        'category': 'group_lessons',
        'question': 'How do I assign a substitute instructor for one session?',
        'keywords': [
            'substitute instructor', 'sub instructor', 'replace instructor for one session',
            'change instructor for a session', 'instructor substitution',
        ],
        'answer': (
            "Open the class's Sessions view (Group Lessons > Class Catalog > select "
            "the class > Sessions), pick the specific session, and assign a "
            "substitute instructor for just that occurrence. Enrolled families get "
            "an email noting the substitute for that one session — the rest of the "
            "class schedule and lead instructor are unaffected."
        ),
    },
    {
        'id': 'grp-cancel-session',
        'category': 'group_lessons',
        'question': 'How do I cancel a single session and offer a makeup?',
        'keywords': [
            'cancel a session', 'cancel one session', 'makeup session', 'reschedule a session',
            'session cancellation', 'cancel a group', 'cancel group lesson', 'cancel group class',
            'reschedule a group', 'reschedule group lesson', 'reschedule group class',
        ],
        'answer': (
            "In the class's Sessions view, mark the session as cancelled and enter "
            "a cancellation reason. Optionally link it to a makeup session (a "
            "different date/time). Enrolled families receive a cancellation email "
            "that includes the makeup details if you provided one — the rest of the "
            "schedule is unaffected."
        ),
    },
    {
        'id': 'grp-session-notes',
        'category': 'group_lessons',
        'question': 'How do I add notes for a specific session?',
        'keywords': [
            'session notes', 'add notes to a session', 'instructor notes', 'class notes',
        ],
        'answer': (
            "In the class's Sessions view, open the session and add instructor "
            "notes — useful for tracking what was covered, attendance issues, or "
            "follow-ups. These notes are visible to admins reviewing that class's "
            "session history."
        ),
    },
    {
        'id': 'grp-payment-group',
        'category': 'group_lessons',
        'question': 'How does payment work for group class enrollments?',
        'keywords': [
            'group lesson payment', 'group class payment', 'how do group payments work',
            'group purchase status',
        ],
        'answer': (
            "Each enrollment has its own \"package purchase\" with a payment status "
            "of pending, paid, or refunded. You can collect payment as cash/card "
            "(mark as paid from the roster or Payment Management), send a PayPal "
            "payment link to the family, or leave it as Pay Later/pending. Marking "
            "a purchase paid or refunded automatically sends the family a "
            "confirmation email."
        ),
    },

    # ---------------------------------------------------------------
    # Payments & Refunds
    # ---------------------------------------------------------------
    {
        'id': 'pay-process-payment',
        'category': 'payments',
        'question': 'How do I process a payment from the Payment Management screen?',
        'keywords': [
            'process a payment', 'accept payment', 'mark as paid', 'payment management',
            'collect payment',
        ],
        'answer': (
            "Go to Welcome > Lessons > Payment Management. Find the booking/"
            "enrollment under Pending Payments (rows are tagged PVT for private or "
            "GRP for group). Tap the payment icon to open the payment modal, then "
            "choose Accept Cash, Card Payment, or generate a PayPal link to send "
            "the family. Marking cash/card as paid updates the record immediately "
            "and emails a payment confirmation."
        ),
    },
    {
        'id': 'pay-process-refund',
        'category': 'payments',
        'question': 'How do I process a refund?',
        'keywords': [
            'process a refund', 'refund a payment', 'issue a refund', 'give money back',
            'refund history',
        ],
        'answer': (
            "In Payment Management, find the paid booking/enrollment, tap "
            "\"Process Refund\", enter a reason, and confirm. If the original "
            "payment was via PayPal, the refund is issued automatically through the "
            "PayPal API; cash/card payments are marked \"Refunded\" so you can "
            "return the money manually. A refund-confirmation email is sent to the "
            "family either way. For group lessons, this also drops the student from "
            "the class roster (freeing the seat) if they were still enrolled or "
            "waitlisted."
        ),
    },
    {
        'id': 'pay-paypal-link',
        'category': 'payments',
        'question': 'How do I send a parent a PayPal payment link?',
        'keywords': [
            'paypal link', 'send payment link', 'generate paypal link', 'payment link',
            'qr code payment',
        ],
        'answer': (
            "From the payment modal (Payment Management, or the group enrollment/"
            "roster screens), choose \"PayPal Payment\" to generate a link and QR "
            "code. You can copy the link, email it, or share it via WhatsApp. The "
            "link expires after the time shown on screen. Once the parent pays, use "
            "\"Check Payment Status\" to confirm and mark it paid."
        ),
    },
    {
        'id': 'pay-package-refund-warning',
        'category': 'payments',
        'question': 'Why does the refund screen warn me about a package?',
        'keywords': [
            'package refund warning', 'refund affects package', 'package balance refund',
        ],
        'answer': (
            "If the booking is part of a multi-lesson package (5/10/20 lessons), "
            "refunding one lesson affects the remaining balance/value of that "
            "package. Payment Management shows a warning so you can decide whether "
            "to refund just that lesson or handle the rest of the package as well."
        ),
    },
    {
        'id': 'pay-email-notifications',
        'category': 'payments',
        'question': 'Which actions send an email to families automatically?',
        'keywords': [
            'email notifications', 'does it send an email', 'automatic emails',
            'when are emails sent', 'notify family',
        ],
        'answer': (
            "Private lessons: booking confirmation, reschedule, and cancellation/"
            "refund. Group lessons: enrollment confirmed (with calendar invite), "
            "added to waitlist, removed/dropped from a class, payment received, "
            "refund processed, class schedule/instructor changes, a session "
            "cancellation (with makeup info if provided), and substitute-instructor "
            "notices. These are sent automatically by the backend whenever you take "
            "the corresponding admin action (mark paid, drop, refund, etc.) — as "
            "long as email notifications are enabled in System Settings."
        ),
    },

    # ---------------------------------------------------------------
    # Payment Invoices (ad-hoc PayPal invoicing)
    # ---------------------------------------------------------------
    {
        'id': 'pay-invoice-create',
        'category': 'payment_invoices',
        'question': 'How do I send a parent an ad-hoc payment invoice?',
        'keywords': [
            'payment invoice', 'create an invoice', 'send an invoice', 'ad-hoc invoice',
            'adhoc invoice', 'bill a parent', 'one-time charge', 'invoice a parent',
            'create invoice', 'send invoice',
        ],
        'answer': (
            "Go to Payment Management > Payment Invoice (admin only). Search for "
            "the student/parent the same way as booking a lesson, then pick a "
            "reason (Lesson Package Purchase, Drop-In/Walk-In Class, Drop-In "
            "Tournament Entry, One-Time Subject Class, Makeup Session Fee, "
            "Materials/Supplies Fee, Registration Fee, Late Pickup Fee, or Other "
            "with a note), enter the amount, and send. The system creates a "
            "PayPal payment link and QR code and emails it to the parent's "
            "account email (preferring their communication email if set)."
        ),
    },
    {
        'id': 'pay-invoice-status',
        'category': 'payment_invoices',
        'question': 'How do I check whether a payment invoice has been paid?',
        'keywords': [
            'invoice status', 'check invoice', 'invoice paid', 'payment invoice status',
            'recent invoices', 'check payment invoice',
        ],
        'answer': (
            "The \"Recent Invoices\" panel on the Payment Invoice screen "
            "auto-refreshes status — any pending invoice is re-checked against "
            "PayPal whenever you load or refresh the screen, so paid invoices "
            "flip to \"Paid\" without extra clicks. You can also tap \"Check "
            "Status\" on a specific invoice to force an immediate check. When a "
            "parent pays via the emailed link, they automatically receive a "
            "\"Payment Received\" confirmation email."
        ),
    },
    {
        'id': 'pay-invoice-all',
        'category': 'payment_invoices',
        'question': 'How do I search, filter, resend, or print past invoices?',
        'keywords': [
            'all invoices', 'see all invoices', 'search invoices', 'filter invoices',
            'resend invoice', 'resend payment link', 'print receipt', 'invoice receipt',
            'print invoice',
        ],
        'answer': (
            "From the Payment Invoice screen, tap \"See All Invoices\". You can "
            "search by student or parent name/email, filter by status "
            "(Pending/Paid) and reason, and narrow by date range. Each row has "
            "\"Check Status\" (pending invoices), \"Resend\" (resends the PayPal "
            "payment link for a pending invoice, or resends the receipt for a "
            "paid one), and \"Print\" (opens a branded, printable/PDF receipt)."
        ),
    },
    {
        'id': 'pay-invoice-toggle',
        'category': 'payment_invoices',
        'question': 'How do I hide the Payment Invoice button?',
        'keywords': [
            'hide payment invoice', 'payment invoices toggle', 'disable payment invoice',
            'turn off payment invoice', 'show payment invoice',
        ],
        'answer': (
            "In System Settings, under the \"Payments\" section, toggle "
            "\"Payment Invoices\" off to hide the Payment Invoice button on the "
            "Payment Management screen for all admins. Turn it back on to "
            "restore access — existing invoices and their data aren't affected "
            "either way."
        ),
    },

    # ---------------------------------------------------------------
    # Instructors
    # ---------------------------------------------------------------
    {
        'id': 'inst-add',
        'category': 'instructors',
        'question': 'How do I add a new instructor?',
        'keywords': [
            'add a new instructor', 'add instructor', 'create instructor', 'new instructor',
        ],
        'answer': (
            "Go to Instructor Management > Add Instructor and enter their name and "
            "contact info. Then assign the subjects they teach in Specialty "
            "Management and set their working hours in Availability Management so "
            "they show up as bookable for private and group lessons."
        ),
    },
    {
        'id': 'inst-specialties',
        'category': 'instructors',
        'question': 'How do I assign which subjects an instructor can teach?',
        'keywords': [
            'instructor specialties', 'assign subjects to instructor', 'specialty management',
            'what can an instructor teach',
        ],
        'answer': (
            "Use Specialty Management to assign or remove lesson types/subjects "
            "for an instructor. Admins can manage specialties for everyone; "
            "instructors can also manage their own specialties from their personal "
            "view."
        ),
    },
    {
        'id': 'inst-availability',
        'category': 'instructors',
        'question': "How do I set an instructor's availability?",
        'keywords': [
            'instructor availability', 'set availability', 'when is an instructor available',
            'availability management',
        ],
        'answer': (
            "Use Availability Management. Admins can set date ranges/time windows "
            "for any instructor (or block them out); instructors can manage their "
            "own availability from their personal view. Booking and reschedule "
            "flows only offer time slots within an instructor's available windows."
        ),
    },
    {
        'id': 'inst-deactivate',
        'category': 'instructors',
        'question': 'How do I deactivate an instructor?',
        'keywords': [
            'deactivate instructor', 'disable instructor', 'remove instructor',
            'instructor inactive',
        ],
        'answer': (
            "In Instructor Management, toggle the instructor's Active/Inactive "
            "status. Inactive instructors no longer appear as bookable for new "
            "private or group lessons, but their existing bookings and classes are "
            "unaffected."
        ),
    },

    # ---------------------------------------------------------------
    # Students / Families
    # ---------------------------------------------------------------
    {
        'id': 'stu-add',
        'category': 'students',
        'question': 'How do I add a new student or family member?',
        'keywords': [
            'add a new student', 'add student', 'new family member', 'add dependent',
            'create account', 'add child',
        ],
        'answer': (
            "Go to the Client/Student Database and choose Add. You can create a new "
            "account holder (parent) or add a dependent (child) under an existing "
            "account. Dependents are used throughout the booking and enrollment "
            "flows for both private and group lessons."
        ),
    },
    {
        'id': 'stu-search',
        'category': 'students',
        'question': "How do I find a student's bookings or enrollments?",
        'keywords': [
            'find student bookings', 'student history', 'enrollment history',
            'search for a student',
        ],
        'answer': (
            "Search for the student in the Client/Student Database to view their "
            "profile. From there, check Booking Management for their private "
            "lesson history, or open the relevant class roster for their group "
            "lesson enrollments."
        ),
    },
    {
        'id': 'stu-permissions',
        'category': 'students',
        'question': 'How do I change what a user can see or do in the app?',
        'keywords': [
            'manage users', 'user permissions', 'change permissions', 'admin access',
            'make someone admin', 'user roles',
        ],
        'answer': (
            "Go to Manage Users, find the user, and toggle their permissions: "
            "can_view_chess, can_view_lessons, can_view_forms, and admin status. "
            "Changes take effect the next time that user loads the Welcome screen."
        ),
    },

    # ---------------------------------------------------------------
    # Curriculum
    # ---------------------------------------------------------------
    {
        'id': 'cur-levels-skills',
        'category': 'curriculum',
        'question': 'How do I set up curriculum levels and skill badges?',
        'keywords': [
            'curriculum levels', 'skill badges setup', 'curriculum management',
            'add a level', 'add a skill',
        ],
        'answer': (
            "Go to Curriculum Management, pick a subject, then create levels (e.g., "
            "Bronze/Silver/Gold) and add skills/badges within each level, choosing "
            "an icon and color for each. Once defined, these badges can be awarded "
            "to students from a group class roster (or a private-lesson progress "
            "screen)."
        ),
    },

    # ---------------------------------------------------------------
    # Tournaments / Chess
    # ---------------------------------------------------------------
    {
        'id': 'tourn-create',
        'category': 'tournaments',
        'question': 'How do I create a chess tournament?',
        'keywords': [
            'create a tournament', 'new tournament', 'chess tournament setup',
            'tournament management',
        ],
        'answer': (
            "Go to Tournament Management > New Tournament. Choose the format (Open, "
            "Invitational, Elimination, Round-Robin), time control, dates, "
            "registration deadline, max participants, sections, and prizes. You can "
            "also copy settings from a previous tournament template, and optionally "
            "sync registration through JotForm."
        ),
    },
    {
        'id': 'tourn-sync',
        'category': 'tournaments',
        'question': 'How do I sync tournament or player data from JotForm?',
        'keywords': [
            'sync jotform', 'jotform sync', 'sync players', 'sync tournaments',
            'import from jotform',
        ],
        'answer': (
            "On the Welcome screen's Chess tab, under Admin Tools, use \"Sync "
            "Players\" or \"Sync Tournaments\" and choose how many months of past "
            "JotForm submissions to import (1, 3, 6 months, or all). This pulls in "
            "new registrations and updates existing player/tournament records."
        ),
    },
    {
        'id': 'tourn-players',
        'category': 'tournaments',
        'question': "How do I update a chess player's USCF rating?",
        'keywords': [
            'uscf rating', 'update player rating', 'player database', 'refresh rating',
        ],
        'answer': (
            "In Player Database, search for the player and use the rating refresh "
            "action — it fetches their latest rating from the USCF API using their "
            "USCF ID. You can also bulk-refresh ratings for multiple players at "
            "once."
        ),
    },

    # ---------------------------------------------------------------
    # Admin Tools / Settings
    # ---------------------------------------------------------------
    {
        'id': 'adm-closure-days',
        'category': 'admin_tools',
        'question': 'How do I mark the center as closed on a holiday?',
        'keywords': [
            'closure day', 'holiday closed', 'mark a day closed', 'add holiday',
            'closure days',
        ],
        'answer': (
            "Go to Admin > Closure Days and add a closure day with a label, date, "
            "and type (federal holiday or custom) — there's also an option to "
            "bulk-load standard federal holidays. Closure days automatically block "
            "new bookings/scheduling on those dates for both private and group "
            "lessons."
        ),
    },
    {
        'id': 'adm-system-settings',
        'category': 'admin_tools',
        'question': 'Where do I turn email notifications on/off or enable maintenance mode?',
        'keywords': [
            'system settings', 'turn off emails', 'maintenance mode', 'debug mode',
            'enable notifications', 'disable notifications',
        ],
        'answer': (
            "System Settings has toggles for email notifications, new "
            "registrations, maintenance mode, debug mode, and tournament-management "
            "features, plus a debug log viewer. Changes apply system-wide "
            "immediately."
        ),
    },
    {
        'id': 'adm-pending-deletions',
        'category': 'admin_tools',
        'question': 'How do I approve or reject an account deletion request?',
        'keywords': [
            'pending deletions', 'approve deletion', 'delete account request',
            'reject deletion',
        ],
        'answer': (
            "Go to Pending Deletions, review the request details, and choose "
            "Approve (permanently deletes the account) or Reject (cancels the "
            "request and restores normal access)."
        ),
    },

    # ---------------------------------------------------------------
    # Navigation / General
    # ---------------------------------------------------------------
    {
        'id': 'nav-find-feature',
        'category': 'general',
        'question': "I can't find a feature — where is it?",
        'keywords': [
            "can't find", 'where is', 'where do i find', 'how do i get to', 'navigate to',
        ],
        'answer': (
            "Most admin tools live under the Welcome screen's tabs: Lessons "
            "(private + group lesson management, payments, instructors, clients), "
            "Chess (tournaments, players, JotForm sync), and Interest Forms. "
            "Admin-only tools appear additionally in each tab's \"Admin Tools\" / "
            "\"Admin Only\" section."
        ),
    },
    {
        'id': 'nav-group-vs-private',
        'category': 'general',
        'question': "What's the difference between Private Lessons and Group Lessons?",
        'keywords': [
            'difference between private and group', 'private vs group', 'group vs private',
            'private lessons vs group lessons',
        ],
        'answer': (
            "Private Lessons are 1-on-1 instructor-student bookings sold in "
            "5/10/20-lesson packages with Bronze/Silver/Gold instructor tiers. "
            "Group Lessons are multi-student classes organized by season, subject, "
            "and level, sold per seat, with their own roster, waitlist, and session "
            "calendar. They're managed on separate screens but share the same "
            "instructor roster, subject catalog, and student/family records."
        ),
    },
    {
        'id': 'general-greeting',
        'category': 'general',
        'question': 'What can you help me with?',
        'keywords': [
            'hello', 'hi', 'hey', 'help', 'what can you do', 'what can you help with',
            'getting started',
        ],
        'answer': (
            "I can answer \"how do I...\" questions about using this app — booking "
            "and managing private lessons, running group lesson seasons/classes/"
            "rosters, processing payments and refunds, managing instructors and "
            "students, curriculum/skill badges, chess tournaments, and admin "
            "settings. Tap a topic below or just type your question."
        ),
    },
]


CATEGORIES = [
    {'id': 'private_lessons', 'label': 'Private Lessons', 'icon': 'person'},
    {'id': 'group_lessons', 'label': 'Group Lessons', 'icon': 'people-circle'},
    {'id': 'payments', 'label': 'Payments & Refunds', 'icon': 'card'},
    {'id': 'payment_invoices', 'label': 'Payment Invoices', 'icon': 'receipt'},
    {'id': 'instructors', 'label': 'Instructors', 'icon': 'school'},
    {'id': 'students', 'label': 'Students & Families', 'icon': 'people'},
    {'id': 'curriculum', 'label': 'Curriculum & Badges', 'icon': 'ribbon'},
    {'id': 'tournaments', 'label': 'Chess Tournaments', 'icon': 'trophy'},
    {'id': 'admin_tools', 'label': 'Admin & Settings', 'icon': 'settings'},
]


FALLBACK_ANSWER = (
    "I'm not sure about that one yet. Try rephrasing, or pick a topic below to "
    "see what I can help with."
)

# Stopwords stripped before scoring so common question words ("how", "do",
# "the"...) don't dilute keyword matches or cause false-positive overlaps.
_STOPWORDS = {
    'a', 'an', 'the', 'to', 'of', 'for', 'in', 'on', 'at', 'is', 'are', 'do',
    'does', 'how', 'i', 'my', 'me', 'can', 'you', 'your', 'it', 'this', 'that',
    'and', 'or', 'with', 'from', 'what', 'where', 'when', 'why', 'which', 'who',
    'will', 'be', 'if', 'about', 'up', 'down', 'a', 'an',
}

_MIN_SCORE = 2


def _tokenize(text):
    return re.findall(r"[a-z0-9']+", (text or '').lower())


def _meaningful_tokens(text):
    return {t for t in _tokenize(text) if t not in _STOPWORDS}


def _score(message_lower, message_tokens, entry):
    score = 0
    for kw in entry['keywords']:
        kw_lower = kw.lower()
        if ' ' in kw_lower:
            if kw_lower in message_lower:
                score += 4
        elif kw_lower in message_tokens:
            score += 2
    score += len(_meaningful_tokens(entry['question']) & message_tokens)
    return score


def find_answer(message, max_related=3):
    """Return (best_entry, related_entries) for a free-text admin question,
    or (None, []) if nothing scores above the relevance threshold."""
    message_lower = (message or '').strip().lower()
    if not message_lower:
        return None, []
    message_tokens = _meaningful_tokens(message_lower)
    if not message_tokens:
        return None, []

    scored = []
    for entry in FAQ_ENTRIES:
        score = _score(message_lower, message_tokens, entry)
        if score > 0:
            scored.append((score, entry))

    if not scored:
        return None, []

    scored.sort(key=lambda pair: pair[0], reverse=True)
    best_score, best_entry = scored[0]
    if best_score < _MIN_SCORE:
        return None, []

    related = []
    for score, entry in scored[1:]:
        if entry['id'] == best_entry['id']:
            continue
        if entry['category'] == best_entry['category']:
            related.append(entry)
        if len(related) >= max_related:
            break
    return best_entry, related


def get_entry_by_id(entry_id):
    for entry in FAQ_ENTRIES:
        if entry['id'] == entry_id:
            return entry
    return None


def get_related(entry_id, max_related=3):
    entry = get_entry_by_id(entry_id)
    if not entry:
        return []
    related = []
    for other in FAQ_ENTRIES:
        if other['id'] == entry_id:
            continue
        if other['category'] == entry['category']:
            related.append(other)
        if len(related) >= max_related:
            break
    return related


def get_categories():
    out = []
    for cat in CATEGORIES:
        sample = [e for e in FAQ_ENTRIES if e['category'] == cat['id']][:4]
        out.append({
            'id': cat['id'],
            'label': cat['label'],
            'icon': cat['icon'],
            'sample_questions': [{'id': e['id'], 'question': e['question']} for e in sample],
        })
    return out
