# Host Web App on Your EC2 Server

## Step 1: Build the Web App
```bash
# On your local machine - Use your package.json script:
npm run web-build

# This will create a 'dist' folder with your web app
# (This runs: expo export --platform web)
```

## Step 2: Upload to EC2

### Option A: Use Python boto3 directly (Recommended - Simple)
```bash
# Since boto3 is already installed, use Python directly
python3 -c "
import boto3
s3 = boto3.client('s3')
s3.download_file('shauryasjiclogo', 'webapp.tar.gz', '/var/www/html/webapp.tar.gz')
print('Download complete!')
"

# Extract the files
cd /var/www/html
tar -xzf webapp.tar.gz
rm webapp.tar.gz
```

### Option C: Use wget (Works - S3 object is accessible)
```bash
# Download from S3 using direct URL
cd /var/www/html
wget https://shauryasjiclogo.s3.amazonaws.com/webapp.tar.gz

# Extract the files
tar -xzf webapp.tar.gz
rm webapp.tar.gz

# Copy files to nginx default directory
cd /var/www/html
ls -la  # Check what was extracted

# Remove nginx default files first
rm -f /usr/share/nginx/html/index.html /usr/share/nginx/html/404.html /usr/share/nginx/html/50x.html

# Copy ALL your app files to nginx directory
cp -r ./* /usr/share/nginx/html/

# Fix permissions and ownership
chown -R nginx:nginx /usr/share/nginx/html/
chmod -R 755 /usr/share/nginx/html/

# List files to verify
ls -la
cd /usr/share/nginx/html/
ls -la

# Restart nginx to serve your app
systemctl restart nginx
```

### Option D: Fix AWS CLI (Skip - Not needed)
```bash
# Remove old AWS CLI and reinstall AWS CLI v2 (as root user)
yum remove -y awscli

# Install AWS CLI v2
curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "awscliv2.zip"
yum install -y unzip
unzip awscliv2.zip
./aws/install

# Cleanup
rm -rf awscliv2.zip aws/

# Test AWS CLI
/usr/local/bin/aws --version

# Use the new AWS CLI
/usr/local/bin/aws s3 cp s3://shauryasjiclogo/webapp.tar.gz /var/www/html/
```

### Option E: Use Python directly (Alternative)
```bash
# If AWS CLI keeps failing, use Python boto3 directly
python3 -c "
import boto3
import os
s3 = boto3.client('s3')
s3.download_file('shauryasjiclogo', 'webapp.tar.gz', '/var/www/html/webapp.tar.gz')
print('Download complete!')
"
```

## Step 3: Configure Nginx and Fix Permissions
```bash
# Install nginx if not already installed (as root user)
yum update -y
yum install -y nginx

# Fix permissions and ownership
chown -R nginx:nginx /usr/share/nginx/html/
chmod -R 755 /usr/share/nginx/html/

# Make sure there's an index.html file
cd /usr/share/nginx/html/
ls -la

# If no index.html, create a simple one or copy your main file
# Look for your main HTML file (might be named differently)
find . -name "*.html" -type f

# Configure nginx to serve your web app ONLY on port 3000
cat > /etc/nginx/conf.d/webapp.conf << 'EOF'
server {
    listen 3000;
    listen [::]:3000;
    root /usr/share/nginx/html;
    index index.html index.htm;
    server_name _;
    
    location / {
        try_files $uri $uri/ /index.html;
    }
    
    # Handle static assets
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}
EOF

# Remove ALL default nginx configs that might serve on port 80
rm -f /etc/nginx/conf.d/default.conf
rm -f /etc/nginx/sites-enabled/default
rm -f /etc/nginx/sites-available/default

# Backup the main nginx.conf
cp /etc/nginx/nginx.conf /etc/nginx/nginx.conf.backup

# Find and comment out the default server block that listens on port 80
# Comment out the entire server block (lines 37-53)
sed -i '37,53s/^/#/' /etc/nginx/nginx.conf

# Verify the default server block is commented out
grep -n "listen.*80" /etc/nginx/nginx.conf

# Test nginx configuration
nginx -t

# Restart nginx
systemctl restart nginx
systemctl enable nginx

# Check nginx status
systemctl status nginx
```

Your website will be available at: `http://YOUR_DEV_SERVER_IP:3000`
Your API (authentication.py) can run on: `http://YOUR_DEV_SERVER_IP:80`

**To run your Flask API on port 80:**
```bash
# Run your authentication.py Flask app on port 80
python3 authentication.py --host=0.0.0.0 --port=80
# Or if your app uses app.run():
# Modify authentication.py to: app.run(host='0.0.0.0', port=80)
```

**Note**: You'd need to set up SSL/HTTPS for production use.