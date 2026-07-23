"""
activity_log.py
----------------
Staff activity audit log. Cross-cutting infrastructure, mirroring the
session_auth.py module pattern (see create_staff_activity_log_schema.sql
for the table this writes to).

Records every CREATE/UPDATE/DELETE performed by a staff member through an
admin route: who did it (name, email, user id), where from (IP), when, and
a human-readable description of what changed.

Public API:
  configure(get_db_connection_fn)
  get_client_ip(req) -> str
  log_staff_activity(action_type, resource_type, resource_id, description,
                      actor_user_id=None, actor_email=None,
                      old_values=None, new_values=None)
"""

import json
import logging
from flask import request

_get_db_connection = None

# Never persist these fields, even if a route passes them through old/new_values.
_REDACT_KEYS = {'password', 'new_password', 'old_password', 'confirm_password'}


def configure(get_db_connection_fn):
    """Wire in the app's get_db_connection() so this module can open
    its own short-lived connections, matching session_auth.configure()."""
    global _get_db_connection
    _get_db_connection = get_db_connection_fn


def get_client_ip(req):
    """Resolve client IP, preferring X-Forwarded-For if present (reverse proxy)."""
    forwarded = req.headers.get('X-Forwarded-For')
    if forwarded:
        return forwarded.split(',')[0].strip()
    return req.remote_addr


def _redact(values):
    if not values:
        return None
    return {k: ('[REDACTED]' if k.lower() in _REDACT_KEYS else v) for k, v in values.items()}


def _lookup_staff(actor_user_id=None, actor_email=None):
    """Resolve (users_id, firstname, lastname, email) for the staff member who
    performed the action. Falls back to request.current_user (set by
    @require_auth/@require_admin) if no explicit actor is given."""
    if not actor_user_id and not actor_email:
        current = getattr(request, 'current_user', None)
        if current:
            actor_user_id = current.get('users_id')

    if not actor_user_id and not actor_email:
        return None, None, None, None

    conn = _get_db_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        if actor_user_id:
            cursor.execute(
                "SELECT users_id, firstname, lastname, email FROM Users WHERE users_id = %s",
                (actor_user_id,)
            )
        else:
            cursor.execute(
                "SELECT users_id, firstname, lastname, email FROM Users WHERE email = %s",
                (actor_email,)
            )
        row = cursor.fetchone()
    finally:
        cursor.close()
        conn.close()

    if not row:
        return actor_user_id, None, None, actor_email
    return row['users_id'], row['firstname'], row['lastname'], row['email']


def log_staff_activity(action_type, resource_type, resource_id, description,
                        actor_user_id=None, actor_email=None,
                        old_values=None, new_values=None):
    """Insert a row into staff_activity_log. Best-effort: never raises, so a
    logging failure can never break the calling request."""
    try:
        staff_user_id, firstname, lastname, email = _lookup_staff(actor_user_id, actor_email)
        ip_address = get_client_ip(request)

        conn = _get_db_connection()
        cursor = conn.cursor()
        try:
            cursor.execute("""
                INSERT INTO staff_activity_log
                    (staff_user_id, staff_firstname, staff_lastname, staff_email,
                     ip_address, action_type, resource_type, resource_id, description,
                     old_values, new_values)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """, (
                staff_user_id, firstname, lastname, email, ip_address,
                action_type, resource_type,
                str(resource_id) if resource_id is not None else None,
                description,
                json.dumps(_redact(old_values)) if old_values else None,
                json.dumps(_redact(new_values)) if new_values else None,
            ))
            conn.commit()
        finally:
            cursor.close()
            conn.close()
    except Exception as e:
        logging.error(f"activity_log: failed to record staff activity: {e}")
