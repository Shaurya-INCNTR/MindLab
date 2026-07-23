from flask import Flask, send_from_directory, request, jsonify
import mysql.connector
import logging
import json
import hashlib
import time
import csv
import io

# Configure logging
logging.basicConfig(level=logging.INFO)

app = Flask(__name__)

# Add CORS headers manually (since we're not using flask_cors)
@app.after_request
def after_request(response):
    response.headers.add('Access-Control-Allow-Origin', '*')
    response.headers.add('Access-Control-Allow-Headers', 'Content-Type,Authorization')
    response.headers.add('Access-Control-Allow-Methods', 'GET,PUT,POST,DELETE,OPTIONS')
    return response

import os

# Database configuration — REDACTED. Set these via environment variables;
# no default credentials are shipped in this repo. See README "Configuration".
DB_CONFIG = {
    'host': os.getenv('RDS_HOST'),
    'user': os.getenv('RDS_USER'),
    'password': os.getenv('RDS_PASSWORD'),
    'database': os.getenv('RDS_DB_NAME'),
    'port': int(os.getenv('RDS_PORT', '3306')),
    'charset': 'utf8mb4',
    'collation': 'utf8mb4_unicode_ci'
}

def get_db_connection():
    """Get database connection"""
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        return connection
    except mysql.connector.Error as err:
        logging.error(f"Database connection error: {err}")
        return None

# ===== STATIC FILE ROUTES =====

@app.route('/admin')
@app.route('/admin/')
def admin_dashboard():
    """Serve the admin dashboard HTML file"""
    try:
        return send_from_directory('.', 'admin_dashboard.html')
    except Exception as e:
        logging.error(f"Error serving admin dashboard: {e}")
        return "Admin dashboard not found", 404

@app.route('/admin_dashboard.css')
def admin_css():
    """Serve the admin dashboard CSS file"""
    try:
        return send_from_directory('.', 'admin_dashboard.css', mimetype='text/css')
    except Exception as e:
        logging.error(f"Error serving admin CSS: {e}")
        return "CSS file not found", 404

@app.route('/admin_dashboard.js')
def admin_js():
    """Serve the admin dashboard JavaScript file"""
    try:
        return send_from_directory('.', 'admin_dashboard.js', mimetype='application/javascript')
    except Exception as e:
        logging.error(f"Error serving admin JS: {e}")
        return "JavaScript file not found", 404

# ===== API ENDPOINTS =====

@app.route('/admin/login', methods=['POST'])
def admin_login():
    """Admin login endpoint for dashboard"""
    try:
        data = request.get_json()
        username = data.get('username')
        password = data.get('password')
        
        if not username or not password:
            return jsonify({'success': False, 'error': 'Username and password required'}), 400
        
        conn = get_db_connection()
        if not conn:
            return jsonify({'success': False, 'error': 'Database connection failed'}), 500
            
        cursor = conn.cursor(dictionary=True)
        
        # Check for admin user
        cursor.execute("""
            SELECT users_id, firstname, lastname, email, username, password, admin_user
            FROM Users 
            WHERE (username = %s OR email = %s) AND admin_user = 'Y'
        """, (username, username))
        
        user = cursor.fetchone()
        cursor.close()
        conn.close()
        
        if not user:
            return jsonify({'success': False, 'error': 'Invalid credentials or insufficient privileges'}), 401
        
        # Simple password check (you should use proper hashing in production)
        if user['password'] != password:
            return jsonify({'success': False, 'error': 'Invalid credentials'}), 401
        
        # Generate a simple token (use JWT in production)
        token = hashlib.md5(f"{user['users_id']}{time.time()}".encode()).hexdigest()
        
        return jsonify({
            'success': True,
            'token': token,
            'user': {
                'id': user['users_id'],
                'name': f"{user['firstname']} {user['lastname']}",
                'email': user['email'],
                'username': user['username']
            }
        }), 200
        
    except Exception as e:
        logging.error(f"Admin login error: {e}")
        return jsonify({'success': False, 'error': 'Login failed'}), 500

@app.route('/admin/tables', methods=['GET'])
def get_admin_tables():
    """Get all database tables with record counts"""
    try:
        # Simple auth check
        auth_header = request.headers.get('Authorization')
        if not auth_header or not auth_header.startswith('Bearer '):
            return jsonify({'error': 'Unauthorized'}), 401
        
        conn = get_db_connection()
        if not conn:
            return jsonify({'error': 'Database connection failed'}), 500
            
        cursor = conn.cursor(dictionary=True)
        
        # Get all tables with record counts
        cursor.execute("""
            SELECT 
                TABLE_NAME as name,
                TABLE_ROWS as record_count,
                TABLE_COMMENT as comment
            FROM INFORMATION_SCHEMA.TABLES 
            WHERE TABLE_SCHEMA = 'sjincdb' 
            AND TABLE_TYPE = 'BASE TABLE'
            ORDER BY TABLE_NAME
        """)
        
        tables = cursor.fetchall()
        
        # Get actual record counts
        for table in tables:
            try:
                cursor.execute(f"SELECT COUNT(*) as count FROM `{table['name']}`")
                result = cursor.fetchone()
                table['record_count'] = result['count'] if result else 0
            except:
                table['record_count'] = 0
        
        cursor.close()
        conn.close()
        
        return jsonify({'tables': tables}), 200
        
    except Exception as e:
        logging.error(f"Error getting tables: {e}")
        return jsonify({'error': 'Failed to get tables'}), 500

@app.route('/admin/table/<table_name>', methods=['GET'])
def get_table_data(table_name):
    """Get data from a specific table with pagination"""
    try:
        # Auth check
        auth_header = request.headers.get('Authorization')
        if not auth_header or not auth_header.startswith('Bearer '):
            return jsonify({'error': 'Unauthorized'}), 401
        
        # Validate table name
        if not table_name.replace('_', '').replace('-', '').isalnum():
            return jsonify({'error': 'Invalid table name'}), 400
        
        page = int(request.args.get('page', 1))
        limit = int(request.args.get('limit', 10))
        search = request.args.get('search', '')
        
        offset = (page - 1) * limit
        
        conn = get_db_connection()
        if not conn:
            return jsonify({'error': 'Database connection failed'}), 500
            
        cursor = conn.cursor(dictionary=True)
        
        # Check if table exists
        cursor.execute("""
            SELECT COUNT(*) as count FROM INFORMATION_SCHEMA.TABLES 
            WHERE TABLE_SCHEMA = 'sjincdb' AND TABLE_NAME = %s
        """, (table_name,))
        if cursor.fetchone()['count'] == 0:
            return jsonify({'error': 'Table not found'}), 404
        
        # Get table columns
        cursor.execute("""
            SELECT COLUMN_NAME as column_name, DATA_TYPE as data_type, 
                   IS_NULLABLE as is_nullable, COLUMN_DEFAULT as column_default,
                   COLUMN_KEY as column_key, EXTRA as extra
            FROM INFORMATION_SCHEMA.COLUMNS 
            WHERE TABLE_SCHEMA = 'sjincdb' AND TABLE_NAME = %s
            ORDER BY ORDINAL_POSITION
        """, (table_name,))
        columns = cursor.fetchall()
        
        # Build search condition
        search_condition = ""
        search_params = []
        if search:
            search_columns = [col['column_name'] for col in columns if col['data_type'] in ['varchar', 'text', 'char']]
            if search_columns:
                search_parts = []
                for col in search_columns[:5]:  # Limit to first 5 text columns
                    search_parts.append(f"`{col}` LIKE %s")
                    search_params.append(f"%{search}%")
                search_condition = f"WHERE {' OR '.join(search_parts)}"
        
        # Get total count
        count_query = f"SELECT COUNT(*) as total FROM `{table_name}` {search_condition}"
        cursor.execute(count_query, search_params)
        total = cursor.fetchone()['total']
        
        # Get data
        data_query = f"SELECT * FROM `{table_name}` {search_condition} LIMIT %s OFFSET %s"
        cursor.execute(data_query, search_params + [limit, offset])
        data = cursor.fetchall()
        
        cursor.close()
        conn.close()
        
        return jsonify({
            'data': data,
            'columns': columns,
            'total': total,
            'page': page,
            'limit': limit
        }), 200
        
    except Exception as e:
        logging.error(f"Error getting table data: {e}")
        return jsonify({'error': 'Failed to get table data'}), 500

@app.route('/admin/stats', methods=['GET'])
def get_admin_stats():
    """Get dashboard statistics"""
    try:
        # Auth check
        auth_header = request.headers.get('Authorization')
        if not auth_header or not auth_header.startswith('Bearer '):
            return jsonify({'error': 'Unauthorized'}), 401
        
        conn = get_db_connection()
        if not conn:
            return jsonify({'error': 'Database connection failed'}), 500
            
        cursor = conn.cursor(dictionary=True)
        
        stats = {}
        
        # Get total tables
        cursor.execute("""
            SELECT COUNT(*) as count FROM INFORMATION_SCHEMA.TABLES 
            WHERE TABLE_SCHEMA = 'sjincdb' AND TABLE_TYPE = 'BASE TABLE'
        """)
        stats['totalTables'] = cursor.fetchone()['count']
        
        # Get total users
        try:
            cursor.execute("SELECT COUNT(*) as count FROM Users")
            stats['totalUsers'] = cursor.fetchone()['count']
        except:
            stats['totalUsers'] = 0
        
        # Get total tournaments
        try:
            cursor.execute("SELECT COUNT(*) as count FROM Tournament")
            stats['totalTournaments'] = cursor.fetchone()['count']
        except:
            stats['totalTournaments'] = 0
        
        cursor.close()
        conn.close()
        
        return jsonify(stats), 200
        
    except Exception as e:
        logging.error(f"Error getting stats: {e}")
        return jsonify({'error': 'Failed to get statistics'}), 500

@app.route('/')
def home():
    """Redirect root to admin dashboard"""
    return admin_dashboard()

if __name__ == '__main__':
    print("ðŸš€ Starting  Dashboard Server...")
    print("ðŸ“Š Dashboard will be available at: http://YOUR_DEV_SERVER_IP/admin")
    print("ðŸ” Make sure you have admin users with admin_user='Y' in your database")
    print("ðŸ”¥ Running on port 80 (requires sudo)")
    
    # Run on port 80 (standard HTTP port) - requires sudo
    app.run(host='0.0.0.0', port=80, debug=False, threaded=True)