from flask import Flask, send_from_directory, request, jsonify
import mysql.connector
import logging
import json
import hashlib
import time
import csv
import io
import os

# Configure logging
logging.basicConfig(level=logging.INFO)

app = Flask(__name__)

# Add CORS headers manually (since we're not using flask_cors)
@app.after_request
def after_request(response):
    response.headers['Access-Control-Allow-Origin'] = '*'
    response.headers['Access-Control-Allow-Headers'] = 'Content-Type,Authorization'
    response.headers['Access-Control-Allow-Methods'] = 'GET,PUT,POST,DELETE,OPTIONS'
    return response

# Database configuration for PRODUCTION — REDACTED. Set these via environment
# variables; no default credentials are shipped in this repo. See README "Configuration".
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

@app.route('/')
@app.route('/admin')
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

@app.route('/logo.jpg')
def logo_image():
    """Serve the logo image file"""
    try:
        return send_from_directory('.', 'logo.jpg', mimetype='image/jpeg')
    except Exception as e:
        logging.error(f"Error serving logo image: {e}")
        return "Logo image not found", 404

@app.route('/<path:filename>')
def serve_static_files(filename):
    """Serve other static files (images, etc.)"""
    try:
        # Security check - only allow certain file types
        allowed_extensions = {'.jpg', '.jpeg', '.png', '.gif', '.ico', '.svg', '.css', '.js', '.html'}
        file_ext = '.' + filename.split('.')[-1].lower() if '.' in filename else ''
        
        if file_ext not in allowed_extensions:
            return "File type not allowed", 403
            
        return send_from_directory('.', filename)
    except Exception as e:
        logging.error(f"Error serving static file {filename}: {e}")
        return "File not found", 404

# ===== API ENDPOINTS =====

@app.route('/admin/login', methods=['POST', 'OPTIONS'])
def admin_login():
    """Admin login endpoint for dashboard"""
    if request.method == 'OPTIONS':
        return jsonify({'status': 'ok'}), 200
    try:
        data = request.get_json()
        print(f"Login request data: {data}")
        
        username = data.get('username')
        password = data.get('password')
        
        print(f"Login attempt for user: {username}")
        
        if not username or not password:
            return jsonify({'success': False, 'error': 'Username and password required'}), 400
        
        conn = get_db_connection()
        if not conn:
            print("Database connection failed!")
            return jsonify({'success': False, 'error': 'Database connection failed'}), 500
            
        print("Database connection successful")
            
        cursor = conn.cursor(dictionary=True)
        
        # Check for admin user
        print(f"Executing query for user: {username}")
        cursor.execute("""
            SELECT users_id, firstname, lastname, email, username, password, admin_user
            FROM Users 
            WHERE (username = %s OR email = %s) AND admin_user = 'Y'
        """, (username, username))
        
        user = cursor.fetchone()
        print(f"User found: {user is not None}")
        if user:
            print(f"User details: {user['username']}, admin: {user['admin_user']}")
        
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
        auth_header = request.headers.get('Authorization')
        if not auth_header or not auth_header.startswith('Bearer '):
            return jsonify({'error': 'Unauthorized'}), 401
        
        conn = get_db_connection()
        if not conn:
            return jsonify({'error': 'Database connection failed'}), 500
            
        cursor = conn.cursor(dictionary=True)
        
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
        auth_header = request.headers.get('Authorization')
        if not auth_header or not auth_header.startswith('Bearer '):
            return jsonify({'error': 'Unauthorized'}), 401
        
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
        
        cursor.execute("""
            SELECT COUNT(*) as count FROM INFORMATION_SCHEMA.TABLES 
            WHERE TABLE_SCHEMA = 'sjincdb' AND TABLE_NAME = %s
        """, (table_name,))
        if cursor.fetchone()['count'] == 0:
            return jsonify({'error': 'Table not found'}), 404
        
        cursor.execute("""
            SELECT COLUMN_NAME as column_name, DATA_TYPE as data_type, 
                   IS_NULLABLE as is_nullable, COLUMN_DEFAULT as column_default,
                   COLUMN_KEY as column_key, EXTRA as extra
            FROM INFORMATION_SCHEMA.COLUMNS 
            WHERE TABLE_SCHEMA = 'sjincdb' AND TABLE_NAME = %s
            ORDER BY ORDINAL_POSITION
        """, (table_name,))
        columns = cursor.fetchall()
        
        search_condition = ""
        search_params = []
        if search:
            search_columns = [col['column_name'] for col in columns if col['data_type'] in ['varchar', 'text', 'char']]
            if search_columns:
                search_parts = []
                for col in search_columns[:5]:
                    search_parts.append(f"`{col}` LIKE %s")
                    search_params.append(f"%{search}%")
                search_condition = f"WHERE {' OR '.join(search_parts)}"
        
        count_query = f"SELECT COUNT(*) as total FROM `{table_name}` {search_condition}"
        cursor.execute(count_query, search_params)
        total = cursor.fetchone()['total']
        
        data_query = f"SELECT * FROM `{table_name}` {search_condition} LIMIT %s OFFSET %s"
        cursor.execute(data_query, search_params + [limit, offset])
        data = cursor.fetchall()
        
        for row in data:
            for key, value in row.items():
                if hasattr(value, 'total_seconds'):
                    hours, remainder = divmod(int(value.total_seconds()), 3600)
                    minutes, seconds = divmod(remainder, 60)
                    row[key] = f"{hours:02d}:{minutes:02d}:{seconds:02d}"
                elif hasattr(value, 'strftime'):
                    row[key] = value.isoformat()
                elif isinstance(value, (bytes, bytearray)):
                    row[key] = value.decode('utf-8', errors='ignore')
        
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
        auth_header = request.headers.get('Authorization')
        if not auth_header or not auth_header.startswith('Bearer '):
            return jsonify({'error': 'Unauthorized'}), 401
        
        conn = get_db_connection()
        if not conn:
            return jsonify({'error': 'Database connection failed'}), 500
            
        cursor = conn.cursor(dictionary=True)
        
        stats = {}
        
        cursor.execute("""
            SELECT COUNT(*) as count FROM INFORMATION_SCHEMA.TABLES 
            WHERE TABLE_SCHEMA = 'sjincdb' AND TABLE_TYPE = 'BASE TABLE'
        """)
        stats['totalTables'] = cursor.fetchone()['count']
        
        try:
            cursor.execute("SELECT COUNT(*) as count FROM Users")
            stats['totalUsers'] = cursor.fetchone()['count']
        except:
            stats['totalUsers'] = 0
        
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

@app.route('/admin/table/<table_name>/schema', methods=['GET'])
def get_table_schema(table_name):
    try:
        conn = mysql.connector.connect(**DB_CONFIG)
        cursor = conn.cursor(dictionary=True)
        
        query = """
        SELECT 
            COLUMN_NAME as name,
            DATA_TYPE as type,
            IS_NULLABLE as nullable,
            COLUMN_DEFAULT as default_value,
            EXTRA as extra,
            COLUMN_KEY as key_type,
            CHARACTER_MAXIMUM_LENGTH as max_length,
            COLUMN_COMMENT as comment
        FROM information_schema.COLUMNS 
        WHERE TABLE_SCHEMA = %s AND TABLE_NAME = %s
        ORDER BY ORDINAL_POSITION
        """
        
        cursor.execute(query, (DB_CONFIG['database'], table_name))
        columns = cursor.fetchall()
        
        formatted_columns = []
        for col in columns:
            formatted_columns.append({
                'column_name': col['name'],
                'data_type': col['type'],
                'is_nullable': col['nullable'],
                'column_default': col['default_value'],
                'extra': col['extra'],
                'is_primary_key': col['key_type'] == 'PRI',
                'is_auto_increment': 'auto_increment' in (col['extra'] or '').lower(),
                'character_maximum_length': col['max_length'],
                'column_comment': col['comment']
            })
        
        cursor.close()
        conn.close()
        
        return jsonify({'columns': formatted_columns}), 200
        
    except Exception as e:
        logging.error(f"Error getting schema for table {table_name}: {e}")
        return jsonify({'error': f'Failed to get schema for table {table_name}'}), 500

@app.route('/admin/table/<table_name>/record', methods=['POST', 'OPTIONS'])
def create_record(table_name):
    """Create a new record in the specified table"""
    if request.method == 'OPTIONS':
        return jsonify({'status': 'ok'}), 200
        
    try:
        logging.info(f"POST request received for table: {table_name}")
        
        auth_header = request.headers.get('Authorization')
        if not auth_header or not auth_header.startswith('Bearer '):
            return jsonify({'error': 'Unauthorized'}), 401
        
        if not table_name.replace('_', '').replace('-', '').isalnum():
            return jsonify({'error': 'Invalid table name'}), 400
        
        data = request.get_json()
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        conn = mysql.connector.connect(**DB_CONFIG)
        cursor = conn.cursor()
        
        cursor.execute("""
            SELECT COLUMN_NAME, IS_NULLABLE, EXTRA
            FROM INFORMATION_SCHEMA.COLUMNS 
            WHERE TABLE_SCHEMA = %s AND TABLE_NAME = %s
        """, (DB_CONFIG['database'], table_name))
        columns_info = cursor.fetchall()
        
        valid_columns = []
        values = []
        
        for column_name, is_nullable, extra in columns_info:
            if 'auto_increment' not in extra.lower():
                if column_name in data:
                    valid_columns.append(f"`{column_name}`")
                    values.append(data[column_name] if data[column_name] != '' else None)
                elif is_nullable == 'NO':
                    cursor.close()
                    conn.close()
                    return jsonify({'error': f'Required field missing: {column_name}'}), 400
        
        if not valid_columns:
            cursor.close()
            conn.close()
            return jsonify({'error': 'No valid data to insert'}), 400
        
        placeholders = ', '.join(['%s'] * len(values))
        insert_query = f"""
            INSERT INTO `{table_name}` ({', '.join(valid_columns)})
            VALUES ({placeholders})
        """
        
        cursor.execute(insert_query, values)
        conn.commit()
        
        new_id = cursor.lastrowid
        cursor.close()
        conn.close()
        
        return jsonify({
            'success': True,
            'message': 'Record created successfully',
            'id': new_id
        }), 201
        
    except Exception as e:
        logging.error(f"Error creating record: {e}")
        return jsonify({'error': f'Failed to create record: {str(e)}'}), 500

@app.route('/admin/table/<table_name>/record', methods=['PUT', 'OPTIONS'])
def update_record(table_name):
    """Update a record in the specified table"""
    if request.method == 'OPTIONS':
        return jsonify({'status': 'ok'}), 200
        
    try:
        logging.info(f"PUT request received for table: {table_name}")
        
        auth_header = request.headers.get('Authorization')
        if not auth_header or not auth_header.startswith('Bearer '):
            return jsonify({'error': 'Unauthorized'}), 401
        
        if not table_name.replace('_', '').replace('-', '').isalnum():
            return jsonify({'error': 'Invalid table name'}), 400
        
        data = request.get_json()
        if not data or 'primaryKey' not in data:
            return jsonify({'error': 'No data or primary key provided'}), 400
        
        primary_key = data.pop('primaryKey')
        
        conn = mysql.connector.connect(**DB_CONFIG)
        cursor = conn.cursor()
        
        set_clauses = []
        values = []
        
        for column, value in data.items():
            if column != 'primaryKey':
                set_clauses.append(f"`{column}` = %s")
                values.append(value if value != '' else None)
        
        if not set_clauses:
            return jsonify({'error': 'No data to update'}), 400
        
        where_clauses = []
        for key, value in primary_key.items():
            where_clauses.append(f"`{key}` = %s")
            values.append(value)
        
        update_query = f"""
            UPDATE `{table_name}` 
            SET {', '.join(set_clauses)}
            WHERE {' AND '.join(where_clauses)}
        """
        
        cursor.execute(update_query, values)
        conn.commit()
        
        affected_rows = cursor.rowcount
        cursor.close()
        conn.close()
        
        if affected_rows == 0:
            return jsonify({'error': 'Record not found or no changes made'}), 404
        
        return jsonify({
            'success': True,
            'message': 'Record updated successfully',
            'affected_rows': affected_rows
        }), 200
        
    except Exception as e:
        logging.error(f"Error updating record: {e}")
        return jsonify({'error': f'Failed to update record: {str(e)}'}), 500

@app.route('/admin/table/<table_name>/record', methods=['DELETE', 'OPTIONS'])
def delete_record(table_name):
    """Delete a record from the specified table"""
    if request.method == 'OPTIONS':
        return jsonify({'status': 'ok'}), 200
        
    try:
        auth_header = request.headers.get('Authorization')
        if not auth_header or not auth_header.startswith('Bearer '):
            return jsonify({'error': 'Unauthorized'}), 401
        
        if not table_name.replace('_', '').replace('-', '').isalnum():
            return jsonify({'error': 'Invalid table name'}), 400
        
        data = request.get_json()
        if not data or 'primaryKey' not in data:
            return jsonify({'error': 'Primary key required'}), 400
        
        primary_key = data['primaryKey']
        
        conn = mysql.connector.connect(**DB_CONFIG)
        cursor = conn.cursor()
        
        where_clauses = []
        values = []
        
        for key, value in primary_key.items():
            where_clauses.append(f"`{key}` = %s")
            values.append(value)
        
        delete_query = f"""
            DELETE FROM `{table_name}` 
            WHERE {' AND '.join(where_clauses)}
        """
        
        cursor.execute(delete_query, values)
        conn.commit()
        
        affected_rows = cursor.rowcount
        cursor.close()
        conn.close()
        
        if affected_rows == 0:
            return jsonify({'error': 'Record not found'}), 404
        
        return jsonify({
            'success': True,
            'message': 'Record deleted successfully',
            'affected_rows': affected_rows
        }), 200
        
    except Exception as e:
        logging.error(f"Error deleting record: {e}")
        return jsonify({'error': f'Failed to delete record: {str(e)}'}), 500

@app.route('/admin/table/<table_name>/export', methods=['GET'])
def export_table(table_name):
    """Export table data as CSV"""
    try:
        auth_header = request.headers.get('Authorization')
        if not auth_header or not auth_header.startswith('Bearer '):
            return jsonify({'error': 'Unauthorized'}), 401
        
        if not table_name.replace('_', '').replace('-', '').isalnum():
            return jsonify({'error': 'Invalid table name'}), 400
        
        conn = mysql.connector.connect(**DB_CONFIG)
        cursor = conn.cursor(dictionary=True)
        
        cursor.execute(f"SELECT * FROM `{table_name}`")
        data = cursor.fetchall()
        
        cursor.close()
        conn.close()
        
        if not data:
            return jsonify({'error': 'No data to export'}), 404
        
        output = io.StringIO()
        writer = csv.DictWriter(output, fieldnames=data[0].keys())
        writer.writeheader()
        writer.writerows(data)
        
        csv_content = output.getvalue()
        output.close()
        
        response = app.response_class(
            csv_content,
            mimetype='text/csv',
            headers={'Content-Disposition': f'attachment; filename={table_name}.csv'}
        )
        
        return response
        
    except Exception as e:
        logging.error(f"Error exporting table: {e}")
        return jsonify({'error': f'Failed to export table: {str(e)}'}), 500

if __name__ == '__main__':
    print("ðŸš€ Starting SJIC Admin Dashboard Server - PRODUCTION MODE...")
    print("ðŸ“Š Dashboard will be available at: http://YOUR_PROD_SERVER_IP:8080")
    print("ðŸ” Make sure you have admin users with admin_user='Y' in your database")
    
    # Run on port 8080 for internet access
    app.run(host='0.0.0.0', port=8080, debug=False, threaded=True)