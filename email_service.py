"""
email_service.py
-----------------
AWS SES-backed transactional email for lesson lifecycle events:
  - booked      : a lesson (or series) was booked
  - cancelled   : a lesson was cancelled
  - rescheduled : a lesson was moved to a new date/time/instructor
  - assigned    : an instructor was assigned to a previously unassigned lesson

Design goals:
  * Never break the booking flow. Every public function swallows its own
    errors and only logs. Callers can fire-and-forget.
  * Respect the global admin toggle (system_settings.emailNotifications).
  * Recipient rule: if the lesson is for a dependent (child), the parent is
    emailed; if the lesson is for the account holder themselves, they are
    emailed directly. The Users.communication_email column is preferred over
    the login email.
"""

import os
import re
import logging
from urllib.parse import quote

try:
    import boto3
    from botocore.exceptions import BotoCoreError, ClientError
except Exception:  # boto3 not installed yet
    boto3 = None
    BotoCoreError = ClientError = Exception

try:
    import group_lesson_calendar  # new, group-lesson-only .ics generator (Stage 4)
except Exception as _e:  # pragma: no cover - fails loudly in logs if missing
    group_lesson_calendar = None
    logging.error(f'email_service: failed to import group_lesson_calendar: {_e}')

# ------------------------------------------------------------------
# Configuration
# ------------------------------------------------------------------
SES_REGION = os.getenv('SES_REGION', 'us-east-2')
# Must be a verified identity (email address or domain) in AWS SES.
SES_SENDER = os.getenv('SES_SENDER', 'South Jersey Innovation Center <shaurya@incntr.com>')
# Optional SES configuration set for open/click/bounce tracking.
SES_CONFIG_SET = os.getenv('SES_CONFIG_SET', '').strip()

BRAND_NAME = 'South Jersey Innovation Center'
BRAND_URL = os.getenv('BRAND_URL', 'https://incntr.com')
SUPPORT_EMAIL = os.getenv('SUPPORT_EMAIL', 'shaurya@incntr.com')

# Where the "Sign In" button should take users. The environment is detected
# automatically (DEV vs PROD) from the EC2 instance's own public IP so the login
# link always matches the backend that sent the email. Overrides:
#   SES_LOGIN_URL  -> use this exact URL (highest priority)
#   APP_ENV        -> 'DEV' or 'PROD' to force the environment
_LOGIN_URLS = {
    'DEV': 'http://ec2-18-222-182-63.us-east-2.compute.amazonaws.com:3000/login',
    'PROD': 'http://ec2-18-222-194-17.us-east-2.compute.amazonaws.com:3000/login',
}
# Public IP of each backend host -> environment.
_IP_TO_ENV = {
    'YOUR_DEV_SERVER_IP': 'DEV',
    'YOUR_PROD_SERVER_IP': 'PROD',
}
# iOS app listing (offered as an alternative to the web sign-in).
APP_STORE_URL = os.getenv('SES_APP_STORE_URL', 'https://apps.apple.com/us/app/sjic-lab/id6751443580')

_cached_login_url = None


def _detect_ec2_public_ip():
    """Best-effort lookup of this instance's public IPv4 via EC2 metadata (IMDSv2)."""
    try:
        import urllib.request
        token_req = urllib.request.Request(
            'http://169.254.169.254/latest/api/token',
            method='PUT',
            headers={'X-aws-ec2-metadata-token-ttl-seconds': '60'},
        )
        token = urllib.request.urlopen(token_req, timeout=0.3).read().decode()
        ip_req = urllib.request.Request(
            'http://169.254.169.254/latest/meta-data/public-ipv4',
            headers={'X-aws-ec2-metadata-token': token},
        )
        return urllib.request.urlopen(ip_req, timeout=0.3).read().decode().strip()
    except Exception:
        return None


def _login_url():
    """Resolve the environment-appropriate login URL (cached after first call)."""
    global _cached_login_url
    if _cached_login_url:
        return _cached_login_url

    explicit = os.getenv('SES_LOGIN_URL', '').strip()
    if explicit:
        _cached_login_url = explicit
        return _cached_login_url

    env = os.getenv('APP_ENV', '').strip().upper()
    if env not in _LOGIN_URLS:
        ip = _detect_ec2_public_ip()
        env = _IP_TO_ENV.get(ip, 'PROD')  # default to PROD if undetected

    _cached_login_url = _LOGIN_URLS[env]
    return _cached_login_url

# Brand palette
GREEN  = '#7AC143'
ORANGE = '#f97316'
CYAN   = '#0284c7'
SLATE  = '#0f172a'
MUTED  = '#64748b'

# Physical location & contact (used in every email footer)
BRAND_ADDRESS = os.getenv('BRAND_ADDRESS', '498 Kings Hwy N, Cherry Hill, NJ 08002')
BRAND_PHONE   = os.getenv('BRAND_PHONE',   '(856) 724-2496')
LOGO_URL      = os.getenv('BRAND_LOGO_URL', 'https://www.incntr.com/wp-content/uploads/2023/02/Logo-new-2018-retina.png')

# Injected by authentication.py so we reuse the app's DB credentials
# without duplicating them or creating a circular import.
_connection_factory = None


def configure(connection_factory):
    """Register the function used to obtain a fresh DB connection."""
    global _connection_factory
    _connection_factory = connection_factory


def _get_ses_client():
    if boto3 is None:
        logging.warning('email_service: boto3 not installed; cannot send email')
        return None
    return boto3.client('ses', region_name=SES_REGION)


# ------------------------------------------------------------------
# Toggle + recipient resolution
# ------------------------------------------------------------------
def notifications_enabled(cursor):
    try:
        cursor.execute(
            "SELECT setting_value FROM system_settings WHERE setting_key = 'emailNotifications'"
        )
        row = cursor.fetchone()
        if row is None:
            return False
        value = row['setting_value'] if isinstance(row, dict) else row[0]
        return bool(value)
    except Exception as e:
        logging.warning(f'email_service: could not read toggle: {e}')
        return False


def _fetch_bookings(cursor, booking_ids):
    placeholders = ','.join(['%s'] * len(booking_ids))
    cursor.execute(f"""
        SELECT
            b.booking_id, b.student_id, b.dependent_id, b.instructor_id,
            b.lesson_date, b.lesson_time, b.duration_hours, b.status, b.price,
            b.payment_method, b.payment_status, b.booking_type, b.student_notes,
            b.student_name                                  AS booking_student_name,
            CONCAT(u.firstname, ' ', u.lastname)            AS account_holder_name,
            u.email                                         AS student_email,
            u.communication_email                           AS student_comm_email,
            sd.first_name                                   AS dep_first,
            sd.last_name                                    AS dep_last,
            pu.email                                        AS parent_email,
            pu.communication_email                          AS parent_comm_email,
            CONCAT(pu.firstname, ' ', pu.lastname)          AS parent_name,
            lt.name                                         AS lesson_name,
            i.first_name                                    AS instr_first,
            i.last_name                                     AS instr_last
        FROM private_lesson_bookings b
        JOIN Users u                ON b.student_id = u.users_id
        LEFT JOIN student_dependents sd ON b.dependent_id = sd.dependent_id
        LEFT JOIN Users pu          ON sd.parent_users_id = pu.users_id
        LEFT JOIN lesson_types lt   ON b.type_id = lt.type_id
        LEFT JOIN instructors i     ON b.instructor_id = i.instructor_id
        WHERE b.booking_id IN ({placeholders})
        ORDER BY b.lesson_date, b.lesson_time
    """, tuple(booking_ids))
    return cursor.fetchall()


def _gift_card_amount_for_bookings(cursor, booking_ids):
    """Sum of gift-card redemptions recorded against any of these booking_ids.

    Private lesson bookings have no gift_card_redeemed_amount column (unlike
    group lesson purchases) -- the only record of a gift-card-paid portion is
    the gift_card_transactions rows _apply_gift_card writes, one per
    booking_id (prorated across a multi-class purchase by
    _apply_gift_card_prorated).
    """
    placeholders = ','.join(['%s'] * len(booking_ids))
    cursor.execute(f"""
        SELECT COALESCE(SUM(amount), 0) AS total
        FROM gift_card_transactions
        WHERE transaction_type = 'redemption' AND booking_id IN ({placeholders})
    """, tuple(booking_ids))
    row = cursor.fetchone()
    if row is None:
        return 0.0
    value = row['total'] if isinstance(row, dict) else row[0]
    try:
        return float(value or 0)
    except Exception:
        return 0.0


def _resolve_recipient(row):
    """Return (email, greeting_name, learner_name) based on dependent vs self.

    The displayed learner name prefers, in order:
      1. the dependent's name (student_dependents) when the lesson is for a child,
      2. the booking's own captured student_name column (set at booking time),
      3. the account holder's name as a last resort.
    The recipient/greeting is the parent for a child's lesson, otherwise the
    account holder.
    """
    def pick(comm, login):
        comm = (comm or '').strip()
        return comm if comm else (login or '').strip()

    booking_student = (row.get('booking_student_name') or '').strip()

    if row.get('dependent_id'):
        # Lesson is for a child -> email the parent
        email = pick(row.get('parent_comm_email'), row.get('parent_email'))
        greeting = (row.get('parent_name') or 'there').strip()
        dep_name = f"{(row.get('dep_first') or '').strip()} {(row.get('dep_last') or '').strip()}".strip()
        learner = dep_name or booking_student or 'your child'
        return email, greeting, learner

    # Lesson is for the account holder themselves
    email = pick(row.get('student_comm_email'), row.get('student_email'))
    account_name = (row.get('account_holder_name') or '').strip()
    greeting = account_name or 'there'
    # The captured booking student_name is the actual learner (may differ from
    # the account holder, e.g. "Any Instructor" bookings made for a child).
    learner = booking_student or account_name or 'you'
    return email, greeting, learner


# ------------------------------------------------------------------
# Formatting helpers
# ------------------------------------------------------------------
def _fmt_date(value):
    try:
        return value.strftime('%A, %B %-d, %Y')
    except Exception:
        try:
            return value.strftime('%A, %B %d, %Y')
        except Exception:
            return str(value or 'TBD')


def _fmt_time(value):
    try:
        total = int(value.total_seconds())  # timedelta from MySQL TIME
        h, m = divmod(total // 60, 60)
        suffix = 'AM' if h < 12 else 'PM'
        hour12 = h % 12 or 12
        return f"{hour12}:{m:02d} {suffix}"
    except Exception:
        s = str(value or '')
        if len(s) >= 5 and ':' in s:
            try:
                hh, mm = s.split(':')[:2]
                hh = int(hh)
                suffix = 'AM' if hh < 12 else 'PM'
                return f"{hh % 12 or 12}:{mm} {suffix}"
            except Exception:
                return s
        return s or 'TBD'


def _instructor_name(row):
    first = (row.get('instr_first') or '').strip()
    last = (row.get('instr_last') or '').strip()
    name = f"{first} {last}".strip()
    return name or 'To be assigned'


def _has_schedule(row):
    """True when the booking has a concrete date/time (vs an unscheduled
    package class awaiting instructor assignment)."""
    return bool(row.get('lesson_date')) and bool(row.get('lesson_time'))


def _preferred_schedule(row):
    """Human-readable preferred slot for unscheduled package classes, parsed
    from the booking notes (e.g. 'Preferred: Wednesday 20:00')."""
    notes = row.get('student_notes') or ''
    m = re.search(r'Preferred:\s*(.+?)\s*$', notes)
    if not m:
        return None
    raw = m.group(1).strip()
    if not raw or raw.lower().startswith('any day any time'):
        return None
    parts = raw.rsplit(' ', 1)
    if len(parts) == 2 and ':' in parts[1]:
        day = parts[0].strip()
        when = _fmt_time(parts[1])
        if day.lower() == 'any day':
            return f"Any day at {when}"
        return f"{day} at {when}"
    return raw


def _money(value):
    try:
        return f"${float(value):.2f}"
    except Exception:
        return None


def _payment_label(method):
    m = (method or '').strip().lower()
    return {
        'paypal': 'PayPal',
        'pay_later': 'Pay Later',
        'paylater': 'Pay Later',
        'cash': 'Cash',
        'card': 'Card',
    }.get(m, (m.replace('_', ' ').title() if m else 'Other'))


def _total_price(rows):
    total = 0.0
    has_any = False
    for r in rows:
        try:
            total += float(r.get('price') or 0)
            has_any = True
        except Exception:
            pass
    return total if has_any else None


def _refund_message(method, amount, html=True, gc_amount=0, total=None):
    """Method-aware refund wording. Cash/in-person refunds must not mention
    banks or 3-5 business day card-processing windows. If part of the price
    was originally paid with a gift card, that portion was never charged to
    PayPal/card/cash in the first place -- it's reissued as a fresh gift
    card separately, so the refund total here is reduced to just the
    method-paid portion and a note about the gift card credit is appended."""
    m = (method or '').strip().lower()
    gc_amount = float(gc_amount or 0)
    gc_note = ''
    if gc_amount > 0 and total is not None:
        method_amount = round(total - gc_amount, 2)
        amount = _money(method_amount) if method_amount > 0 else None
        gc_note = (f" In addition, {_money(gc_amount)} of the original price paid by gift card "
                   f"has been credited back to you as a new gift card \u2014 check your email for the code.")
    amt = (' of ' + amount) if amount else ''
    bold_cash = '<strong>cash</strong>' if html else 'cash'
    tail = ' The lesson below has been cancelled.'
    if m == 'paypal':
        return (f"A refund{amt} has been issued to your PayPal account. It typically appears "
                f"within a few hours, but can take up to 3\u20135 business days.{tail}{gc_note}")
    if m == 'card':
        return (f"A refund{amt} has been issued to the card you paid with. Depending on your bank "
                f"or card provider, it may take 3\u20135 business days to appear.{tail}{gc_note}")
    if m == 'cash':
        return (f"A {bold_cash} refund{amt} has been recorded. Our team will arrange the cash refund "
                f"with you directly \u2014 please contact us if you have any questions.{tail}{gc_note}")
    # other / unknown
    return (f"A refund{amt} has been processed. If you don't see it within 3\u20135 business days, "
            f"please reach out and we'll help track it down.{tail}{gc_note}")


# ===========================================================================
# Shared HTML email shell & row builders
# ===========================================================================

def _fmt_date_short(value=None):
    """Returns a short date like 'Jul 8, 2026'. Defaults to today."""
    import datetime
    target = value if value is not None else datetime.date.today()
    try:
        return target.strftime('%b %-d, %Y')
    except Exception:
        try:
            return target.strftime('%b %d, %Y')
        except Exception:
            return str(target)


def _logo_html():
    if LOGO_URL:
        return (f'<img src="{LOGO_URL}" alt="{BRAND_NAME}" height="60" '
                f'style="display:block;max-width:180px;height:auto;margin:0 auto;">')
    # Text fallback: SJIC in brand colours
    return (f'<span style="font-size:28px;font-weight:900;letter-spacing:2px;">'
            f'<span style="color:{ORANGE};">S</span>'
            f'<span style="color:{GREEN};">J</span>'
            f'<span style="color:{ORANGE};">I</span>'
            f'<span style="color:{GREEN};">C</span>'
            f'</span>')


def _email_open(title):
    return (
        f'<!DOCTYPE html><html lang="en"><head>'
        f'<meta charset="utf-8">'
        f'<meta name="viewport" content="width=device-width,initial-scale=1.0">'
        f'<title>{title}</title></head>'
        f'<body style="margin:0;padding:0;background:#f2f2f2;font-family:Arial,Helvetica,sans-serif;">'
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0"'
        f' style="background:#f2f2f2;padding:28px 12px;">'
        f'<tr><td align="center">'
        f'<table role="presentation" width="600" cellpadding="0" cellspacing="0"'
        f' style="max-width:600px;width:100%;background:#ffffff;border:1px solid #dedede;">'
    )


_EMAIL_CLOSE = '</table></td></tr></table></body></html>'


def _email_logo_row():
    return (
        f'<tr><td align="center"'
        f' style="padding:28px 40px 18px;border-bottom:3px solid {GREEN};">'
        f'{_logo_html()}'
        f'<div style="margin-top:8px;font-size:11px;font-weight:700;color:#999;'
        f'letter-spacing:2px;text-transform:uppercase;">{BRAND_NAME}</div>'
        f'</td></tr>'
    )


def _email_badge_row(emoji, badge, accent, invoice_no='', invoice_date=''):
    inv = (f'Invoice no.&nbsp;<strong>{invoice_no}</strong>&nbsp;&nbsp;&nbsp;'
           if invoice_no else '')
    return (
        f'<tr><td style="padding:16px 40px 4px;">'
        f'<table width="100%" cellpadding="0" cellspacing="0"><tr>'
        f'<td><span style="display:inline-block;background:{accent}1a;'
        f'border:1px solid {accent}55;border-radius:20px;padding:5px 14px;'
        f'font-size:12px;font-weight:700;color:{accent};">'
        f'{emoji}&nbsp;{badge}</span></td>'
        f'<td align="right" style="font-size:12px;color:#bbb;">'
        f'{inv}{invoice_date}</td>'
        f'</tr></table>'
        f'</td></tr>'
    )


def _email_greeting_row(greeting, intro):
    return (
        f'<tr><td style="padding:18px 40px 16px;">'
        f'<div style="font-size:16px;font-weight:700;color:#1a1a1a;margin-bottom:7px;">'
        f'Hi {greeting},</div>'
        f'<div style="font-size:14px;color:#555;line-height:1.65;">{intro}</div>'
        f'</td></tr>'
    )


def _email_billed_row(greeting, learner):
    return (
        f'<tr><td style="padding:0 40px 20px;">'
        f'<table width="100%" cellpadding="0" cellspacing="0"><tr>'
        f'<td width="48%" valign="top"'
        f' style="background:#f4fbf7;padding:14px 16px;border-radius:4px;'
        f'border-top:3px solid {GREEN};">'
        f'<div style="font-size:10px;font-weight:700;color:{GREEN};letter-spacing:1.5px;'
        f'text-transform:uppercase;margin-bottom:8px;">Billed To</div>'
        f'<div style="font-size:14px;font-weight:600;color:#222;">{greeting}</div>'
        f'<div style="font-size:12px;color:#666;margin-top:3px;">Student: {learner}</div>'
        f'</td>'
        f'<td width="4%">&nbsp;</td>'
        f'<td width="48%" valign="top"'
        f' style="background:#f4fbf7;padding:14px 16px;border-radius:4px;'
        f'border-top:3px solid {GREEN};">'
        f'<div style="font-size:10px;font-weight:700;color:{GREEN};letter-spacing:1.5px;'
        f'text-transform:uppercase;margin-bottom:8px;">Billed By</div>'
        f'<div style="font-size:14px;font-weight:600;color:#222;">{BRAND_NAME}</div>'
        f'<div style="font-size:12px;color:#666;margin-top:3px;">{BRAND_ADDRESS}</div>'
        f'<div style="font-size:12px;color:#666;">{BRAND_PHONE}</div>'
        f'</td></tr></table>'
        f'</td></tr>'
    )


def _session_line_item(row, accent):
    """One <tr> for a private-lesson invoice line."""
    lesson = row.get('lesson_name') or 'Private Lesson'
    instructor = _instructor_name(row)
    price_str = _money(row.get('price')) or 'â€”'
    if _has_schedule(row):
        date_str = _fmt_date(row.get('lesson_date'))
        time_str = _fmt_time(row.get('lesson_time'))
        meta = (f'{date_str}&nbsp;&nbsp;Â·&nbsp;&nbsp;'
                f'{time_str}&nbsp;&nbsp;Â·&nbsp;&nbsp;{instructor}')
    else:
        preferred = _preferred_schedule(row)
        meta = (f'Preferred: {preferred}' if preferred
                else f'Scheduled once instructor is assigned&nbsp;&nbsp;Â·&nbsp;&nbsp;{instructor}')
    return (
        f'<tr style="border-bottom:1px solid #f0f0f0;">'
        f'<td style="padding:14px 0;">'
        f'<div style="font-size:14px;font-weight:600;color:#1a1a1a;">{lesson}</div>'
        f'<div style="font-size:12px;color:#888;margin-top:4px;">{meta}</div>'
        f'</td>'
        f'<td align="right" style="padding:14px 0;font-size:14px;font-weight:600;'
        f'color:#1a1a1a;white-space:nowrap;vertical-align:top;">{price_str}</td>'
        f'</tr>'
    )


def _invoice_totals_trs(total, gc_amount):
    """<tr> blocks for subtotal, optional gift-card row, and bold total."""
    if total is None:
        return ''
    gc = float(gc_amount or 0)
    net = round(total - gc, 2) if gc > 0 else total
    gc_row = ''
    if gc > 0:
        gc_row = (
            f'<tr>'
            f'<td style="padding:7px 0;font-size:13px;color:#555;">Gift Card Credit</td>'
            f'<td align="right" style="padding:7px 0;font-size:13px;'
            f'color:#27ae60;font-weight:600;">({_money(gc)})</td>'
            f'</tr>'
        )
    return (
        f'<tr style="border-top:1px solid #e0e0e0;">'
        f'<td style="padding:10px 0 4px;font-size:13px;color:#999;">Subtotal</td>'
        f'<td align="right" style="padding:10px 0 4px;font-size:13px;color:#999;">{_money(total)}</td>'
        f'</tr>'
        f'{gc_row}'
        f'<tr style="border-top:2px solid #222;">'
        f'<td style="padding:12px 0;font-size:16px;font-weight:700;color:#1a1a1a;">Total</td>'
        f'<td align="right" style="padding:12px 0;font-size:16px;font-weight:700;color:#1a1a1a;">'
        f'{_money(net)}</td>'
        f'</tr>'
    )


def _email_line_items_row(line_trs, total, gc_amount):
    """Wraps session <tr>s in an invoice table with a header and totals."""
    totals = _invoice_totals_trs(total, gc_amount)
    return (
        f'<tr><td style="padding:0 40px 20px;">'
        f'<table width="100%" cellpadding="0" cellspacing="0">'
        f'<tr style="border-bottom:2px solid #e0e0e0;">'
        f'<td style="padding:8px 0 10px;font-size:11px;font-weight:700;color:#bbb;'
        f'text-transform:uppercase;letter-spacing:1px;">Description</td>'
        f'<td align="right" style="padding:8px 0 10px;font-size:11px;font-weight:700;'
        f'color:#bbb;text-transform:uppercase;letter-spacing:1px;">Amount</td>'
        f'</tr>'
        f'{line_trs}'
        f'{totals}'
        f'</table>'
        f'</td></tr>'
    )


def _email_notice_row(notice_html):
    if not notice_html:
        return ''
    return f'<tr><td style="padding:0 40px 20px;">{notice_html}</td></tr>'


def _email_important_row():
    return (
        f'<tr><td style="padding:0 40px 24px;border-top:1px solid #f0f0f0;">'
        f'<div style="font-size:15px;font-weight:700;color:#1a1a1a;margin-bottom:10px;">'
        f'Important &#8212; Please Note</div>'
        f'<div style="font-size:13px;color:#555;line-height:1.9;">'
        f'Thank you for registering with <strong>{BRAND_NAME}</strong>!<br>'
        f'<strong>Location:</strong>&nbsp;&nbsp;{BRAND_ADDRESS}<br>'
        f'<strong>Support:</strong>&nbsp;&nbsp;'
        f'<a href="mailto:{SUPPORT_EMAIL}" style="color:{GREEN};text-decoration:none;">'
        f'{SUPPORT_EMAIL}</a>&nbsp;|&nbsp;{BRAND_PHONE}'
        f'</div>'
        f'</td></tr>'
    )


def _email_footer_row():
    return (
        f'<tr><td style="background:#f9f9f9;padding:16px 40px 20px;border-top:1px solid #ebebeb;">'
        f'<table width="100%" cellpadding="0" cellspacing="0"><tr>'
        f'<td style="font-size:11px;color:#aaa;line-height:1.7;">'
        f'You\'re receiving this because you have an account with {BRAND_NAME}.<br>'
        f'This is an automated no-reply message &#8212; please do not reply to this email.<br>'
        f'Questions?&nbsp;<a href="mailto:{SUPPORT_EMAIL}" style="color:{GREEN};text-decoration:none;">'
        f'{SUPPORT_EMAIL}</a>'
        f'</td>'
        f'<td align="right" valign="top" style="font-size:11px;color:#aaa;">'
        f'<a href="{BRAND_URL}" style="color:{GREEN};text-decoration:none;font-weight:600;">'
        f'{BRAND_URL}</a>'
        f'</td>'
        f'</tr></table>'
        f'</td></tr>'
    )


# ===========================================================================
# Callout block (payment / refund notices â€” used by _notice_html)
# ===========================================================================

def _callout(title, msg, bg, bar):
    return (
        f'<div style="background:{bg};border-left:4px solid {bar};border-radius:4px;'
        f'padding:14px 16px;margin:0 0 8px 0;">'
        f'<div style="font-size:13px;font-weight:700;color:#1a1a1a;margin-bottom:4px;">{title}</div>'
        f'<div style="font-size:13px;color:#444;line-height:1.6;">{msg}</div>'
        f'</div>'
    )


def _notice_html(event, rows, gc_amount=0):
    """Payment-/refund-specific callout that varies by the chosen option.

    When part of the total was settled with a gift card (gc_amount), the
    callout splits it into the gift-card portion and the portion actually
    collected via payment_method -- mirrors _group_payment_card's breakdown
    for group lessons, so a parent who paid $50 by gift card and $250 by
    PayPal sees both amounts instead of just "$300.00 via PayPal".
    """
    if not rows:
        return ''
    method = rows[0].get('payment_method')
    status = (rows[0].get('payment_status') or '').strip().lower()
    total = _total_price(rows)
    amount = _money(total) if total is not None else None
    label = _payment_label(method)
    gc_amount = float(gc_amount or 0)

    if event in ('booked', 'paid'):
        if status == 'paid':
            if gc_amount > 0 and total is not None:
                remaining = round(total - gc_amount, 2)
                if remaining > 0:
                    breakdown = f"<strong>Gift Card:</strong> {_money(gc_amount)} and <strong>{label}:</strong> {_money(remaining)}"
                else:
                    breakdown = f"<strong>Gift Card:</strong> {_money(gc_amount)}"
                return _callout(
                    'Payment received',
                    f"Your payment{(' of ' + amount) if amount else ''} was received \u2014 {breakdown}. "
                    "You're all set \u2014 no further action is needed.",
                    '#ecfdf5', GREEN)
            return _callout(
                'Payment received',
                f"Your payment{(' of ' + amount) if amount else ''} via {label} was received. "
                "You're all set \u2014 no further action is needed.",
                '#ecfdf5', GREEN)
        # Pay Later / pending (booked only)
        if gc_amount > 0 and total is not None:
            remaining = round(total - gc_amount, 2)
            remaining_amount = _money(remaining) if remaining > 0 else None
            return _callout(
                'Payment due \u2014 Pay Later',
                f"<strong>Gift Card:</strong> {_money(gc_amount)} was already applied. You chose "
                f"<strong>Pay Later</strong> for the remaining balance"
                f"{(' of ' + remaining_amount) if remaining_amount else ''}. You can pay any time before "
                "the lesson \u2014 our team can send you a secure payment link, or you can pay in person.",
                '#fffbeb', '#f59e0b')
        return _callout(
            'Payment due \u2014 Pay Later',
            f"You chose <strong>Pay Later</strong>, so a balance{(' of ' + amount) if amount else ''} "
            "is still due. You can pay any time before the lesson \u2014 our team can send you a secure "
            "payment link, or you can pay in person.",
            '#fffbeb', '#f59e0b')

    if event == 'refunded':
        return _callout('Refund issued', _refund_message(method, amount, html=True, gc_amount=gc_amount, total=total),
                        '#eff6ff', CYAN)
    return ''


def _notice_text(event, rows, gc_amount=0):
    if not rows:
        return []
    method = rows[0].get('payment_method')
    status = (rows[0].get('payment_status') or '').strip().lower()
    total = _total_price(rows)
    amount = _money(total) if total is not None else None
    label = _payment_label(method)
    gc_amount = float(gc_amount or 0)
    if event in ('booked', 'paid'):
        if status == 'paid':
            if gc_amount > 0 and total is not None:
                remaining = round(total - gc_amount, 2)
                if remaining > 0:
                    breakdown = f"Gift Card: {_money(gc_amount)}, {label}: {_money(remaining)}"
                else:
                    breakdown = f"Gift Card: {_money(gc_amount)}"
                return [f"Payment received{(' of ' + amount) if amount else ''} ({breakdown}). You're all set.", '']
            return [f"Payment received{(' of ' + amount) if amount else ''} via {label}. You're all set.", '']
        if gc_amount > 0 and total is not None:
            remaining = round(total - gc_amount, 2)
            remaining_amount = _money(remaining) if remaining > 0 else None
            return [f"Gift Card: {_money(gc_amount)} already applied. Pay Later selected for the remaining balance"
                    f"{(' of ' + remaining_amount) if remaining_amount else ''}.", '']
        return [f"Pay Later selected \u2014 a balance{(' of ' + amount) if amount else ''} is due before the lesson.", '']
    if event == 'refunded':
        return [_refund_message(method, amount, html=False, gc_amount=gc_amount, total=total), '']
    return []


# ------------------------------------------------------------------
# Email content (event metadata + HTML template)
# ------------------------------------------------------------------
_EVENTS = {
    'booked': {
        'accent': GREEN,
        'emoji': '\U0001F389',  # party popper
        'badge': 'Lesson Confirmed',
        'subject': 'Your lesson is booked',
        'intro': "Great news! The following {plural} been booked and added to the schedule.",
    },
    'cancelled': {
        'accent': '#ef4444',
        'emoji': '\u26A0\uFE0F',  # warning
        'badge': 'Lesson Cancelled',
        'subject': 'A lesson has been cancelled',
        'intro': "The following {plural} been cancelled. If this wasn't expected, please reach out to us.",
    },
    'rescheduled': {
        'accent': CYAN,
        'emoji': '\U0001F501',  # repeat
        'badge': 'Lesson Rescheduled',
        'subject': 'Your lesson has been rescheduled',
        'intro': "The following {plural} been moved to a new time. Here are the updated details.",
    },
    'assigned': {
        'accent': CYAN,
        'emoji': '\U0001F468\u200D\U0001F3EB',  # teacher
        'badge': 'Instructor Assigned',
        'subject': 'An instructor has been assigned to your lesson',
        'intro': "An instructor has now been assigned to the following {noun}.",
    },
    'refunded': {
        'accent': CYAN,
        'emoji': '\U0001F4B3',  # credit card
        'badge': 'Refund Processed',
        'subject': 'Your refund has been processed',
        'intro': "We've processed a refund and cancelled the following {noun}.",
    },
    'paid': {
        'accent': GREEN,
        'emoji': '\u2705',  # check mark
        'badge': 'Payment Received',
        'subject': 'Thanks \u2014 we received your payment',
        'intro': "Thank you! Your payment has been received and the following {plural} been confirmed.",
    },
}

def _build_html(event, greeting, learner, rows, gc_amount=0):
    meta   = _EVENTS[event]
    accent = meta['accent']
    plural = 'lessons have' if len(rows) > 1 else 'lesson has'
    noun   = 'lessons'      if len(rows) > 1 else 'lesson'
    intro  = meta['intro'].format(plural=plural, noun=noun)

    ids        = [str(r.get('booking_id', '')) for r in rows if r.get('booking_id')]
    invoice_no = f"B{ids[0]}" if ids else ''
    invoice_date = _fmt_date_short()

    line_trs = ''.join(_session_line_item(r, accent) for r in rows)
    total    = _total_price(rows)
    notice   = _notice_html(event, rows, gc_amount)

    return (
        _email_open(meta['subject'])
        + _email_logo_row()
        + _email_badge_row(meta['emoji'], meta['badge'], accent, invoice_no, invoice_date)
        + _email_greeting_row(greeting, intro)
        + _email_billed_row(greeting, learner)
        + _email_line_items_row(line_trs, total, gc_amount)
        + _email_notice_row(notice)
        + _email_important_row()
        + _email_footer_row()
        + _EMAIL_CLOSE
    )


def _build_text(event, greeting, learner, rows, gc_amount=0):
    meta = _EVENTS[event]
    lines = [f"Hi {greeting},", '', f"{meta['badge']} - Student: {learner}", '']
    lines.extend(_notice_text(event, rows, gc_amount))
    for r in rows:
        lines.append(f"- {r.get('lesson_name') or 'Private Lesson'}")
        if _has_schedule(r):
            lines.append(f"  Date: {_fmt_date(r.get('lesson_date'))}")
            lines.append(f"  Time: {_fmt_time(r.get('lesson_time'))}")
        else:
            preferred = _preferred_schedule(r)
            if preferred:
                lines.append(f"  Preferred: {preferred}")
            lines.append("  Date/time confirmed once an instructor is assigned.")
        lines.append(f"  Instructor: {_instructor_name(r)}")
        lines.append('')
    lines.append('Please do not reply to this email â€” this mailbox is not monitored.')
    lines.append(f"Questions? Contact {SUPPORT_EMAIL}")
    lines.append(BRAND_NAME)
    return '\n'.join(lines)


# ------------------------------------------------------------------
# Public entry point
# ------------------------------------------------------------------
def send_lesson_email(event_type, booking_ids):
    """Fire-and-forget. Sends one grouped email for the given booking(s).

    event_type: 'booked' | 'cancelled' | 'rescheduled' | 'assigned'
    booking_ids: a single id or a list of ids (all for the same student).
    """
    try:
        if event_type not in _EVENTS:
            logging.warning(f'email_service: unknown event {event_type}')
            return
        if _connection_factory is None:
            logging.warning('email_service: not configured with a connection factory')
            return

        if not isinstance(booking_ids, (list, tuple, set)):
            booking_ids = [booking_ids]
        booking_ids = [b for b in booking_ids if b is not None]
        if not booking_ids:
            return

        connection = _connection_factory()
        if not connection:
            return
        cursor = connection.cursor(dictionary=True)
        try:
            if not notifications_enabled(cursor):
                logging.info('email_service: notifications disabled; skipping')
                return

            rows = _fetch_bookings(cursor, list(booking_ids))
            if not rows:
                return

            gc_amount = _gift_card_amount_for_bookings(cursor, list(booking_ids))

            recipient, greeting, learner = _resolve_recipient(rows[0])
            if not recipient or '@' not in recipient:
                logging.warning('email_service: no valid recipient; skipping')
                return

            subject = _EVENTS[event_type]['subject']
            html_body = _build_html(event_type, greeting, learner, rows, gc_amount)
            text_body = _build_text(event_type, greeting, learner, rows, gc_amount)
        finally:
            cursor.close()
            connection.close()

        client = _get_ses_client()
        if client is None:
            return

        kwargs = {
            'Source': SES_SENDER,
            'Destination': {'ToAddresses': [recipient]},
            'Message': {
                'Subject': {'Data': subject, 'Charset': 'UTF-8'},
                'Body': {
                    'Html': {'Data': html_body, 'Charset': 'UTF-8'},
                    'Text': {'Data': text_body, 'Charset': 'UTF-8'},
                },
            },
        }
        if SES_CONFIG_SET:
            kwargs['ConfigurationSetName'] = SES_CONFIG_SET

        resp = client.send_email(**kwargs)
        logging.info(
            f"email_service: sent '{event_type}' to {recipient} "
            f"(MessageId={resp.get('MessageId')})"
        )
    except (BotoCoreError, ClientError) as e:
        logging.error(f'email_service: SES send failed: {e}')
    except Exception as e:
        logging.error(f'email_service: unexpected error: {e}')


# ------------------------------------------------------------------
# Account lifecycle emails (registration / activation)
# ------------------------------------------------------------------
_ACCOUNT_EVENTS = {
    'account_registered': {
        'emoji': 'ðŸ“', 'accent': CYAN,
        'badge': 'Registration Received',
        'subject': 'We received your registration',
    },
    'account_activated': {
        'emoji': 'âœ…', 'accent': GREEN,
        'badge': 'Account Activated',
        'subject': 'Your account is now active',
    },
}


def _account_content(event_type, first_name, user_type):
    """Return (greeting, lead, body, cta) for an account email."""
    is_staff = (user_type or '').lower() == 'staff'
    greeting = (first_name or '').strip() or 'there'
    if event_type == 'account_registered':
        lead = f"Thanks for registering with {BRAND_NAME}!"
        body = (
            "Your account has been created and is now pending review by our team. "
            "Activation usually takes 2&ndash;3 business days. We'll email you again "
            "as soon as your account is active &mdash; no action is needed from you right now."
        )
        cta = None
    else:  # account_activated
        lead = "Great news &mdash; your account is now active!"
        if is_staff:
            body = "You can now sign in to access your staff dashboard and get started."
        else:
            body = (
                "You can now sign in to book lessons, add your children as dependents, "
                "and manage your family's enrollments."
            )
        cta = ('Sign In', _login_url())
    return greeting, lead, body, cta


def _build_account_html(event_type, greeting, lead, body, cta):
    meta   = _ACCOUNT_EVENTS[event_type]
    accent = meta['accent']

    body_row = (
        f'<tr><td style="padding:0 40px 20px;">'
        f'<div style="font-size:14px;color:#555;line-height:1.7;">{body}</div>'
        f'</td></tr>'
    )
    cta_row = ''
    if cta:
        label, url = cta
        cta_row = (
            f'<tr><td style="padding:0 40px 24px;">'
            f'<a href="{url}" style="display:inline-block;background:{accent};color:#ffffff;'
            f'font-size:14px;font-weight:700;text-decoration:none;padding:13px 28px;'
            f'border-radius:4px;">{label}</a>'
            f'<div style="margin-top:12px;font-size:13px;color:#888;">'
            f'On an iPhone? <a href="{APP_STORE_URL}" style="color:{GREEN};text-decoration:none;'
            f'font-weight:600;">Download the SJIC Lab app</a>.</div>'
            f'</td></tr>'
        )

    return (
        _email_open(meta['subject'])
        + _email_logo_row()
        + _email_badge_row(meta['emoji'], meta['badge'], accent)
        + _email_greeting_row(greeting, lead)
        + body_row
        + cta_row
        + _email_important_row()
        + _email_footer_row()
        + _EMAIL_CLOSE
    )


def _strip_entities(text):
    return (text.replace('&ndash;', '-').replace('&mdash;', '-')
                .replace('&amp;', '&'))


def _build_account_text(greeting, lead, body, cta):
    lines = [f"Hi {greeting},", '', _strip_entities(lead), '', _strip_entities(body), '']
    if cta:
        label, url = cta
        lines.append(f"{label}: {url}")
        lines.append(f"On an iPhone? Download the SJIC Lab app: {APP_STORE_URL}")
        lines.append('')
    lines.append('Please do not reply to this email â€” this mailbox is not monitored.')
    lines.append(f"Questions? Contact {SUPPORT_EMAIL}")
    lines.append(BRAND_NAME)
    return '\n'.join(lines)


def send_account_email(event_type, to_email, first_name=None, user_type=None):
    """Fire-and-forget account lifecycle email.

    event_type: 'account_registered' | 'account_activated'
    to_email:   recipient email address
    """
    try:
        if event_type not in _ACCOUNT_EVENTS:
            logging.warning(f'email_service: unknown account event {event_type}')
            return
        if not to_email or '@' not in to_email:
            logging.warning('email_service: no valid recipient for account email; skipping')
            return

        # Respect the global admin email toggle when a DB connection is available.
        if _connection_factory is not None:
            try:
                connection = _connection_factory()
                if connection:
                    cur = connection.cursor(dictionary=True)
                    try:
                        if not notifications_enabled(cur):
                            logging.info('email_service: notifications disabled; skipping account email')
                            return
                    finally:
                        cur.close()
                        connection.close()
            except Exception as e:
                logging.warning(f'email_service: toggle check failed, continuing: {e}')

        greeting, lead, body, cta = _account_content(event_type, first_name, user_type)
        subject = _ACCOUNT_EVENTS[event_type]['subject']
        html_body = _build_account_html(event_type, greeting, lead, body, cta)
        text_body = _build_account_text(greeting, lead, body, cta)

        client = _get_ses_client()
        if client is None:
            return

        kwargs = {
            'Source': SES_SENDER,
            'Destination': {'ToAddresses': [to_email]},
            'Message': {
                'Subject': {'Data': subject, 'Charset': 'UTF-8'},
                'Body': {
                    'Html': {'Data': html_body, 'Charset': 'UTF-8'},
                    'Text': {'Data': text_body, 'Charset': 'UTF-8'},
                },
            },
        }
        if SES_CONFIG_SET:
            kwargs['ConfigurationSetName'] = SES_CONFIG_SET

        resp = client.send_email(**kwargs)
        logging.info(
            f"email_service: sent '{event_type}' to {to_email} "
            f"(MessageId={resp.get('MessageId')})"
        )
    except (BotoCoreError, ClientError) as e:
        logging.error(f'email_service: SES account send failed: {e}')
    except Exception as e:
        logging.error(f'email_service: unexpected account error: {e}')


# ==================================================================
# PAYMENT INVOICES (ad-hoc, admin-issued) â€” entirely new, isolated
# section. Mirrors the account-email shape (toggle check, branded
# HTML/text builders, simple Html/Text SES payload) but for a single
# ad-hoc invoice rather than an account lifecycle event.
# ==================================================================

_INVOICE_EVENT = {
    'emoji': '\U0001F9FE',
    'accent': CYAN,
    'badge': 'Payment Invoice',
    'subject': f'Payment Requested - {BRAND_NAME}',
}


def _build_invoice_html(greeting, student_name, reason_label, amount, payment_link):
    meta       = _INVOICE_EVENT
    accent     = meta['accent']
    amount_str = _money(amount) or f"${float(amount or 0):.2f}"
    qr_url     = f"https://api.qrserver.com/v1/create-qr-code/?size=200x200&data={quote(payment_link, safe='')}"

    billed_row = (
        f'<tr><td style="padding:0 40px 20px;">'
        f'<table width="100%" cellpadding="0" cellspacing="0"><tr>'
        f'<td width="48%" valign="top"'
        f' style="background:#f4fbf7;padding:14px 16px;border-radius:4px;border-top:3px solid {GREEN};">'
        f'<div style="font-size:10px;font-weight:700;color:{GREEN};letter-spacing:1.5px;'
        f'text-transform:uppercase;margin-bottom:8px;">Billed To</div>'
        f'<div style="font-size:14px;font-weight:600;color:#222;">{greeting}</div>'
        f'<div style="font-size:12px;color:#666;margin-top:3px;">Student: {student_name}</div>'
        f'</td>'
        f'<td width="4%">&nbsp;</td>'
        f'<td width="48%" valign="top"'
        f' style="background:#f4fbf7;padding:14px 16px;border-radius:4px;border-top:3px solid {GREEN};">'
        f'<div style="font-size:10px;font-weight:700;color:{GREEN};letter-spacing:1.5px;'
        f'text-transform:uppercase;margin-bottom:8px;">Billed By</div>'
        f'<div style="font-size:14px;font-weight:600;color:#222;">{BRAND_NAME}</div>'
        f'<div style="font-size:12px;color:#666;margin-top:3px;">{BRAND_ADDRESS}</div>'
        f'<div style="font-size:12px;color:#666;">{BRAND_PHONE}</div>'
        f'</td></tr></table>'
        f'</td></tr>'
    )

    items_row = (
        f'<tr><td style="padding:0 40px 20px;">'
        f'<table width="100%" cellpadding="0" cellspacing="0">'
        f'<tr style="border-bottom:2px solid #e0e0e0;">'
        f'<td style="padding:8px 0 10px;font-size:11px;font-weight:700;color:#bbb;'
        f'text-transform:uppercase;letter-spacing:1px;">Description</td>'
        f'<td align="right" style="padding:8px 0 10px;font-size:11px;font-weight:700;'
        f'color:#bbb;text-transform:uppercase;letter-spacing:1px;">Amount Due</td>'
        f'</tr>'
        f'<tr style="border-bottom:1px solid #f0f0f0;">'
        f'<td style="padding:14px 0;">'
        f'<div style="font-size:14px;font-weight:600;color:#1a1a1a;">{reason_label}</div>'
        f'<div style="font-size:12px;color:#888;margin-top:4px;">Student: {student_name}</div>'
        f'</td>'
        f'<td align="right" style="padding:14px 0;font-size:14px;font-weight:600;'
        f'color:#1a1a1a;white-space:nowrap;vertical-align:top;">{amount_str}</td>'
        f'</tr>'
        f'<tr style="border-top:2px solid #222;">'
        f'<td style="padding:12px 0;font-size:16px;font-weight:700;color:#1a1a1a;">Total Due</td>'
        f'<td align="right" style="padding:12px 0;font-size:16px;font-weight:700;'
        f'color:#1a1a1a;">{amount_str}</td>'
        f'</tr>'
        f'</table>'
        f'</td></tr>'
    )

    cta_row = (
        f'<tr><td style="padding:0 40px 28px;text-align:center;">'
        f'<a href="{payment_link}"'
        f' style="display:inline-block;background:{GREEN};color:#ffffff;'
        f'font-size:14px;font-weight:700;text-decoration:none;padding:13px 32px;'
        f'border-radius:4px;">Pay Now via PayPal</a>'
        f'<div style="margin-top:20px;">'
        f'<img src="{qr_url}" alt="Scan to pay" width="150" height="150"'
        f' style="display:block;margin:0 auto;border:1px solid #e0e0e0;border-radius:4px;">'
        f'<div style="margin-top:6px;font-size:12px;color:#aaa;">Or scan to pay with your phone</div>'
        f'</div>'
        f'</td></tr>'
    )

    intro = (f'{BRAND_NAME} has issued a payment request. '
             f'Please review the details below and complete payment at your convenience.')

    return (
        _email_open(meta['subject'])
        + _email_logo_row()
        + _email_badge_row(meta['emoji'], meta['badge'], accent, invoice_date=_fmt_date_short())
        + _email_greeting_row(greeting, intro)
        + billed_row
        + items_row
        + cta_row
        + _email_footer_row()
        + _EMAIL_CLOSE
    )


def _build_invoice_text(greeting, student_name, reason_label, amount, payment_link):
    amount_str = _money(amount) or f"${float(amount or 0):.2f}"
    return '\n'.join([
        f"Hi {greeting},",
        '',
        f"{BRAND_NAME} has issued a payment invoice.",
        '',
        f"Student: {student_name}",
        f"Reason: {reason_label}",
        f"Amount Due: {amount_str}",
        '',
        f"Pay now via PayPal: {payment_link}",
        '',
        'Please do not reply to this email â€” this mailbox is not monitored.',
        f"Questions? Contact {SUPPORT_EMAIL}",
        '',
        BRAND_NAME,
    ])


def send_payment_invoice_email(to_email, first_name, student_name, reason_label, amount, payment_link):
    """Fire-and-forget ad-hoc payment invoice email (PayPal link + QR code)."""
    try:
        if not to_email or '@' not in to_email:
            logging.warning('email_service: no valid recipient for payment invoice email; skipping')
            return

        if _connection_factory is not None:
            try:
                connection = _connection_factory()
                if connection:
                    cur = connection.cursor(dictionary=True)
                    try:
                        if not notifications_enabled(cur):
                            logging.info('email_service: notifications disabled; skipping payment invoice email')
                            return
                    finally:
                        cur.close()
                        connection.close()
            except Exception as e:
                logging.warning(f'email_service: toggle check failed, continuing: {e}')

        greeting = (first_name or '').strip() or 'there'
        subject = _INVOICE_EVENT['subject']
        html_body = _build_invoice_html(greeting, student_name, reason_label, amount, payment_link)
        text_body = _build_invoice_text(greeting, student_name, reason_label, amount, payment_link)

        client = _get_ses_client()
        if client is None:
            return

        kwargs = {
            'Source': SES_SENDER,
            'Destination': {'ToAddresses': [to_email]},
            'Message': {
                'Subject': {'Data': subject, 'Charset': 'UTF-8'},
                'Body': {
                    'Html': {'Data': html_body, 'Charset': 'UTF-8'},
                    'Text': {'Data': text_body, 'Charset': 'UTF-8'},
                },
            },
        }
        if SES_CONFIG_SET:
            kwargs['ConfigurationSetName'] = SES_CONFIG_SET

        resp = client.send_email(**kwargs)
        logging.info(
            f"email_service: sent payment invoice email to {to_email} "
            f"(MessageId={resp.get('MessageId')})"
        )
    except (BotoCoreError, ClientError) as e:
        logging.error(f'email_service: SES payment invoice send failed: {e}')
    except Exception as e:
        logging.error(f'email_service: unexpected payment invoice error: {e}')


_INVOICE_PAID_EVENT = {
    'emoji': 'âœ…',  # check mark
    'accent': GREEN,
    'badge': 'Payment Received',
    'subject': f'Payment Received - {BRAND_NAME}',
}


def _build_invoice_paid_html(greeting, student_name, reason_label, amount, paid_at):
    meta       = _INVOICE_PAID_EVENT
    accent     = meta['accent']
    amount_str = _money(amount) or f"${float(amount or 0):.2f}"

    notice_row = (
        f'<tr><td style="padding:0 40px 20px;">'
        f'<div style="background:#f4fbf7;border-left:4px solid {GREEN};border-radius:4px;'
        f'padding:14px 16px;">'
        f'<div style="font-size:13px;font-weight:700;color:#1a1a1a;margin-bottom:3px;">'
        f'&#10003;&nbsp; Payment Received</div>'
        f'<div style="font-size:13px;color:#444;line-height:1.6;">'
        f'We\'ve received your payment. Here\'s a receipt for your records.</div>'
        f'</div>'
        f'</td></tr>'
    )

    items_row = (
        f'<tr><td style="padding:0 40px 20px;">'
        f'<table width="100%" cellpadding="0" cellspacing="0">'
        f'<tr style="border-bottom:2px solid #e0e0e0;">'
        f'<td style="padding:8px 0 10px;font-size:11px;font-weight:700;color:#bbb;'
        f'text-transform:uppercase;letter-spacing:1px;">Description</td>'
        f'<td align="right" style="padding:8px 0 10px;font-size:11px;font-weight:700;'
        f'color:#bbb;text-transform:uppercase;letter-spacing:1px;">Amount Paid</td>'
        f'</tr>'
        f'<tr style="border-bottom:1px solid #f0f0f0;">'
        f'<td style="padding:14px 0;">'
        f'<div style="font-size:14px;font-weight:600;color:#1a1a1a;">{reason_label}</div>'
        f'<div style="font-size:12px;color:#888;margin-top:4px;">'
        f'Student: {student_name}&nbsp;&nbsp;Â·&nbsp;&nbsp;Paid on: {paid_at}</div>'
        f'</td>'
        f'<td align="right" style="padding:14px 0;font-size:14px;font-weight:600;'
        f'color:#1a1a1a;white-space:nowrap;vertical-align:top;">{amount_str}</td>'
        f'</tr>'
        f'<tr style="border-top:2px solid #222;">'
        f'<td style="padding:12px 0;font-size:16px;font-weight:700;color:#1a1a1a;">Total Paid</td>'
        f'<td align="right" style="padding:12px 0;font-size:16px;font-weight:700;'
        f'color:#1a1a1a;">{amount_str}</td>'
        f'</tr>'
        f'</table>'
        f'</td></tr>'
    )

    return (
        _email_open(meta['subject'])
        + _email_logo_row()
        + _email_badge_row(meta['emoji'], meta['badge'], accent, invoice_date=_fmt_date_short())
        + _email_greeting_row(greeting, 'Thank you â€” we\'ve received your payment.')
        + notice_row
        + items_row
        + _email_footer_row()
        + _EMAIL_CLOSE
    )


def _build_invoice_paid_text(greeting, student_name, reason_label, amount, paid_at):
    amount_str = _money(amount) or f"${float(amount or 0):.2f}"
    return '\n'.join([
        f"Hi {greeting},",
        '',
        f"Thank you! {BRAND_NAME} has received your payment.",
        '',
        f"Student: {student_name}",
        f"Reason: {reason_label}",
        f"Amount Paid: {amount_str}",
        f"Paid On: {paid_at}",
        '',
        'Please do not reply to this email â€” this mailbox is not monitored.',
        f"Questions? Contact {SUPPORT_EMAIL}",
        '',
        BRAND_NAME,
    ])


def send_payment_invoice_paid_email(to_email, first_name, student_name, reason_label, amount, paid_at):
    """Fire-and-forget 'Payment Received' receipt email for an ad-hoc invoice."""
    try:
        if not to_email or '@' not in to_email:
            logging.warning('email_service: no valid recipient for payment invoice paid email; skipping')
            return

        if _connection_factory is not None:
            try:
                connection = _connection_factory()
                if connection:
                    cur = connection.cursor(dictionary=True)
                    try:
                        if not notifications_enabled(cur):
                            logging.info('email_service: notifications disabled; skipping payment invoice paid email')
                            return
                    finally:
                        cur.close()
                        connection.close()
            except Exception as e:
                logging.warning(f'email_service: toggle check failed, continuing: {e}')

        greeting = (first_name or '').strip() or 'there'
        subject = _INVOICE_PAID_EVENT['subject']
        html_body = _build_invoice_paid_html(greeting, student_name, reason_label, amount, paid_at)
        text_body = _build_invoice_paid_text(greeting, student_name, reason_label, amount, paid_at)

        client = _get_ses_client()
        if client is None:
            return

        kwargs = {
            'Source': SES_SENDER,
            'Destination': {'ToAddresses': [to_email]},
            'Message': {
                'Subject': {'Data': subject, 'Charset': 'UTF-8'},
                'Body': {
                    'Html': {'Data': html_body, 'Charset': 'UTF-8'},
                    'Text': {'Data': text_body, 'Charset': 'UTF-8'},
                },
            },
        }
        if SES_CONFIG_SET:
            kwargs['ConfigurationSetName'] = SES_CONFIG_SET

        resp = client.send_email(**kwargs)
        logging.info(
            f"email_service: sent payment invoice paid email to {to_email} "
            f"(MessageId={resp.get('MessageId')})"
        )
    except (BotoCoreError, ClientError) as e:
        logging.error(f'email_service: SES payment invoice paid send failed: {e}')
    except Exception as e:
        logging.error(f'email_service: unexpected payment invoice paid error: {e}')


# ==================================================================
# GROUP LESSONS â€” Phase 1, Stage 4 (entirely new, isolated section)
#
# Mirrors the *shape* of the private-lesson notification functions above
# (toggle check, recipient resolution, branded HTML/text builders) but
# reads exclusively from group_* tables via its own query, and is the
# only code in this file that sends raw MIME email (so it can attach the
# generated .ics calendar invite â€” send_email/_EVENTS above are untouched
# and keep using the simple Html/Text SES payload).
# ==================================================================

_GROUP_EVENTS = {
    'group_enrollment_confirmed': {
        'accent': GREEN,
        'emoji': '\U0001F389',  # party popper
        'badge': 'Enrollment Confirmed',
        'subject': "You're enrolled! Group class confirmed",
        'intro': "Great news â€” the following group class enrollment is confirmed. "
                 "A calendar invite for every session is attached so you never miss one.",
    },
    'group_class_changed': {
        'accent': CYAN,
        'emoji': '\U0001F501',  # repeat
        'badge': 'Class Updated',
        'subject': 'Your group class schedule or instructor has changed',
        'intro': "Something about this group class has changed â€” please review the "
                 "updated details below. An updated calendar invite is attached.",
    },
    'group_lesson_refunded': {
        'accent': CYAN,
        'emoji': '\U0001F4B3',  # credit card
        'badge': 'Refund Processed',
        'subject': 'Your group class refund has been processed',
        'intro': "We've processed a refund and removed the following enrollment from the class roster.",
    },
    'group_placeholder_assigned': {
        'accent': CYAN,
        'emoji': '\U0001F468â€\U0001F3EB',  # teacher
        'badge': 'Instructor Assigned',
        'subject': 'An instructor has been assigned to your group class',
        'intro': "An instructor has now been assigned to the following group class. "
                 "An updated calendar invite is attached.",
    },
    'group_session_instructor_changed': {
        'accent': CYAN,
        'emoji': '\U0001F504',  # counterclockwise arrows (substitute swap)
        'badge': 'Substitute Instructor',
        'subject': 'A substitute instructor has been assigned for an upcoming session',
        'intro': "Heads up â€” the instructor for one of your upcoming group class "
                 "sessions has changed. The rest of your class schedule is unaffected.",
    },
    'group_session_cancelled': {
        'accent': '#ef4444',
        'emoji': '\U0001F6AB',  # no entry
        'badge': 'Session Cancelled',
        'subject': 'A group class session has been cancelled',
        'intro': "Heads up â€” one of your upcoming group class sessions has been "
                 "cancelled. Details (and any makeup session) are below; the rest "
                 "of your class schedule is unaffected.",
    },
    'group_class_deleted_refund': {
        'accent': '#ef4444',
        'emoji': '\U0001F6AB',  # no entry
        'badge': 'Class Cancelled & Refunded',
        'subject': 'Your group class has been cancelled and your payment refunded',
        'intro': "We're sorry â€” this group class has been cancelled and your "
                 "enrollment has been removed from the roster. Any payment on "
                 "file for it has been refunded.",
    },
    'group_lesson_paid': {
        'accent': GREEN,
        'emoji': 'âœ…',  # check mark
        'badge': 'Payment Received',
        'subject': "Thanks â€” we received your group class payment",
        'intro': "Thank you! We've received your payment for the following "
                 "group class. You're all set â€” no further action is needed.",
    },
    'group_enrollment_dropped': {
        'accent': '#f59e0b',
        'emoji': '\U0001F4DD',  # memo
        'badge': 'Removed from Class',
        'subject': 'Update to your group class enrollment',
        'intro': "This is a notice that the following enrollment has been "
                 "removed from the class roster. If you have any questions, "
                 "including about your payment or refund status, please "
                 "contact us.",
    },
    'group_enrollment_waitlisted': {
        'accent': '#FF9800',
        'emoji': 'â³',  # hourglass with flowing sand
        'badge': 'Added to Waitlist',
        'subject': "You're on the waitlist for this group class",
        'intro': "This group class is currently full, so the following "
                 "enrollment has been placed on the waitlist. We'll email "
                 "you as soon as a seat opens up and your spot is confirmed.",
    },
}


def _fetch_group_enrollments(cursor, enrollment_ids):
    placeholders = ','.join(['%s'] * len(enrollment_ids))
    cursor.execute(f"""
        SELECT
            gce.enrollment_id, gce.class_id, gce.student_id, gce.dependent_id, gce.status,
            u.email                                AS student_email,
            u.communication_email                  AS student_comm_email,
            CONCAT(u.firstname, ' ', u.lastname)   AS account_holder_name,
            sd.first_name                          AS dep_first,
            sd.last_name                           AS dep_last,
            pu.email                               AS parent_email,
            pu.communication_email                 AS parent_comm_email,
            CONCAT(pu.firstname, ' ', pu.lastname) AS parent_name,
            gc.name                                AS class_name,
            gc.day_of_week, gc.start_time, gc.session_duration_minutes,
            gc.total_sessions, gc.start_date, gc.end_date, gc.price,
            lt.name                                AS subject_name,
            i.first_name                           AS instr_first,
            i.last_name                            AS instr_last,
            gs.name                                AS season_name,
            gp.price_paid                          AS purchase_price_paid,
            gp.payment_method                      AS purchase_payment_method,
            gp.gift_card_redeemed_amount           AS purchase_gift_card_redeemed_amount
        FROM group_class_enrollments gce
        JOIN group_classes gc            ON gc.class_id = gce.class_id
        JOIN Users u                     ON gce.student_id = u.users_id
        JOIN group_seasons gs            ON gs.season_id = gc.season_id
        LEFT JOIN student_dependents sd  ON gce.dependent_id = sd.dependent_id
        LEFT JOIN Users pu               ON sd.parent_users_id = pu.users_id
        LEFT JOIN lesson_types lt        ON gc.type_id = lt.type_id
        LEFT JOIN instructors i          ON gc.instructor_id = i.instructor_id
        LEFT JOIN group_lesson_package_purchases gp ON gp.purchase_id = gce.package_purchase_id
        WHERE gce.enrollment_id IN ({placeholders})
        ORDER BY gc.start_date, gc.start_time
    """, tuple(enrollment_ids))
    return cursor.fetchall()


def _fetch_group_class_sessions(cursor, class_id):
    cursor.execute("""
        SELECT session_number, session_date, start_time, end_time, status
        FROM group_class_sessions
        WHERE class_id = %s
        ORDER BY session_number
    """, (class_id,))
    return cursor.fetchall()


def _fetch_group_session_for_notice(cursor, session_id):
    """Session + its effective instructor (override if set, else the class's
    lead instructor) â€” used only by group_session_instructor_changed, kept
    separate from _fetch_group_class_sessions (calendar .ics builder)."""
    cursor.execute("""
        SELECT gcs.session_id, gcs.session_number, gcs.session_date,
               gcs.start_time, gcs.end_time,
               COALESCE(si.first_name, ci.first_name) AS instr_first,
               COALESCE(si.last_name, ci.last_name)   AS instr_last
        FROM group_class_sessions gcs
        JOIN group_classes gc      ON gc.class_id = gcs.class_id
        LEFT JOIN instructors si   ON gcs.instructor_id = si.instructor_id
        LEFT JOIN instructors ci   ON gc.instructor_id = ci.instructor_id
        WHERE gcs.session_id = %s
    """, (session_id,))
    return cursor.fetchone()


def _fetch_group_session_cancellation_for_notice(cursor, session_id):
    """Cancelled session + its linked makeup session, if any (via
    reschedule_to_session_id) â€” used only by group_session_cancelled, kept
    separate from _fetch_group_session_for_notice (substitute-instructor
    notice) since the fields needed differ."""
    cursor.execute("""
        SELECT gcs.session_id, gcs.session_number, gcs.session_date,
               gcs.start_time, gcs.end_time, gcs.cancellation_reason,
               mk.session_id     AS makeup_session_id,
               mk.session_number AS makeup_session_number,
               mk.session_date   AS makeup_session_date,
               mk.start_time     AS makeup_start_time
        FROM group_class_sessions gcs
        LEFT JOIN group_class_sessions mk ON mk.session_id = gcs.reschedule_to_session_id
        WHERE gcs.session_id = %s
    """, (session_id,))
    return cursor.fetchone()


def _group_session_cancelled_card(row, session_row, accent):
    date_str = _fmt_date(session_row.get('session_date'))
    time_str = _fmt_time(session_row.get('start_time'))
    reason = (session_row.get('cancellation_reason') or '').strip() or 'No reason provided'
    makeup_line = ''
    if session_row.get('makeup_session_id'):
        makeup_date = _fmt_date(session_row.get('makeup_session_date'))
        makeup_time = _fmt_time(session_row.get('makeup_start_time'))
        makeup_line = (f"<br><strong>Makeup session:</strong> #{session_row.get('makeup_session_number')} "
                       f"on {makeup_date} at {makeup_time}")
    return f"""
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
           style="margin:0 0 14px 0;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <tr><td style="padding:14px 16px;border-left:4px solid {accent};">
        <div style="font-size:15px;font-weight:700;color:{SLATE};">{row.get('class_name') or 'Group Lesson'}</div>
        <div style="margin-top:4px;font-size:13px;color:{MUTED};">{row.get('subject_name') or ''} &middot; {row.get('season_name') or ''}</div>
        <div style="margin-top:10px;font-size:13px;color:{SLATE};line-height:1.7;">
          <strong>Cancelled session #{session_row.get('session_number')}:</strong> {date_str} at {time_str}<br>
          <strong>Reason:</strong> {reason}{makeup_line}
        </div>
      </td></tr>
    </table>"""


def _group_session_card(row, session_row, accent):
    date_str = _fmt_date(session_row.get('session_date'))
    time_str = _fmt_time(session_row.get('start_time'))
    instructor = _group_instructor_name(session_row)
    return f"""
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
           style="margin:0 0 14px 0;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <tr><td style="padding:14px 16px;border-left:4px solid {accent};">
        <div style="font-size:15px;font-weight:700;color:{SLATE};">{row.get('class_name') or 'Group Lesson'}</div>
        <div style="margin-top:4px;font-size:13px;color:{MUTED};">{row.get('subject_name') or ''} &middot; {row.get('season_name') or ''}</div>
        <div style="margin-top:10px;font-size:13px;color:{SLATE};line-height:1.7;">
          <strong>Session #{session_row.get('session_number')}:</strong> {date_str} at {time_str}<br>
          <strong>New instructor:</strong> {instructor}
        </div>
      </td></tr>
    </table>"""


def _resolve_group_recipient(row):
    """Same dependent-vs-self recipient rule as private lessons, applied to
    a group_class_enrollments row shape (kept separate from
    _resolve_recipient because the source columns/aliases differ)."""
    def pick(comm, login):
        comm = (comm or '').strip()
        return comm if comm else (login or '').strip()

    if row.get('dependent_id'):
        email = pick(row.get('parent_comm_email'), row.get('parent_email'))
        greeting = (row.get('parent_name') or 'there').strip()
        learner = f"{(row.get('dep_first') or '').strip()} {(row.get('dep_last') or '').strip()}".strip() or 'your child'
        return email, greeting, learner

    email = pick(row.get('student_comm_email'), row.get('student_email'))
    account_name = (row.get('account_holder_name') or '').strip()
    return email, (account_name or 'there'), (account_name or 'you')


def _group_instructor_name(row):
    name = f"{(row.get('instr_first') or '').strip()} {(row.get('instr_last') or '').strip()}".strip()
    return name or 'To be assigned'


def _group_schedule_line(row):
    day = row.get('day_of_week') or 'TBD'
    time_str = _fmt_time(row.get('start_time'))
    return f"{day}s at {time_str}"


def _group_class_card(row, accent):
    """Invoice-style table row for a group class (class details + total)."""
    schedule   = _group_schedule_line(row)
    start      = _fmt_date(row.get('start_date'))
    end        = _fmt_date(row.get('end_date'))
    instructor = _group_instructor_name(row)
    price      = _money(row.get('price')) or 'â€”'
    sessions   = row.get('total_sessions') or 10
    class_name = row.get('class_name') or 'Group Lesson'
    subject    = row.get('subject_name') or ''
    season     = row.get('season_name') or ''
    return (
        f'<tr><td style="padding:0 40px 20px;">'
        f'<table width="100%" cellpadding="0" cellspacing="0">'
        f'<tr style="border-bottom:2px solid #e0e0e0;">'
        f'<td style="padding:8px 0 10px;font-size:11px;font-weight:700;color:#bbb;'
        f'text-transform:uppercase;letter-spacing:1px;">Class Details</td>'
        f'<td align="right" style="padding:8px 0 10px;font-size:11px;font-weight:700;'
        f'color:#bbb;text-transform:uppercase;letter-spacing:1px;">Package</td>'
        f'</tr>'
        f'<tr style="border-bottom:1px solid #f0f0f0;">'
        f'<td style="padding:14px 0;">'
        f'<div style="font-size:14px;font-weight:600;color:#1a1a1a;">{class_name}</div>'
        f'<div style="font-size:12px;color:#888;margin-top:6px;line-height:1.9;">'
        f'{subject}&nbsp;Â·&nbsp;{season}<br>'
        f'Schedule:&nbsp;{schedule}<br>'
        f'Sessions:&nbsp;{sessions} classes,&nbsp;{start}&nbsp;&ndash;&nbsp;{end}<br>'
        f'Instructor:&nbsp;{instructor}'
        f'</div>'
        f'</td>'
        f'<td align="right" style="padding:14px 0;font-size:14px;font-weight:600;'
        f'color:#1a1a1a;white-space:nowrap;vertical-align:top;">{price}</td>'
        f'</tr>'
        f'<tr style="border-top:2px solid #222;">'
        f'<td style="padding:12px 0;font-size:16px;font-weight:700;color:#1a1a1a;">Total</td>'
        f'<td align="right" style="padding:12px 0;font-size:16px;font-weight:700;'
        f'color:#1a1a1a;">{price}</td>'
        f'</tr>'
        f'</table>'
        f'</td></tr>'
    )


def _group_payment_card(row, accent):
    """Payment receipt rows appended after the class card for group_lesson_paid."""
    price_paid = row.get('purchase_price_paid')
    amount     = _money(price_paid) if price_paid is not None else (_money(row.get('price')) or 'See receipt')
    gc_amount  = float(row.get('purchase_gift_card_redeemed_amount') or 0)
    method     = _payment_label(row.get('purchase_payment_method'))

    lines = [f'<strong>Amount paid:</strong> {amount}']
    if gc_amount > 0 and price_paid is not None:
        remaining = round(float(price_paid) - gc_amount, 2)
        lines.append(f'<strong>Gift Card:</strong> {_money(gc_amount)}')
        if remaining > 0:
            lines.append(f'<strong>{method}:</strong> {_money(remaining)}')
    else:
        lines.append(f'<strong>Payment method:</strong> {method}')

    return (
        f'<tr><td style="padding:0 40px 20px;">'
        f'<div style="background:#f4fbf7;border-left:4px solid {GREEN};border-radius:4px;'
        f'padding:14px 16px;">'
        f'<div style="font-size:13px;font-weight:700;color:#1a1a1a;margin-bottom:4px;">'
        f'&#10003;&nbsp; Payment Received</div>'
        f'<div style="font-size:13px;color:#444;line-height:1.7;">{"<br>".join(lines)}</div>'
        f'</div>'
        f'</td></tr>'
    )


def _group_refund_card(row, accent):
    """Refund breakdown rows for group_lesson_refunded / group_class_deleted_refund."""
    price_paid     = row.get('purchase_price_paid')
    gc_amount      = float(row.get('purchase_gift_card_redeemed_amount') or 0)
    method         = (row.get('purchase_payment_method') or '').strip().lower()
    package_amount = _money(price_paid) if price_paid is not None else (_money(row.get('price')) or 'See receipt')

    lines = [f'<strong>Package amount:</strong> {package_amount}']
    if method == 'paypal' and price_paid is not None:
        lines.append(f'<strong>Refunded via PayPal:</strong> {_money(max(float(price_paid) - gc_amount, 0))}')
    elif price_paid is not None:
        lines.append(f'<strong>Refunded via:</strong> {_payment_label(row.get("purchase_payment_method"))}')
    if gc_amount > 0:
        lines.append(
            f'<strong>Gift-card-paid portion:</strong> {_money(gc_amount)} &mdash; a new gift card for this '
            f'amount has been emailed separately, since it was originally paid with a gift card.'
        )

    return (
        f'<tr><td style="padding:0 40px 20px;">'
        f'<div style="background:#eff6ff;border-left:4px solid {CYAN};border-radius:4px;'
        f'padding:14px 16px;">'
        f'<div style="font-size:13px;font-weight:700;color:#1a1a1a;margin-bottom:4px;">'
        f'Refund Details</div>'
        f'<div style="font-size:13px;color:#444;line-height:1.7;">{"<br>".join(lines)}</div>'
        f'</div>'
        f'</td></tr>'
    )


def _build_group_html(event, greeting, learner, row, session_row=None):
    meta   = _GROUP_EVENTS[event]
    accent = meta['accent']

    if event == 'group_session_instructor_changed' and session_row:
        content_rows = _group_session_card(row, session_row, accent)
    elif event == 'group_session_cancelled' and session_row:
        content_rows = _group_session_cancelled_card(row, session_row, accent)
    else:
        content_rows = _group_class_card(row, accent)
        if event == 'group_lesson_paid':
            content_rows += _group_payment_card(row, accent)
        elif event in ('group_lesson_refunded', 'group_class_deleted_refund'):
            content_rows += _group_refund_card(row, accent)

    invoice_no = f"G{row.get('enrollment_id')}" if row.get('enrollment_id') else ''
    return (
        _email_open(meta['subject'])
        + _email_logo_row()
        + _email_badge_row(meta['emoji'], meta['badge'], accent, invoice_no, _fmt_date_short())
        + _email_greeting_row(greeting, meta['intro'])
        + _email_billed_row(greeting, learner)
        + content_rows
        + _email_important_row()
        + _email_footer_row()
        + _EMAIL_CLOSE
    )


def _build_group_text(event, greeting, learner, row, session_row=None):
    meta = _GROUP_EVENTS[event]
    if event == 'group_session_instructor_changed' and session_row:
        detail_lines = [
            f"- {row.get('class_name') or 'Group Lesson'} ({row.get('subject_name') or ''})",
            f"  Season: {row.get('season_name') or ''}",
            f"  Session #{session_row.get('session_number')}: "
            f"{_fmt_date(session_row.get('session_date'))} at {_fmt_time(session_row.get('start_time'))}",
            f"  New instructor: {_group_instructor_name(session_row)}",
        ]
        ics_note = None
    elif event == 'group_session_cancelled' and session_row:
        detail_lines = [
            f"- {row.get('class_name') or 'Group Lesson'} ({row.get('subject_name') or ''})",
            f"  Season: {row.get('season_name') or ''}",
            f"  Cancelled session #{session_row.get('session_number')}: "
            f"{_fmt_date(session_row.get('session_date'))} at {_fmt_time(session_row.get('start_time'))}",
            f"  Reason: {(session_row.get('cancellation_reason') or '').strip() or 'No reason provided'}",
        ]
        if session_row.get('makeup_session_id'):
            detail_lines.append(
                f"  Makeup session: #{session_row.get('makeup_session_number')} on "
                f"{_fmt_date(session_row.get('makeup_session_date'))} at {_fmt_time(session_row.get('makeup_start_time'))}"
            )
        ics_note = None
    else:
        detail_lines = [
            f"- {row.get('class_name') or 'Group Lesson'} ({row.get('subject_name') or ''})",
            f"  Season: {row.get('season_name') or ''}",
            f"  Schedule: {_group_schedule_line(row)}",
            f"  Sessions: {row.get('total_sessions') or 10} sessions, "
            f"{_fmt_date(row.get('start_date'))} - {_fmt_date(row.get('end_date'))}",
            f"  Instructor: {_group_instructor_name(row)}",
            f"  Package price: {_money(row.get('price'))}",
        ]
        if event == 'group_lesson_paid':
            price_paid = row.get('purchase_price_paid')
            amount = _money(price_paid) if price_paid is not None else (_money(row.get('price')) or 'See receipt')
            gc_amount = float(row.get('purchase_gift_card_redeemed_amount') or 0)
            method = _payment_label(row.get('purchase_payment_method'))
            detail_lines.append(f"  Amount paid: {amount}")
            if gc_amount > 0 and price_paid is not None:
                remaining = round(float(price_paid) - gc_amount, 2)
                detail_lines.append(f"  Gift Card: {_money(gc_amount)}")
                if remaining > 0:
                    detail_lines.append(f"  {method}: {_money(remaining)}")
            else:
                detail_lines.append(f"  Payment method: {method}")
        elif event in ('group_lesson_refunded', 'group_class_deleted_refund'):
            price_paid = row.get('purchase_price_paid')
            gc_amount = float(row.get('purchase_gift_card_redeemed_amount') or 0)
            method = (row.get('purchase_payment_method') or '').strip().lower()
            package_amount = _money(price_paid) if price_paid is not None else (_money(row.get('price')) or 'See receipt')
            detail_lines.append(f"  Package amount: {package_amount}")
            if method == 'paypal' and price_paid is not None:
                detail_lines.append(f"  Refunded via PayPal: {_money(max(float(price_paid) - gc_amount, 0))}")
            elif price_paid is not None:
                detail_lines.append(f"  Refunded via: {_payment_label(row.get('purchase_payment_method'))}")
            if gc_amount > 0:
                detail_lines.append(
                    f"  Gift-card-paid portion: {_money(gc_amount)} -- a new gift card for this amount has "
                    f"been emailed separately, since it was originally paid with a gift card."
                )
        _NO_ICS_TEXT_EVENTS = ('group_lesson_refunded', 'group_class_deleted_refund',
                               'group_lesson_paid', 'group_enrollment_dropped',
                               'group_enrollment_waitlisted')
        ics_note = ('A calendar invite (.ics) for every session is attached to this email.'
                    if event not in _NO_ICS_TEXT_EVENTS else None)

    lines = [
        f"Hi {greeting},", '',
        f"{meta['badge']} - Student: {learner}", '',
        meta['intro'], '',
        *detail_lines,
        '',
        ics_note,
        'Please do not reply to this email â€” this mailbox is not monitored.',
        f"Questions? Contact {SUPPORT_EMAIL}",
        BRAND_NAME,
    ]
    return '\n'.join(line for line in lines if line is not None)


def send_group_lesson_email(event_type, enrollment_id, session_id=None):
    """Fire-and-forget. Sends one email for a single group-class enrollment,
    with a generated .ics calendar invite attached (raw MIME via SES
    send_raw_email â€” the only sender in this module that needs attachments).

    event_type: 'group_enrollment_confirmed' | 'group_class_changed'
              | 'group_lesson_refunded' | 'group_placeholder_assigned'
              | 'group_session_instructor_changed' | 'group_session_cancelled'
              | 'group_class_deleted_refund' | 'group_lesson_paid'
              | 'group_enrollment_dropped' | 'group_enrollment_waitlisted'
    enrollment_id: a single group_class_enrollments.enrollment_id
    session_id: required for the session-scoped events
        ('group_session_instructor_changed', 'group_session_cancelled') â€”
        the specific group_class_sessions.session_id involved; ignored by
        every other (class-scoped) event type
    """
    try:
        if event_type not in _GROUP_EVENTS:
            logging.warning(f'email_service: unknown group event {event_type}')
            return
        if _connection_factory is None:
            logging.warning('email_service: not configured with a connection factory')
            return

        connection = _connection_factory()
        if not connection:
            return
        cursor = connection.cursor(dictionary=True)
        try:
            if not notifications_enabled(cursor):
                logging.info('email_service: notifications disabled; skipping group email')
                return

            rows = _fetch_group_enrollments(cursor, [enrollment_id])
            if not rows:
                return
            row = rows[0]

            recipient, greeting, learner = _resolve_group_recipient(row)
            if not recipient or '@' not in recipient:
                logging.warning('email_service: no valid recipient for group email; skipping')
                return

            session_row = None
            if event_type in ('group_session_instructor_changed', 'group_session_cancelled'):
                if not session_id:
                    logging.warning(f'email_service: {event_type} requires session_id; skipping')
                    return
                session_row = (_fetch_group_session_for_notice(cursor, session_id)
                               if event_type == 'group_session_instructor_changed'
                               else _fetch_group_session_cancellation_for_notice(cursor, session_id))
                if not session_row:
                    return

            subject = _GROUP_EVENTS[event_type]['subject']
            html_body = _build_group_html(event_type, greeting, learner, row, session_row)
            text_body = _build_group_text(event_type, greeting, learner, row, session_row)

            ics_payload = None
            ics_preview_payload = None
            _NO_ICS_EVENTS = ('group_lesson_refunded', 'group_session_instructor_changed',
                              'group_session_cancelled', 'group_class_deleted_refund',
                              'group_lesson_paid', 'group_enrollment_dropped',
                              'group_enrollment_waitlisted')
            if event_type not in _NO_ICS_EVENTS and group_lesson_calendar is not None:
                sessions = _fetch_group_class_sessions(cursor, row['class_id'])
                class_info = {
                    'class_id': row['class_id'],
                    'name': row.get('class_name'),
                    'subject_name': row.get('subject_name'),
                    'instructor_name': _group_instructor_name(row),
                    'total_sessions': row.get('total_sessions'),
                }
                serialized_sessions = []
                for s in sessions:
                    serialized_sessions.append({
                        'session_number': s.get('session_number'),
                        'session_date': s['session_date'].strftime('%Y-%m-%d') if hasattr(s.get('session_date'), 'strftime') else s.get('session_date'),
                        'start_time': str(s.get('start_time'))[:8] if s.get('start_time') is not None else None,
                        'end_time': str(s.get('end_time'))[:8] if s.get('end_time') is not None else None,
                        'status': s.get('status'),
                    })
                ics_payload = group_lesson_calendar.build_group_class_ics(class_info, serialized_sessions)
                ics_preview_payload = group_lesson_calendar.build_group_class_ics_preview(class_info, serialized_sessions)
        finally:
            cursor.close()
            connection.close()

        client = _get_ses_client()
        if client is None:
            return

        raw_message = _build_raw_email_with_ics(
            recipient, subject, html_body, text_body, ics_payload,
            filename=f"group-class-{row['class_id']}.ics",
            ics_preview_payload=ics_preview_payload
        )
        send_kwargs = {
            'Source': SES_SENDER,
            'Destinations': [recipient],
            'RawMessage': {'Data': raw_message},
        }
        if SES_CONFIG_SET:
            send_kwargs['ConfigurationSetName'] = SES_CONFIG_SET

        resp = client.send_raw_email(**send_kwargs)
        logging.info(
            f"email_service: sent group '{event_type}' to {recipient} "
            f"(MessageId={resp.get('MessageId')})"
        )
    except (BotoCoreError, ClientError) as e:
        logging.error(f'email_service: SES group send failed: {e}')
    except Exception as e:
        logging.error(f'email_service: unexpected group error: {e}')


def _build_raw_email_with_ics(to_email, subject, html_body, text_body, ics_payload, filename, ics_preview_payload=None):
    """Assemble a multipart/mixed MIME message: multipart/alternative
    (text + html) plus an optional text/calendar attachment. Returns the
    raw bytes send_raw_email expects.

    ics_preview_payload, if given, is a single-VEVENT VCALENDAR used for the
    inline text/calendar part (Gmail's "Add to calendar" card can't render a
    multi-VEVENT part â€” see group_lesson_calendar.build_group_class_ics_preview).
    The full ics_payload (possibly multi-VEVENT) is always used for the
    downloadable .ics attachment.
    """
    from email.mime.multipart import MIMEMultipart
    from email.mime.text import MIMEText
    from email.mime.base import MIMEBase
    from email import encoders

    msg = MIMEMultipart('mixed')
    msg['Subject'] = subject
    msg['From'] = SES_SENDER
    msg['To'] = to_email

    body = MIMEMultipart('alternative')
    body.attach(MIMEText(text_body, 'plain', 'utf-8'))
    body.attach(MIMEText(html_body, 'html', 'utf-8'))
    msg.attach(body)

    if ics_payload:
        # text/calendar inline part (renders as "Add to calendar" in most clients)
        cal_part = MIMEText(ics_preview_payload or ics_payload, 'calendar;method=PUBLISH', 'utf-8')
        cal_part.add_header('Content-Class', 'urn:content-classes:calendarmessage')
        msg.attach(cal_part)

        # Plus a downloadable .ics attachment (full schedule) for clients that prefer that route
        attachment = MIMEBase('application', 'ics')
        attachment.set_payload(ics_payload.encode('utf-8'))
        encoders.encode_base64(attachment)
        attachment.add_header('Content-Disposition', f'attachment; filename="{filename}"')
        msg.attach(attachment)

    return msg.as_string()


# ==================================================================
# SUMMER CAMPS â€” fully isolated third vertical, parallel to Group
# Lessons (not a mode of it). No card-building, recipient-resolution,
# or formatting code is shared with send_group_lesson_email /
# send_lesson_email â€” everything below is standalone, by explicit
# design, even where the shape mirrors those senders as a pattern.
# ==================================================================

_CAMP_EVENTS = {
    'summer_camp_enrollment_confirmed': {
        'accent': GREEN,
        'emoji': '\U0001F3D5',  # camping
        'badge': 'Camp Enrollment Confirmed',
        'subject': "You're enrolled! Summer camp confirmed",
        'intro': "Great news â€” the following summer camp enrollment is confirmed.",
    },
    'summer_camp_ec_confirmed': {
        'accent': GREEN,
        'emoji': 'â°',  # alarm clock
        'badge': 'Extended Care Confirmed',
        'subject': 'Extended Care booking confirmed',
        'intro': 'Your extended care booking is confirmed for the camp week below.',
    },
    'summer_camp_ec_payment_confirmed': {
        'accent': GREEN,
        'emoji': 'â°',
        'badge': 'Extended Care â€” Payment Received',
        'subject': 'Extended Care payment received',
        'intro': "Thank you! We've received your payment for the extended care booking below.",
    },
    'summer_camp_payment_confirmed': {
        'accent': GREEN,
        'emoji': 'âœ…',  # check mark
        'badge': 'Payment Received',
        'subject': "Thanks â€” we received your summer camp payment",
        'intro': "Thank you! We've received your payment for the following summer "
                 "camp. You're all set â€” no further action is needed.",
    },
    'summer_camp_enrollment_dropped': {
        'accent': '#f59e0b',
        'emoji': '\U0001F4DD',  # memo
        'badge': 'Removed from Camp',
        'subject': 'Update to your summer camp enrollment',
        'intro': "This is a notice that the following enrollment has been "
                 "removed from the camp roster. If you have any questions, "
                 "including about your payment or refund status, please "
                 "contact us.",
    },
}


def _fetch_camp_purchase(cursor, purchase_id):
    cursor.execute("""
        SELECT
            cp.purchase_id, cp.camp_id, cp.dependent_id, cp.student_id,
            cp.price_paid, cp.payment_status, cp.payment_method, cp.gift_card_redeemed_amount,
            COALESCE(cp.extended_care_only, 0)     AS extended_care_only,
            u.email                                AS student_email,
            u.communication_email                  AS student_comm_email,
            CONCAT(u.firstname, ' ', u.lastname)   AS account_holder_name,
            sd.first_name                          AS dep_first,
            sd.last_name                           AS dep_last,
            pu.email                               AS parent_email,
            pu.communication_email                 AS parent_comm_email,
            CONCAT(pu.firstname, ' ', pu.lastname) AS parent_name,
            c.name                                 AS camp_name,
            c.week_start_date, c.week_end_date, c.days_of_week,
            c.daily_start_time, c.daily_end_time, c.price,
            lt.name                                AS subject_name,
            i.first_name                           AS instr_first,
            i.last_name                            AS instr_last,
            cs.name                                AS season_name
        FROM camp_purchases cp
        JOIN camps c             ON c.camp_id = cp.camp_id
        JOIN camp_seasons cs     ON cs.season_id = c.season_id
        JOIN Users u             ON cp.student_id = u.users_id
        LEFT JOIN student_dependents sd ON cp.dependent_id = sd.dependent_id
        LEFT JOIN Users pu       ON sd.parent_users_id = pu.users_id
        LEFT JOIN lesson_types lt ON c.type_id = lt.type_id
        LEFT JOIN instructors i  ON c.instructor_id = i.instructor_id
        WHERE cp.purchase_id = %s
    """, (purchase_id,))
    return cursor.fetchone()


def _fetch_camp_addon_selections(cursor, purchase_id):
    cursor.execute("""
        SELECT ca.name, ca.unit_label, sel.quantity, sel.price_per_unit, sel.amount,
               sel.slot_type
        FROM camp_addon_selections sel
        JOIN camp_addons ca ON ca.addon_id = sel.addon_id
        WHERE sel.purchase_id = %s
    """, (purchase_id,))
    return cursor.fetchall()


def _resolve_camp_recipient(row):
    """Same dependent-vs-self recipient rule as the other senders, applied
    to a camp_purchases row shape â€” kept separate from
    _resolve_group_recipient / _resolve_recipient since the source
    columns/aliases differ and must never drift together."""
    def pick(comm, login):
        comm = (comm or '').strip()
        return comm if comm else (login or '').strip()

    if row.get('dependent_id'):
        email = pick(row.get('parent_comm_email'), row.get('parent_email'))
        greeting = (row.get('parent_name') or 'there').strip()
        learner = f"{(row.get('dep_first') or '').strip()} {(row.get('dep_last') or '').strip()}".strip() or 'your child'
        return email, greeting, learner

    email = pick(row.get('student_comm_email'), row.get('student_email'))
    account_name = (row.get('account_holder_name') or '').strip()
    return email, (account_name or 'there'), (account_name or 'you')


def _camp_fmt_date(value):
    try:
        return value.strftime('%A, %B %-d, %Y')
    except Exception:
        try:
            return value.strftime('%A, %B %d, %Y')
        except Exception:
            return str(value or 'TBD')


def _camp_fmt_time(value):
    try:
        total = int(value.total_seconds())  # timedelta from MySQL TIME
        h, m = divmod(total // 60, 60)
        suffix = 'AM' if h < 12 else 'PM'
        hour12 = h % 12 or 12
        return f"{hour12}:{m:02d} {suffix}"
    except Exception:
        s = str(value or '')
        if len(s) >= 5 and ':' in s:
            try:
                hh, mm = s.split(':')[:2]
                hh = int(hh)
                suffix = 'AM' if hh < 12 else 'PM'
                return f"{hh % 12 or 12}:{mm} {suffix}"
            except Exception:
                return s
        return s or 'TBD'


def _camp_money(value):
    try:
        return f"${float(value):.2f}"
    except Exception:
        return None


def _ec_slot_time(slot_type):
    return {'before_care': '8:00 AM â€“ 9:00 AM', 'after_care': '4:00 PM â€“ 5:00 PM'}.get(slot_type or '', '')


def _camp_payment_label(method):
    m = (method or '').strip().lower()
    return {
        'paypal': 'PayPal', 'cash': 'Cash', 'card': 'Card',
        'gift_card': 'Gift Card', 'other': 'Other',
    }.get(m, (m.replace('_', ' ').title() if m else 'Pending'))


def _camp_schedule_line(row):
    raw = row.get('days_of_week') or ''
    if isinstance(raw, set):
        raw = ','.join(sorted(raw, key=lambda d: ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].index(d) if d in ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'] else 99))
    days = raw.replace(',', ', ')
    start = _camp_fmt_time(row.get('daily_start_time'))
    end = _camp_fmt_time(row.get('daily_end_time'))
    return f"{days or 'TBD'} Â· {start} - {end}"


def _camp_instructor_name(row):
    name = f"{(row.get('instr_first') or '').strip()} {(row.get('instr_last') or '').strip()}".strip()
    return name or 'To be assigned'


def _camp_card(row, accent, addon_rows=None):
    price = _camp_money(row.get('price_paid')) or _camp_money(row.get('price')) or 'â€”'
    camp_name = row.get('camp_name') or 'Summer Camp'
    subject = row.get('subject_name') or ''
    season = row.get('season_name') or ''
    week_start = _camp_fmt_date(row.get('week_start_date'))
    week_end = _camp_fmt_date(row.get('week_end_date'))

    is_ec_only = int(row.get('extended_care_only') or 0) == 1

    if is_ec_only:
        # EC-only: list each care slot as a line item; camp shown as context only
        section_label = 'Extended Care Details'
        if addon_rows:
            item_rows_html = ''
            for a in addon_rows:
                slot_time = _ec_slot_time(a.get('slot_type'))
                time_line = f'Time:&nbsp;{slot_time}<br>' if slot_time else ''
                item_rows_html += (
                    f'<tr style="border-bottom:1px solid #f0f0f0;">'
                    f'<td style="padding:14px 0;">'
                    f'<div style="font-size:14px;font-weight:600;color:#1a1a1a;">'
                    f'{a["name"]} &times;{a["quantity"]}</div>'
                    f'<div style="font-size:12px;color:#888;margin-top:6px;line-height:1.9;">'
                    f'{time_line}'
                    f'For:&nbsp;{camp_name}&nbsp;&middot;&nbsp;{season}<br>'
                    f'Week:&nbsp;{week_start}&nbsp;&ndash;&nbsp;{week_end}'
                    f'</div>'
                    f'</td>'
                    f'<td align="right" style="padding:14px 0;font-size:14px;font-weight:600;'
                    f'color:#1a1a1a;white-space:nowrap;vertical-align:top;">'
                    f'{_camp_money(a["amount"])}</td>'
                    f'</tr>'
                )
        else:
            item_rows_html = (
                f'<tr style="border-bottom:1px solid #f0f0f0;">'
                f'<td style="padding:14px 0;">'
                f'<div style="font-size:14px;font-weight:600;color:#1a1a1a;">Extended Care</div>'
                f'<div style="font-size:12px;color:#888;margin-top:6px;line-height:1.9;">'
                f'For:&nbsp;{camp_name}&nbsp;&middot;&nbsp;{season}<br>'
                f'Week:&nbsp;{week_start}&nbsp;&ndash;&nbsp;{week_end}'
                f'</div>'
                f'</td>'
                f'<td align="right" style="padding:14px 0;font-size:14px;font-weight:600;'
                f'color:#1a1a1a;white-space:nowrap;vertical-align:top;">{price}</td>'
                f'</tr>'
            )
    else:
        # Full camp enrollment
        section_label = 'Camp Details'
        schedule = _camp_schedule_line(row)
        instructor = _camp_instructor_name(row)
        addon_lines = ''
        if addon_rows:
            addon_strs = [f"{a['name']} &times;{a['quantity']} ({_camp_money(a['amount'])})" for a in addon_rows]
            addon_lines = f'<br>Add-ons:&nbsp;{", ".join(addon_strs)}'
        item_rows_html = (
            f'<tr style="border-bottom:1px solid #f0f0f0;">'
            f'<td style="padding:14px 0;">'
            f'<div style="font-size:14px;font-weight:600;color:#1a1a1a;">{camp_name}</div>'
            f'<div style="font-size:12px;color:#888;margin-top:6px;line-height:1.9;">'
            f'{subject}&nbsp;Â·&nbsp;{season}<br>'
            f'Week:&nbsp;{week_start}&nbsp;&ndash;&nbsp;{week_end}<br>'
            f'Schedule:&nbsp;{schedule}<br>'
            f'Instructor:&nbsp;{instructor}'
            f'{addon_lines}'
            f'</div>'
            f'</td>'
            f'<td align="right" style="padding:14px 0;font-size:14px;font-weight:600;'
            f'color:#1a1a1a;white-space:nowrap;vertical-align:top;">{price}</td>'
            f'</tr>'
        )

    return (
        f'<tr><td style="padding:0 40px 20px;">'
        f'<table width="100%" cellpadding="0" cellspacing="0">'
        f'<tr style="border-bottom:2px solid #e0e0e0;">'
        f'<td style="padding:8px 0 10px;font-size:11px;font-weight:700;color:{accent};'
        f'text-transform:uppercase;letter-spacing:1px;">{section_label}</td>'
        f'<td align="right" style="padding:8px 0 10px;font-size:11px;font-weight:700;'
        f'color:{accent};text-transform:uppercase;letter-spacing:1px;">Price</td>'
        f'</tr>'
        f'{item_rows_html}'
        f'<tr style="border-top:2px solid #222;">'
        f'<td style="padding:12px 0;font-size:16px;font-weight:700;color:#1a1a1a;">Total</td>'
        f'<td align="right" style="padding:12px 0;font-size:16px;font-weight:700;'
        f'color:#1a1a1a;">{price}</td>'
        f'</tr>'
        f'</table>'
        f'</td></tr>'
    )


def _camp_payment_card(row, accent):
    price_paid = row.get('price_paid')
    amount = _camp_money(price_paid) or 'See receipt'
    gc_amount = float(row.get('gift_card_redeemed_amount') or 0)
    method = _camp_payment_label(row.get('payment_method'))

    lines = [f'<strong>Amount paid:</strong> {amount}']
    if gc_amount > 0 and price_paid is not None:
        remaining = round(float(price_paid) - gc_amount, 2)
        lines.append(f'<strong>Gift Card:</strong> {_camp_money(gc_amount)}')
        if remaining > 0:
            lines.append(f'<strong>{method}:</strong> {_camp_money(remaining)}')
    else:
        lines.append(f'<strong>Payment method:</strong> {method}')

    return (
        f'<tr><td style="padding:0 40px 20px;">'
        f'<div style="background:#f4fbf7;border-left:4px solid {accent};border-radius:4px;'
        f'padding:14px 16px;">'
        f'<div style="font-size:13px;font-weight:700;color:#1a1a1a;margin-bottom:4px;">'
        f'&#10003;&nbsp; Payment Received</div>'
        f'<div style="font-size:13px;color:#444;line-height:1.7;">{"<br>".join(lines)}</div>'
        f'</div>'
        f'</td></tr>'
    )


def _camp_refund_row(row):
    """Orange notice block appended to dropped-enrollment emails."""
    status = (row.get('payment_status') or '').lower()
    method = (row.get('payment_method') or '').lower()
    amount = _camp_money(row.get('price_paid'))

    # No refund notice if purchase was never paid (payment_method not set)
    if status != 'refunded' or not amount or not method:
        return ''

    if method == 'paypal':
        msg = (f'A refund of <strong>{amount}</strong> has been issued to your PayPal account. '
               f'Please allow 3&ndash;5 business days for it to appear.')
    elif method == 'cash':
        msg = (f'A cash refund of <strong>{amount}</strong> will be returned by the center. '
               f'Please contact us to arrange pickup.')
    elif method == 'gift_card':
        msg = f'A gift card refund of <strong>{amount}</strong> has been applied.'
    else:
        msg = (f'A refund of <strong>{amount}</strong> has been processed. '
               f'Please contact us if you have any questions.')

    return (
        f'<tr><td style="padding:0 40px 20px;">'
        f'<div style="background:#fff7ed;border-left:4px solid #f97316;border-radius:4px;'
        f'padding:14px 16px;">'
        f'<div style="font-size:13px;font-weight:700;color:#1a1a1a;margin-bottom:4px;">'
        f'&#8634;&nbsp; Refund Notice</div>'
        f'<div style="font-size:13px;color:#444;line-height:1.7;">{msg}</div>'
        f'</div>'
        f'</td></tr>'
    )


def _build_camp_html(event, greeting, learner, row, addon_rows=None):
    meta = _CAMP_EVENTS[event]
    accent = meta['accent']
    invoice_no = f"CP{row.get('purchase_id')}" if row.get('purchase_id') else ''
    content_rows = _camp_card(row, accent, addon_rows)
    if event in ('summer_camp_payment_confirmed', 'summer_camp_ec_payment_confirmed'):
        content_rows += _camp_payment_card(row, accent)
    if event == 'summer_camp_enrollment_dropped':
        content_rows += _camp_refund_row(row)
    return (
        _email_open(meta['subject'])
        + _email_logo_row()
        + _email_badge_row(meta['emoji'], meta['badge'], accent, invoice_no, _fmt_date_short())
        + _email_greeting_row(greeting, meta['intro'])
        + _email_billed_row(greeting, learner)
        + content_rows
        + _email_important_row()
        + _email_footer_row()
        + _EMAIL_CLOSE
    )


def _build_camp_text(event, greeting, learner, row, addon_rows=None):
    meta = _CAMP_EVENTS[event]
    is_ec_only = int(row.get('extended_care_only') or 0) == 1
    camp_name = row.get('camp_name') or 'Summer Camp'
    season = row.get('season_name') or ''
    week_start = _camp_fmt_date(row.get('week_start_date'))
    week_end = _camp_fmt_date(row.get('week_end_date'))
    price = _camp_money(row.get('price_paid')) or _camp_money(row.get('price')) or 'See receipt'

    if is_ec_only:
        if addon_rows:
            detail_lines = []
            for a in addon_rows:
                slot_time = _ec_slot_time(a.get('slot_type'))
                time_str = f" ({slot_time})" if slot_time else ''
                detail_lines.append(f"- {a['name']} x{a['quantity']}{time_str} â€” {_camp_money(a['amount'])}")
        else:
            detail_lines = ['- Extended Care']
        detail_lines += [
            f"  For: {camp_name} Â· {season}",
            f"  Week: {week_start} - {week_end}",
            f"  Total: {price}",
        ]
    else:
        detail_lines = [
            f"- {camp_name} ({row.get('subject_name') or ''})",
            f"  Season: {season}",
            f"  Week: {week_start} - {week_end}",
            f"  Schedule: {_camp_schedule_line(row)}",
            f"  Instructor: {_camp_instructor_name(row)}",
            f"  Price: {price}",
        ]
        if addon_rows:
            addon_strs = [f"{a['name']} x{a['quantity']} ({_camp_money(a['amount'])})" for a in addon_rows]
            detail_lines.append(f"  Add-ons: {', '.join(addon_strs)}")

    if event in ('summer_camp_payment_confirmed', 'summer_camp_ec_payment_confirmed'):
        price_paid = row.get('price_paid')
        amount = _camp_money(price_paid) or 'See receipt'
        gc_amount = float(row.get('gift_card_redeemed_amount') or 0)
        method = _camp_payment_label(row.get('payment_method'))
        detail_lines.append(f"  Amount paid: {amount}")
        if gc_amount > 0 and price_paid is not None:
            remaining = round(float(price_paid) - gc_amount, 2)
            detail_lines.append(f"  Gift Card: {_camp_money(gc_amount)}")
            if remaining > 0:
                detail_lines.append(f"  {method}: {_camp_money(remaining)}")
        else:
            detail_lines.append(f"  Payment method: {method}")

    if event == 'summer_camp_enrollment_dropped':
        pstatus = (row.get('payment_status') or '').lower()
        pmethod = (row.get('payment_method') or '').lower()
        pamount = _camp_money(row.get('price_paid'))
        if pstatus == 'refunded' and pamount and pmethod:
            if pmethod == 'paypal':
                detail_lines.append(f"\nRefund Notice: A refund of {pamount} has been issued to your PayPal account. Please allow 3-5 business days.")
            elif pmethod == 'cash':
                detail_lines.append(f"\nRefund Notice: A cash refund of {pamount} will be returned by the center. Please contact us to arrange pickup.")
            elif pmethod == 'gift_card':
                detail_lines.append(f"\nRefund Notice: A gift card refund of {pamount} has been applied.")
            else:
                detail_lines.append(f"\nRefund Notice: A refund of {pamount} has been processed. Contact us with any questions.")

    lines = [
        f"Hi {greeting},", '',
        f"{meta['badge']} - Camper: {learner}", '',
        meta['intro'], '',
        *detail_lines,
        '',
        'Please do not reply to this email â€” this mailbox is not monitored.',
        f"Questions? Contact {SUPPORT_EMAIL}",
        BRAND_NAME,
    ]
    return '\n'.join(lines)


def send_summer_camp_email(event_type, purchase_id):
    """Fire-and-forget. Sends one email for a single camp_purchases row.
    Entirely separate from send_group_lesson_email / send_lesson_email â€”
    no shared card-building, recipient-resolution, or formatting code
    (Summer Camps is a third isolated vertical, not a mode of Group
    Lessons). Unlike send_group_lesson_email, no .ics calendar invite is
    attached â€” sends via the simple Html/Text SES payload instead.

    event_type: 'summer_camp_enrollment_confirmed' | 'summer_camp_payment_confirmed'
              | 'summer_camp_enrollment_dropped'
    purchase_id: a single camp_purchases.purchase_id
    """
    try:
        if event_type not in _CAMP_EVENTS:
            logging.warning(f'email_service: unknown summer camp event {event_type}')
            return
        if _connection_factory is None:
            logging.warning('email_service: not configured with a connection factory')
            return

        connection = _connection_factory()
        if not connection:
            return
        cursor = connection.cursor(dictionary=True)
        try:
            if not notifications_enabled(cursor):
                logging.info('email_service: notifications disabled; skipping summer camp email')
                return

            row = _fetch_camp_purchase(cursor, purchase_id)
            if not row:
                return

            # Remap event type for EC-only purchases so badge/subject/intro
            # reflect what was actually purchased (care slot, not a camp enrollment).
            is_ec_only = int(row.get('extended_care_only') or 0) == 1
            if is_ec_only:
                if event_type == 'summer_camp_enrollment_confirmed':
                    event_type = 'summer_camp_ec_confirmed'
                elif event_type == 'summer_camp_payment_confirmed':
                    event_type = 'summer_camp_ec_payment_confirmed'

            if event_type not in _CAMP_EVENTS:
                logging.warning(f'email_service: unknown summer camp event {event_type}')
                return

            recipient, greeting, learner = _resolve_camp_recipient(row)
            if not recipient or '@' not in recipient:
                logging.warning('email_service: no valid recipient for summer camp email; skipping')
                return

            addon_rows = _fetch_camp_addon_selections(cursor, purchase_id)

            subject = _CAMP_EVENTS[event_type]['subject']
            html_body = _build_camp_html(event_type, greeting, learner, row, addon_rows)
            text_body = _build_camp_text(event_type, greeting, learner, row, addon_rows)
        finally:
            cursor.close()
            connection.close()

        client = _get_ses_client()
        if client is None:
            return

        kwargs = {
            'Source': SES_SENDER,
            'Destination': {'ToAddresses': [recipient]},
            'Message': {
                'Subject': {'Data': subject, 'Charset': 'UTF-8'},
                'Body': {
                    'Html': {'Data': html_body, 'Charset': 'UTF-8'},
                    'Text': {'Data': text_body, 'Charset': 'UTF-8'},
                },
            },
        }
        if SES_CONFIG_SET:
            kwargs['ConfigurationSetName'] = SES_CONFIG_SET

        resp = client.send_email(**kwargs)
        logging.info(
            f"email_service: sent summer camp '{event_type}' to {recipient} "
            f"(MessageId={resp.get('MessageId')})"
        )
    except (BotoCoreError, ClientError) as e:
        logging.error(f'email_service: SES summer camp send failed: {e}')
    except Exception as e:
        logging.error(f'email_service: unexpected summer camp error: {e}')


# ==================================================================
# GIFT CARDS â€” OTP verification + E-Gift Card delivery
#
# Both emails below are essential to completing a gift card purchase
# (not optional lifecycle notifications), so unlike the lesson emails
# above they are NOT gated by notifications_enabled().
# ==================================================================

_GIFT_CARD_OTP_EVENT = {
    'emoji': '\U0001F510',  # locked with key
    'accent': CYAN,
    'badge': 'Verification Code',
    'subject': f'Your Verification Code - {BRAND_NAME}',
}


def _build_gift_card_otp_html(greeting, otp_code, ttl_minutes):
    meta = _GIFT_CARD_OTP_EVENT
    accent = meta['accent']

    code_block = f"""
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
             style="border:1px solid #e2e8f0;border-left:4px solid {accent};border-radius:10px;
                    margin:0 0 18px 0;background:#ffffff;">
        <tr><td style="padding:20px 18px;text-align:center;">
          <div style="font-size:32px;font-weight:800;letter-spacing:8px;color:{SLATE};">{otp_code}</div>
          <div style="margin-top:8px;font-size:13px;color:{MUTED};">This code expires in {ttl_minutes} minutes.</div>
        </td></tr>
      </table>
    """

    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{meta['subject']}</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;
             font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
             style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;
                    box-shadow:0 10px 30px rgba(15,23,42,0.08);">

        <tr><td style="background:linear-gradient(135deg,{GREEN} 0%,{CYAN} 100%);padding:28px 28px 24px 28px;">
          <div style="font-size:20px;font-weight:800;color:#ffffff;letter-spacing:-0.3px;">{BRAND_NAME}</div>
          <div style="margin-top:14px;display:inline-block;background:rgba(255,255,255,0.18);
                      border-radius:999px;padding:6px 14px;color:#ffffff;font-size:13px;font-weight:700;">
            {meta['emoji']}&nbsp;&nbsp;{meta['badge']}
          </div>
        </td></tr>

        <tr><td style="padding:28px;">
          <p style="margin:0 0 6px 0;font-size:16px;color:{SLATE};font-weight:600;">Hi {greeting},</p>
          <p style="margin:0 0 18px 0;font-size:14px;color:{MUTED};line-height:1.55;">
            Use the verification code below to confirm it's really you before purchasing an E-Gift Card.
          </p>
          {code_block}
          <p style="margin:0;font-size:13px;color:{MUTED};line-height:1.6;">
            If you didn't request this code, you can safely ignore this email.
            Please do not reply to this email â€” this mailbox is not monitored.
            Questions? Contact <a href="mailto:{SUPPORT_EMAIL}" style="color:{CYAN};text-decoration:none;">{SUPPORT_EMAIL}</a>.
          </p>
        </td></tr>

        <tr><td style="padding:18px 28px 26px 28px;border-top:1px solid #e2e8f0;">
          <a href="{BRAND_URL}" style="color:{CYAN};font-size:13px;font-weight:600;text-decoration:none;">{BRAND_URL}</a>
          <p style="margin:8px 0 0 0;font-size:11px;color:#94a3b8;line-height:1.5;">
            This is an automated message sent from a no-reply mailbox. Please do not reply to this email.
          </p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body></html>"""


def _build_gift_card_otp_text(greeting, otp_code, ttl_minutes):
    return '\n'.join([
        f"Hi {greeting},",
        '',
        f"Your {BRAND_NAME} verification code is: {otp_code}",
        f"This code expires in {ttl_minutes} minutes.",
        '',
        "If you didn't request this code, you can safely ignore this email.",
        'Please do not reply to this email â€” this mailbox is not monitored.',
        f"Questions? Contact {SUPPORT_EMAIL}",
        '',
        BRAND_NAME,
    ])


def send_gift_card_otp_email(to_email, first_name, otp_code, ttl_minutes):
    """Fire-and-forget OTP email required to unlock an E-Gift Card purchase."""
    try:
        if not to_email or '@' not in to_email:
            logging.warning('email_service: no valid recipient for gift card OTP email; skipping')
            return

        greeting = (first_name or '').strip() or 'there'
        subject = _GIFT_CARD_OTP_EVENT['subject']
        html_body = _build_gift_card_otp_html(greeting, otp_code, ttl_minutes)
        text_body = _build_gift_card_otp_text(greeting, otp_code, ttl_minutes)

        client = _get_ses_client()
        if client is None:
            return

        kwargs = {
            'Source': SES_SENDER,
            'Destination': {'ToAddresses': [to_email]},
            'Message': {
                'Subject': {'Data': subject, 'Charset': 'UTF-8'},
                'Body': {
                    'Html': {'Data': html_body, 'Charset': 'UTF-8'},
                    'Text': {'Data': text_body, 'Charset': 'UTF-8'},
                },
            },
        }
        if SES_CONFIG_SET:
            kwargs['ConfigurationSetName'] = SES_CONFIG_SET

        resp = client.send_email(**kwargs)
        logging.info(
            f"email_service: sent gift card OTP email to {to_email} "
            f"(MessageId={resp.get('MessageId')})"
        )
    except (BotoCoreError, ClientError) as e:
        logging.error(f'email_service: SES gift card OTP send failed: {e}')
    except Exception as e:
        logging.error(f'email_service: unexpected gift card OTP error: {e}')


_GIFT_CARD_EVENT = {
    'emoji': '\U0001F381',  # wrapped gift
    'accent': GREEN,
    'badge': 'E-Gift Card',
    'subject': f'Your E-Gift Card - {BRAND_NAME}',
}


def _build_gift_card_html(greeting, gift_card_code, amount):
    meta = _GIFT_CARD_EVENT
    accent = meta['accent']
    amount_str = _money(amount) or f"${float(amount or 0):.2f}"

    code_block = f"""
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
             style="border:1px solid #e2e8f0;border-left:4px solid {accent};border-radius:10px;
                    margin:0 0 18px 0;background:#ffffff;">
        <tr><td style="padding:20px 18px;text-align:center;">
          <div style="font-size:13px;color:{MUTED};margin-bottom:6px;">E-Gift Card Value</div>
          <div style="font-size:28px;font-weight:800;color:{SLATE};margin-bottom:14px;">{amount_str}</div>
          <div style="font-size:13px;color:{MUTED};margin-bottom:6px;">Gift Card Code</div>
          <div style="font-size:24px;font-weight:800;letter-spacing:4px;color:{accent};">{gift_card_code}</div>
        </td></tr>
      </table>
    """

    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{meta['subject']}</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;
             font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
             style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;
                    box-shadow:0 10px 30px rgba(15,23,42,0.08);">

        <tr><td style="background:linear-gradient(135deg,{GREEN} 0%,{CYAN} 100%);padding:28px 28px 24px 28px;">
          <div style="font-size:20px;font-weight:800;color:#ffffff;letter-spacing:-0.3px;">{BRAND_NAME}</div>
          <div style="margin-top:14px;display:inline-block;background:rgba(255,255,255,0.18);
                      border-radius:999px;padding:6px 14px;color:#ffffff;font-size:13px;font-weight:700;">
            {meta['emoji']}&nbsp;&nbsp;{meta['badge']}
          </div>
        </td></tr>

        <tr><td style="padding:28px;">
          <p style="margin:0 0 6px 0;font-size:16px;color:{SLATE};font-weight:600;">Hi {greeting},</p>
          <p style="margin:0 0 18px 0;font-size:14px;color:{MUTED};line-height:1.55;">
            Thank you for your purchase! Your E-Gift Card is ready to use towards any
            {BRAND_NAME} program. Keep this email for future use.
          </p>
          {code_block}
          <p style="margin:0;font-size:13px;color:{MUTED};line-height:1.6;">
            Present this code to our staff when booking or paying for a program.
            Please do not reply to this email â€” this mailbox is not monitored.
            Questions? Contact <a href="mailto:{SUPPORT_EMAIL}" style="color:{CYAN};text-decoration:none;">{SUPPORT_EMAIL}</a>.
          </p>
        </td></tr>

        <tr><td style="padding:18px 28px 26px 28px;border-top:1px solid #e2e8f0;">
          <a href="{BRAND_URL}" style="color:{CYAN};font-size:13px;font-weight:600;text-decoration:none;">{BRAND_URL}</a>
          <p style="margin:8px 0 0 0;font-size:11px;color:#94a3b8;line-height:1.5;">
            This is an automated message sent from a no-reply mailbox. Please do not reply to this email.
          </p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body></html>"""


def _build_gift_card_text(greeting, gift_card_code, amount):
    amount_str = _money(amount) or f"${float(amount or 0):.2f}"
    return '\n'.join([
        f"Hi {greeting},",
        '',
        f"Thank you for your purchase! Here is your {BRAND_NAME} E-Gift Card.",
        '',
        f"Value: {amount_str}",
        f"Gift Card Code: {gift_card_code}",
        '',
        'Keep this email for future use â€” present this code to our staff when',
        'booking or paying for a program.',
        '',
        'Please do not reply to this email â€” this mailbox is not monitored.',
        f"Questions? Contact {SUPPORT_EMAIL}",
        '',
        BRAND_NAME,
    ])


def send_gift_card_email(to_email, first_name, gift_card_code, amount):
    """Fire-and-forget delivery email for a newly purchased E-Gift Card."""
    try:
        if not to_email or '@' not in to_email:
            logging.warning('email_service: no valid recipient for gift card email; skipping')
            return

        greeting = (first_name or '').strip() or 'there'
        subject = _GIFT_CARD_EVENT['subject']
        html_body = _build_gift_card_html(greeting, gift_card_code, amount)
        text_body = _build_gift_card_text(greeting, gift_card_code, amount)

        client = _get_ses_client()
        if client is None:
            return

        kwargs = {
            'Source': SES_SENDER,
            'Destination': {'ToAddresses': [to_email]},
            'Message': {
                'Subject': {'Data': subject, 'Charset': 'UTF-8'},
                'Body': {
                    'Html': {'Data': html_body, 'Charset': 'UTF-8'},
                    'Text': {'Data': text_body, 'Charset': 'UTF-8'},
                },
            },
        }
        if SES_CONFIG_SET:
            kwargs['ConfigurationSetName'] = SES_CONFIG_SET

        resp = client.send_email(**kwargs)
        logging.info(
            f"email_service: sent gift card email to {to_email} "
            f"(MessageId={resp.get('MessageId')})"
        )
    except (BotoCoreError, ClientError) as e:
        logging.error(f'email_service: SES gift card send failed: {e}')
    except Exception as e:
        logging.error(f'email_service: unexpected gift card error: {e}')


_GIFT_CARD_REFUND_EVENT = {
    'emoji': '\U0001F381',  # wrapped gift
    'accent': '#ef4444',
    'badge': 'Refund Gift Card',
    'subject': f'A Gift Card Has Been Issued for Your Cancelled Class - {BRAND_NAME}',
}


def _build_gift_card_refund_html(greeting, gift_card_code, amount, remaining_amount=None, remaining_method=None):
    meta = _GIFT_CARD_REFUND_EVENT
    accent = meta['accent']
    amount_str = _money(amount) or f"${float(amount or 0):.2f}"

    code_block = f"""
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
             style="border:1px solid #e2e8f0;border-left:4px solid {accent};border-radius:10px;
                    margin:0 0 18px 0;background:#ffffff;">
        <tr><td style="padding:20px 18px;text-align:center;">
          <div style="font-size:13px;color:{MUTED};margin-bottom:6px;">New E-Gift Card Value</div>
          <div style="font-size:28px;font-weight:800;color:{SLATE};margin-bottom:14px;">{amount_str}</div>
          <div style="font-size:13px;color:{MUTED};margin-bottom:6px;">Gift Card Code</div>
          <div style="font-size:24px;font-weight:800;letter-spacing:4px;color:{accent};">{gift_card_code}</div>
        </td></tr>
      </table>
    """

    remaining_block = ''
    if remaining_amount and float(remaining_amount) > 0:
        remaining_block = f"""
          <p style="margin:0 0 18px 0;font-size:14px;color:{MUTED};line-height:1.55;">
            The remaining {_money(remaining_amount)} of your payment for this class was refunded to your
            original payment method ({_payment_label(remaining_method)}).
          </p>
        """

    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{meta['subject']}</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;
             font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
             style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;
                    box-shadow:0 10px 30px rgba(15,23,42,0.08);">

        <tr><td style="background:linear-gradient(135deg,{accent} 0%,{CYAN} 100%);padding:28px 28px 24px 28px;">
          <div style="font-size:20px;font-weight:800;color:#ffffff;letter-spacing:-0.3px;">{BRAND_NAME}</div>
          <div style="margin-top:14px;display:inline-block;background:rgba(255,255,255,0.18);
                      border-radius:999px;padding:6px 14px;color:#ffffff;font-size:13px;font-weight:700;">
            {meta['emoji']}&nbsp;&nbsp;{meta['badge']}
          </div>
        </td></tr>

        <tr><td style="padding:28px;">
          <p style="margin:0 0 6px 0;font-size:16px;color:{SLATE};font-weight:600;">Hi {greeting},</p>
          <p style="margin:0 0 18px 0;font-size:14px;color:{MUTED};line-height:1.55;">
            Your group class was cancelled. Part of your payment for it was originally made using a gift
            card, and since that card's balance has already been spent, it can't be restored directly &mdash;
            so we've issued you a brand-new E-Gift Card for that amount instead, redeemable towards any
            {BRAND_NAME} program.
          </p>
          {code_block}
          {remaining_block}
          <p style="margin:0;font-size:13px;color:{MUTED};line-height:1.6;">
            Present this code to our staff when booking or paying for a program.
            Please do not reply to this email â€” this mailbox is not monitored.
            Questions? Contact <a href="mailto:{SUPPORT_EMAIL}" style="color:{CYAN};text-decoration:none;">{SUPPORT_EMAIL}</a>.
          </p>
        </td></tr>

        <tr><td style="padding:18px 28px 26px 28px;border-top:1px solid #e2e8f0;">
          <a href="{BRAND_URL}" style="color:{CYAN};font-size:13px;font-weight:600;text-decoration:none;">{BRAND_URL}</a>
          <p style="margin:8px 0 0 0;font-size:11px;color:#94a3b8;line-height:1.5;">
            This is an automated message sent from a no-reply mailbox. Please do not reply to this email.
          </p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body></html>"""


def _build_gift_card_refund_text(greeting, gift_card_code, amount, remaining_amount=None, remaining_method=None):
    amount_str = _money(amount) or f"${float(amount or 0):.2f}"
    lines = [
        f"Hi {greeting},",
        '',
        "Your group class was cancelled. Part of your payment for it was originally made using a gift",
        "card, and since that card's balance has already been spent, it can't be restored directly --",
        f"so we've issued you a brand-new {BRAND_NAME} E-Gift Card for that amount instead, redeemable",
        f"towards any {BRAND_NAME} program.",
        '',
        f"New Gift Card Value: {amount_str}",
        f"Gift Card Code: {gift_card_code}",
        '',
    ]
    if remaining_amount and float(remaining_amount) > 0:
        lines.append(
            f"The remaining {_money(remaining_amount)} of your payment for this class was refunded to "
            f"your original payment method ({_payment_label(remaining_method)})."
        )
        lines.append('')
    lines.extend([
        'Present this code to our staff when booking or paying for a program.',
        '',
        'Please do not reply to this email â€” this mailbox is not monitored.',
        f"Questions? Contact {SUPPORT_EMAIL}",
        '',
        BRAND_NAME,
    ])
    return '\n'.join(lines)


def send_gift_card_refund_credit_email(to_email, first_name, gift_card_code, amount,
                                        remaining_amount=None, remaining_method=None):
    """Fire-and-forget delivery email for a brand-new E-Gift Card minted as
    refund compensation for the gift-card-paid portion of a cancelled group
    class purchase. Kept distinct from send_gift_card_email (the
    purchase-receipt email for a real, money-funded gift card purchase)
    because this one must explain *why* the card exists (class cancellation +
    originally paid via gift card) and, when remaining_amount is given, what
    happened to the rest of the payment (refunded to remaining_method, the
    purchase's original payment method)."""
    try:
        if not to_email or '@' not in to_email:
            logging.warning('email_service: no valid recipient for gift card refund-credit email; skipping')
            return

        greeting = (first_name or '').strip() or 'there'
        subject = _GIFT_CARD_REFUND_EVENT['subject']
        html_body = _build_gift_card_refund_html(greeting, gift_card_code, amount, remaining_amount, remaining_method)
        text_body = _build_gift_card_refund_text(greeting, gift_card_code, amount, remaining_amount, remaining_method)

        client = _get_ses_client()
        if client is None:
            return

        kwargs = {
            'Source': SES_SENDER,
            'Destination': {'ToAddresses': [to_email]},
            'Message': {
                'Subject': {'Data': subject, 'Charset': 'UTF-8'},
                'Body': {
                    'Html': {'Data': html_body, 'Charset': 'UTF-8'},
                    'Text': {'Data': text_body, 'Charset': 'UTF-8'},
                },
            },
        }
        if SES_CONFIG_SET:
            kwargs['ConfigurationSetName'] = SES_CONFIG_SET

        resp = client.send_email(**kwargs)
        logging.info(
            f"email_service: sent gift card refund-credit email to {to_email} "
            f"(MessageId={resp.get('MessageId')})"
        )
    except (BotoCoreError, ClientError) as e:
        logging.error(f'email_service: SES gift card refund-credit send failed: {e}')
    except Exception as e:
        logging.error(f'email_service: unexpected gift card refund-credit error: {e}')
