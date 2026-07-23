#!/bin/bash
# EC2 Setup Script for  Dashboard

echo "🚀 Setting up  Dashboard on EC2..."

# Update system
echo "📦 Updating system packages..."
sudo yum update -y

# Install Python 3 and pip if not already installed
echo "🐍 Installing Python 3 and pip..."
sudo yum install python3 python3-pip -y

# Install MySQL client (if needed)
echo "🗄️ Installing MySQL client..."
sudo yum install mysql -y

# Create admin directory
echo "📁 Creating admin directory..."
mkdir -p ~/mindlab_admin
cd ~/mindlab_admin

# Install Python packages
echo "📚 Installing Python packages..."
pip3 install Flask==2.3.3 mysql-connector-python==8.1.0

# Alternative installation method if pip3 doesn't work
echo "📚 If above failed, trying alternative installation..."
python3 -m pip install Flask==2.3.3 mysql-connector-python==8.1.0

echo ""
echo "✅ Setup complete!"
echo ""
echo "📋 Next steps:"
echo "1. Upload your admin dashboard files to ~/mindlab_admin/"
echo "2. Update database credentials in admin_server.py"
echo "3. Run: python3 admin_server.py"
echo "4. Access dashboard at: http://YOUR_EC2_IP:8080"
echo ""
echo "🔧 Manual package installation (if needed):"
echo "sudo yum install python3-devel mysql-devel -y"
echo "pip3 install --user Flask mysql-connector-python"