"""
session_auth.py
----------------
Session-token authentication helpers. Cross-cutting infrastructure shared
by Private Lesson and Group Lesson routes (see create_user_sessions_schema.sql
for the rationale).

Token shape: an opaque, high-entropy string (secrets.token_urlsafe) handed
to the client once at login. Only SHA-256(token) is ever persisted, so a
database read alone can never yield a usable credential.

Public API:
  configure(get_db_connection_fn)
  create_session(users_id, user_type, is_admin, user_agent=None) -> token
  get_current_user(req) -> {'users_id', 'user_type', 'is_admin'} | None
  require_auth(f)   -> decorator; 401 if no valid session, else sets request.current_user
  require_admin(f)  -> decorator; implies require_auth, 403 if not admin
  revoke_session(token) -> bool
"""

import hashlib
import secrets
import logging
import datetime
from functools import wraps
from flask import request, jsonify

_get_db_connection = None

SESSION_LIFETIME_DAYS = 30

# Sliding idle timeout: a token also goes invalid if unused for this long,
# even though expires_at (the absolute backstop above) hasn't been reached.
SESSION_IDLE_TIMEOUT_MINUTES = 60


def configure(get_db_connection_fn):
    """Wire in the app's get_db_connection() so this module can open
    its own short-lived connections, matching email_service.configure()."""
    global _get_db_connection
    _get_db_connection = get_db_connection_fn


def _hash_token(token):
    return hashlib.sha256(token.encode('utf-8')).hexdigest()


def create_session(users_id, user_type, is_admin, user_agent=None):
    """Create a new session row and return the raw bearer token."""
    token = secrets.token_urlsafe(32)
    token_hash = _hash_token(token)
    expires_at = datetime.datetime.utcnow() + datetime.timedelta(days=SESSION_LIFETIME_DAYS)

    conn = _get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            """INSERT INTO user_sessions
                   (token_hash, users_id, user_type, is_admin, expires_at, user_agent)
               VALUES (%s, %s, %s, %s, %s, %s)""",
            (token_hash, users_id, user_type, 1 if is_admin else 0, expires_at,
             (user_agent or '')[:255])
        )
        conn.commit()
    finally:
        cursor.close()
        conn.close()
    return token


def _lookup_session(token):
    token_hash = _hash_token(token)
    conn = _get_db_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            """SELECT session_id, users_id, user_type, is_admin, expires_at, revoked_at, last_seen_at
               FROM user_sessions WHERE token_hash = %s""",
            (token_hash,)
        )
        row = cursor.fetchone()
        now = datetime.datetime.utcnow()
        if not row or row['revoked_at'] is not None or row['expires_at'] <= now:
            return None
        idle_cutoff = now - datetime.timedelta(minutes=SESSION_IDLE_TIMEOUT_MINUTES)
        if row['last_seen_at'] <= idle_cutoff:
            return None
        try:
            cursor.execute(
                "UPDATE user_sessions SET last_seen_at = NOW() WHERE session_id = %s",
                (row['session_id'],)
            )
            conn.commit()
        except Exception:
            pass
        return row
    finally:
        cursor.close()
        conn.close()


def get_current_user(req):
    """Validate the Authorization: Bearer <token> header on `req`.
    Returns {'users_id', 'user_type', 'is_admin'} or None. Never raises."""
    auth_header = req.headers.get('Authorization', '')
    if not auth_header.startswith('Bearer '):
        return None
    token = auth_header[len('Bearer '):].strip()
    if not token:
        return None
    try:
        row = _lookup_session(token)
    except Exception as e:
        logging.error(f"session_auth: error validating token: {e}")
        return None
    if not row:
        return None
    return {
        'users_id': row['users_id'],
        'user_type': row['user_type'],
        'is_admin': bool(row['is_admin']),
    }


def require_auth(f):
    @wraps(f)
    def wrapper(*args, **kwargs):
        user = get_current_user(request)
        if not user:
            return jsonify({'error': 'Authentication required'}), 401
        request.current_user = user
        return f(*args, **kwargs)
    return wrapper


def require_admin(f):
    @wraps(f)
    @require_auth
    def wrapper(*args, **kwargs):
        if not request.current_user.get('is_admin'):
            return jsonify({'error': 'Admin access required'}), 403
        return f(*args, **kwargs)
    return wrapper


def revoke_session(token):
    """Mark a session as revoked. Returns True if a row was updated."""
    if not token:
        return False
    conn = _get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            "UPDATE user_sessions SET revoked_at = NOW() WHERE token_hash = %s AND revoked_at IS NULL",
            (_hash_token(token),)
        )
        affected = cursor.rowcount
        conn.commit()
    finally:
        cursor.close()
        conn.close()
    return affected > 0
