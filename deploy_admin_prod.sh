#!/bin/bash
# Production Deployment Script for SJIC Admin Dashboard

echo "ðŸš€ Deploying SJIC Admin Dashboard to PRODUCTION EC2..."

# Production Configuration
PROD_EC2_IP="YOUR_PROD_SERVER_IP"
DEV_EC2_IP="YOUR_DEV_SERVER_IP" 
EC2_USER="root"
KEY_PATH="C:\\path\\to\\your-key.pem"
ADMIN_PORT="8080"

echo "ðŸ“‹ Production Deployment Configuration:"
echo "  Production EC2: $PROD_EC2_IP"
echo "  Development EC2: $DEV_EC2_IP"
echo "  Admin Port: $ADMIN_PORT"
echo "  SSH Key: $KEY_PATH"

echo ""
echo "ðŸ“¦ Files to deploy to production:"
echo "  âœ“ admin_dashboard.html"
echo "  âœ“ admin_dashboard.css"  
echo "  âœ“ admin_dashboard.js"
echo "  âœ“ admin_server_prod.py (Production Flask app)"
echo "  âœ“ logo.jpg (if exists)"

echo ""
echo "ðŸ”§ Production Deployment Steps:"
echo ""
echo "Step 1: Fix SSH Key Permissions"
echo "  icacls \"$KEY_PATH\" /inheritance:r"
echo "  icacls \"$KEY_PATH\" /grant:r \"%username%:R\""

echo ""
echo "Step 2: Create Production Directory"
echo "  ssh -i \"$KEY_PATH\" $EC2_USER@$PROD_EC2_IP 'mkdir -p ~/sjinc_admin'"

echo ""
echo "Step 3: Install Required Dependencies on Production EC2"
echo "  ssh -i \"$KEY_PATH\" $EC2_USER@$PROD_EC2_IP"
echo "  sudo yum update -y"
echo "  sudo yum install python3 python3-pip -y"
echo "  pip3 install flask mysql-connector-python"
echo "  exit"

echo ""
echo "Step 4: Upload Admin Dashboard Files"
echo "  scp -i \"$KEY_PATH\" admin_dashboard.html $EC2_USER@$PROD_EC2_IP:~/sjinc_admin/"
echo "  scp -i \"$KEY_PATH\" admin_dashboard.css $EC2_USER@$PROD_EC2_IP:~/sjinc_admin/"
echo "  scp -i \"$KEY_PATH\" admin_dashboard.js $EC2_USER@$PROD_EC2_IP:~/sjinc_admin/"
echo "  scp -i \"$KEY_PATH\" admin_server_prod.py $EC2_USER@$PROD_EC2_IP:~/sjinc_admin/"

echo ""
echo "Step 5: Upload Logo (if exists)"
echo "  if [ -f \"logo.jpg\" ]; then"
echo "    scp -i \"$KEY_PATH\" logo.jpg $EC2_USER@$PROD_EC2_IP:~/sjinc_admin/"
echo "  fi"

echo ""
echo "Step 6: Start Production Admin Server"
echo "  ssh -i \"$KEY_PATH\" $EC2_USER@$PROD_EC2_IP"
echo "  cd ~/sjinc_admin"
echo "  python3 admin_server_prod.py"

echo ""
echo "ðŸ” Security Configuration:"
echo "Make sure port $ADMIN_PORT is open in EC2 Security Groups:"
echo "  - Type: Custom TCP Rule"
echo "  - Port: $ADMIN_PORT"
echo "  - Source: 0.0.0.0/0 (or your specific IPs)"

echo ""
echo "ðŸŒ Production URLs:"
echo "  Admin Dashboard: http://$PROD_EC2_IP:$ADMIN_PORT"
echo "  Login Page: http://$PROD_EC2_IP:$ADMIN_PORT/admin"

echo ""
echo "âœ… Quick Copy-Paste Commands for Windows PowerShell:"
echo ""
echo "# 1. Fix SSH key permissions"
echo "icacls \"$KEY_PATH\" /inheritance:r"
echo "icacls \"$KEY_PATH\" /grant:r \"\$env:USERNAME:(R)\""

echo ""
echo "# 2. Create directory and install dependencies"  
echo "ssh -i \"$KEY_PATH\" $EC2_USER@$PROD_EC2_IP 'mkdir -p ~/sjinc_admin && sudo yum update -y && sudo yum install python3 python3-pip -y && pip3 install flask mysql-connector-python'"

echo ""
echo "# 3. Upload all files at once"
echo "scp -i \"$KEY_PATH\" admin_dashboard.html admin_dashboard.css admin_dashboard.js admin_server_prod.py $EC2_USER@$PROD_EC2_IP:~/sjinc_admin/"

echo ""
echo "# 4. Upload logo if it exists"
echo "if (Test-Path \"logo.jpg\") { scp -i \"$KEY_PATH\" logo.jpg $EC2_USER@$PROD_EC2_IP:~/sjinc_admin/ }"

echo ""
echo "# 5. Start the production server"
echo "ssh -i \"$KEY_PATH\" $EC2_USER@$PROD_EC2_IP 'cd ~/sjinc_admin && python3 admin_server_prod.py'"

echo ""
echo "ðŸ”„ To run the server in the background (recommended for production):"
echo "ssh -i \"$KEY_PATH\" $EC2_USER@$PROD_EC2_IP 'cd ~/sjinc_admin && nohup python3 admin_server_prod.py > admin_server.log 2>&1 &'"

echo ""
echo "ðŸ“Š Monitoring Production Server:"
echo "  Check logs: ssh -i \"$KEY_PATH\" $EC2_USER@$PROD_EC2_IP 'tail -f ~/sjinc_admin/admin_server.log'"
echo "  Check if running: ssh -i \"$KEY_PATH\" $EC2_USER@$PROD_EC2_IP 'ps aux | grep admin_server'"
echo "  Stop server: ssh -i \"$KEY_PATH\" $EC2_USER@$PROD_EC2_IP 'pkill -f admin_server_prod.py'"

echo ""
echo "ðŸ”§ Troubleshooting:"
echo "  - If port is blocked: Check EC2 Security Group for port $ADMIN_PORT"
echo "  - If database connection fails: Verify MySQL host YOUR_DEV_RDS_HOST is accessible"
echo "  - If login fails: Ensure admin users have admin_user='Y' in Users table"
echo "  - Check server logs: ~/sjinc_admin/admin_server.log"

echo ""
echo "ðŸŽ¯ After successful deployment, access your production admin dashboard at:"
echo "   http://$PROD_EC2_IP:$ADMIN_PORT"

echo ""
echo "ðŸ“‹ Post-Deployment Checklist:"
echo "  â˜ Admin dashboard loads at http://$PROD_EC2_IP:$ADMIN_PORT"
echo "  â˜ Login page appears correctly"
echo "  â˜ Can login with admin credentials"
echo "  â˜ Database tables are visible"
echo "  â˜ Can view table data"
echo "  â˜ Server is running in background"