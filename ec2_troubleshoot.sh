# Quick troubleshooting commands for EC2

# 1. Check if admin server is running
sudo netstat -tlnp | grep :8080
sudo netstat -tlnp | grep :80

# 2. Test local connectivity
curl -I http://localhost:8080
curl -I http://localhost:80

# 3. Check firewall rules
sudo iptables -L

# 4. Test database connection
python3 -c "
import mysql.connector
try:
    # REDACTED — fill in your own RDS credentials (or read from env vars)
    conn = mysql.connector.connect(
        host='YOUR_DEV_RDS_HOST',
        user='YOUR_DB_USER',
        password='YOUR_DB_PASSWORD',
        database='YOUR_DB_NAME'
    )
    print('âœ… Database connection successful!')
    conn.close()
except Exception as e:
    print(f'âŒ Database error: {e}')
"

# 5. Run admin server with verbose output
python3 -u admin_server.py

# 6. Alternative: Run on port 80 with sudo
sudo python3 admin_server_port80.py