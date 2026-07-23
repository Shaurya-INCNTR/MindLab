"""
group_lesson_calendar.py
------------------------
Generates RFC 5545 (.ics) calendar invite payloads for Group Lesson class
session calendars — Phase 1, Stage 4 (GL-09 calendar invite).

ISOLATION: this module is entirely new and group-lesson-specific. It has
no dependency on, and is never imported by, any private-lesson code path
(Private Lessons has no calendar-invite feature to share or collide with).

Why a hand-written VTIMEZONE block instead of bare UTC ('...Z') timestamps:
  Every date/time in this app is stored and displayed as a naive local
  value — South Jersey Innovation Center has a single campus (Cherry Hill,
  NJ / America/New_York), and nothing in authentication.py or
  email_service.py performs timezone conversion. A calendar generator that
  emits DTSTART/DTEND as bare UTC, or that emits the stored local wall-clock
  value AS IF it already were UTC, produces exactly the symptom Dov
  described: the event lands several hours off in the recipient's calendar
  app — "right day, wrong time" (and for evening sessions can even roll
  onto the next/previous calendar day). Emitting floating times explicitly
  qualified with TZID=America/New_York, alongside a standards-compliant
  VTIMEZONE block describing the EST/EDT observances, tells every calendar
  client precisely which wall-clock time to show and which DST rule to
  apply — regardless of where the recipient's device thinks it is.
"""

import datetime as _dt

_TZID = 'America/New_York'

# Static VTIMEZONE definition for America/New_York under the US DST rules in
# effect since 2007 (DST begins 2nd Sunday in March, ends 1st Sunday in
# November). Hand-written so this module needs no system tz database / extra
# dependency — the rule has been stable for two decades and is the standard
# boilerplate most calendar tools embed for this zone.
_VTIMEZONE = (
    "BEGIN:VTIMEZONE\r\n"
    "TZID:America/New_York\r\n"
    "X-LIC-LOCATION:America/New_York\r\n"
    "BEGIN:DAYLIGHT\r\n"
    "TZOFFSETFROM:-0500\r\n"
    "TZOFFSETTO:-0400\r\n"
    "TZNAME:EDT\r\n"
    "DTSTART:19700308T020000\r\n"
    "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU\r\n"
    "END:DAYLIGHT\r\n"
    "BEGIN:STANDARD\r\n"
    "TZOFFSETFROM:-0400\r\n"
    "TZOFFSETTO:-0500\r\n"
    "TZNAME:EST\r\n"
    "DTSTART:19701101T020000\r\n"
    "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU\r\n"
    "END:STANDARD\r\n"
    "END:VTIMEZONE"
)


def _escape_text(value):
    """Escape special characters per RFC 5545 §3.3.11 (TEXT value type)."""
    return (
        (value or '')
        .replace('\\', '\\\\')
        .replace(';', '\\;')
        .replace(',', '\\,')
        .replace('\n', '\\n')
    )


def _fold(line):
    """Fold a content line longer than 75 octets per RFC 5545 §3.1 —
    continuation lines are joined by CRLF + a single leading space."""
    if len(line) <= 75:
        return line
    chunks = []
    rest = line
    while len(rest) > 75:
        chunks.append(rest[:75])
        rest = ' ' + rest[75:]
    chunks.append(rest)
    return '\r\n'.join(chunks)


def _local_dt_stamp(date_str, time_str):
    """'YYYY-MM-DD' + 'HH:MM[:SS]' -> floating-local 'YYYYMMDDTHHMMSS'."""
    date_part = str(date_str).replace('-', '')
    time_part = str(time_str).replace(':', '')
    if len(time_part) == 4:
        time_part += '00'
    return f"{date_part}T{time_part}"


def _utc_now_stamp():
    return _dt.datetime.utcnow().strftime('%Y%m%dT%H%M%SZ')


def _session_vevent(class_info, session, summary_base, location, instructor,
                     subject_name, total_sessions, dtstamp, uid_namespace):
    """Build the VEVENT lines for a single session, or return None if the
    session is cancelled / missing required scheduling fields."""
    if (session.get('status') or 'scheduled') == 'cancelled':
        return None
    session_date = session.get('session_date')
    start_time = session.get('start_time')
    end_time = session.get('end_time')
    session_number = session.get('session_number')
    if not (session_date and start_time and end_time and session_number):
        return None

    dtstart = _local_dt_stamp(session_date, start_time)
    dtend = _local_dt_stamp(session_date, end_time)
    uid = f"{uid_namespace}-{class_info.get('class_id')}-session-{session_number}@sjiclab.incntr.com"
    description = _escape_text(
        f"Session {session_number} of {total_sessions} — {subject_name} with {instructor}."
    )

    return [
        'BEGIN:VEVENT',
        f'UID:{uid}',
        f'DTSTAMP:{dtstamp}',
        f'DTSTART;TZID={_TZID}:{dtstart}',
        f'DTEND;TZID={_TZID}:{dtend}',
        _fold(f'SUMMARY:{summary_base} — Session {session_number}'),
        _fold(f'DESCRIPTION:{description}'),
        _fold(f'LOCATION:{location}'),
        'STATUS:CONFIRMED',
        'SEQUENCE:0',
        'END:VEVENT',
    ]


def _ics_setup(class_info, sessions):
    return (
        _escape_text(class_info.get('name') or 'Group Lesson'),
        _escape_text(class_info.get('location') or 'South Jersey Innovation Center, Cherry Hill, NJ'),
        class_info.get('instructor_name') or 'To be assigned',
        class_info.get('subject_name') or 'Group Lesson',
        class_info.get('total_sessions') or len(sessions),
        _utc_now_stamp(),
    )


def _vcalendar_header():
    return [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//South Jersey Innovation Center//Group Lessons//EN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        _VTIMEZONE,
    ]


def build_group_class_ics(class_info, sessions, uid_namespace='group-class'):
    """
    Build a complete VCALENDAR payload — one VEVENT per (non-cancelled)
    session occurrence — for a group class roster confirmation/update email.

    class_info: {
      'class_id', 'name', 'subject_name', 'instructor_name',
      'total_sessions', 'location' (optional, defaults to the campus address)
    }
    sessions: [
      { 'session_number', 'session_date' ('YYYY-MM-DD'),
        'start_time'/'end_time' ('HH:MM' or 'HH:MM:SS'), 'status' }, ...
    ]

    Returns the .ics payload as a CRLF-terminated UTF-8 string.
    """
    summary_base, location, instructor, subject_name, total_sessions, dtstamp = _ics_setup(class_info, sessions)

    lines = _vcalendar_header()
    for session in sessions:
        vevent = _session_vevent(class_info, session, summary_base, location, instructor,
                                  subject_name, total_sessions, dtstamp, uid_namespace)
        if vevent:
            lines.extend(vevent)

    lines.append('END:VCALENDAR')
    return '\r\n'.join(lines) + '\r\n'


def build_group_class_ics_preview(class_info, sessions, uid_namespace='group-class'):
    """
    Build a single-VEVENT VCALENDAR containing only the first scheduled
    session — for the inline text/calendar MIME part.

    Gmail's "Add to calendar" event card can only render a single VEVENT
    per text/calendar part; a multi-VEVENT VCALENDAR (the full schedule,
    used for the downloadable .ics attachment via build_group_class_ics)
    shows as "Unable to load event" in Gmail even though the file itself
    is valid and imports all sessions correctly once downloaded.
    """
    summary_base, location, instructor, subject_name, total_sessions, dtstamp = _ics_setup(class_info, sessions)

    lines = _vcalendar_header()
    for session in sessions:
        vevent = _session_vevent(class_info, session, summary_base, location, instructor,
                                  subject_name, total_sessions, dtstamp, uid_namespace)
        if vevent:
            lines.extend(vevent)
            break

    lines.append('END:VCALENDAR')
    return '\r\n'.join(lines) + '\r\n'
