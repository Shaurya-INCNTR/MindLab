# SJIC Admin Dashboard - Production Deployment Script
# Run this in PowerShell to deploy admin dashboard to production EC2

$PROD_EC2_IP = "YOUR_PROD_SERVER_IP"
$EC2_USER = "root"
$KEY_PATH = "C:\path\to\your-key.pem"
$ADMIN_PORT = "8080"

Write-Host "ðŸš€ Deploying SJIC Admin Dashboard to PRODUCTION..." -ForegroundColor Green
Write-Host ""
Write-Host "ðŸ“‹ Configuration:" -ForegroundColor Yellow
Write-Host "  Production EC2: $PROD_EC2_IP"
Write-Host "  Admin Port: $ADMIN_PORT"
Write-Host "  SSH Key: $KEY_PATH"
Write-Host ""

# Check if required files exist
$required_files = @("admin_dashboard.html", "admin_dashboard.css", "admin_dashboard.js", "admin_server_prod.py")
$missing_files = @()

foreach ($file in $required_files) {
    if (!(Test-Path $file)) {
        $missing_files += $file
    }
}

if ($missing_files.Count -gt 0) {
    Write-Host "âŒ Missing required files:" -ForegroundColor Red
    foreach ($file in $missing_files) {
        Write-Host "  - $file" -ForegroundColor Red
    }
    Write-Host ""
    Write-Host "Please ensure you're running this script from the correct directory." -ForegroundColor Yellow
    exit 1
}

Write-Host "âœ… All required files found!" -ForegroundColor Green
Write-Host ""

# Step 1: Fix SSH Key Permissions
Write-Host "Step 1: Fixing SSH key permissions..." -ForegroundColor Cyan
try {
    icacls "$KEY_PATH" /inheritance:r 2>$null
    icacls "$KEY_PATH" /grant:r "$env:USERNAME:(R)" 2>$null
    Write-Host "âœ… SSH key permissions fixed" -ForegroundColor Green
} catch {
    Write-Host "âš ï¸  Could not fix SSH key permissions automatically" -ForegroundColor Yellow
    Write-Host "Please run these commands manually:" -ForegroundColor Yellow
    Write-Host "  icacls `"$KEY_PATH`" /inheritance:r"
    Write-Host "  icacls `"$KEY_PATH`" /grant:r `"$env:USERNAME:(R)`""
}
Write-Host ""

# Step 2: Test SSH Connection
Write-Host "Step 2: Testing SSH connection to production EC2..." -ForegroundColor Cyan
$ssh_test = ssh -i "$KEY_PATH" -o ConnectTimeout=10 -o BatchMode=yes $EC2_USER@$PROD_EC2_IP "echo 'Connection successful'" 2>$null

if ($LASTEXITCODE -eq 0) {
    Write-Host "âœ… SSH connection successful" -ForegroundColor Green
} else {
    Write-Host "âŒ SSH connection failed" -ForegroundColor Red
    Write-Host "Please check:" -ForegroundColor Yellow
    Write-Host "  - EC2 instance is running"
    Write-Host "  - Security group allows SSH (port 22)"
    Write-Host "  - SSH key path is correct"
    exit 1
}
Write-Host ""

# Step 3: Create directory and install dependencies
Write-Host "Step 3: Setting up production environment..." -ForegroundColor Cyan
$setup_commands = @(
    "mkdir -p ~/sjinc_admin",
    "sudo yum update -y",
    "sudo yum install python3 python3-pip -y",
    "pip3 install flask mysql-connector-python"
)

foreach ($cmd in $setup_commands) {
    Write-Host "  Running: $cmd" -ForegroundColor Gray
    ssh -i "$KEY_PATH" $EC2_USER@$PROD_EC2_IP $cmd
    if ($LASTEXITCODE -ne 0) {
        Write-Host "âš ï¸  Command failed: $cmd" -ForegroundColor Yellow
    }
}
Write-Host "âœ… Production environment setup complete" -ForegroundColor Green
Write-Host ""

# Step 4: Upload files
Write-Host "Step 4: Uploading admin dashboard files..." -ForegroundColor Cyan

$files_to_upload = @("admin_dashboard.html", "admin_dashboard.css", "admin_dashboard.js", "admin_server_prod.py")

# Add logo if it exists
if (Test-Path "logo.jpg") {
    $files_to_upload += "logo.jpg"
    Write-Host "  Found logo.jpg - will upload" -ForegroundColor Gray
}

foreach ($file in $files_to_upload) {
    Write-Host "  Uploading: $file" -ForegroundColor Gray
    scp -i "$KEY_PATH" $file "$EC2_USER@$PROD_EC2_IP`:~/sjinc_admin/"
    if ($LASTEXITCODE -eq 0) {
        Write-Host "    âœ… $file uploaded successfully" -ForegroundColor Green
    } else {
        Write-Host "    âŒ Failed to upload $file" -ForegroundColor Red
    }
}
Write-Host ""

# Step 5: Check port configuration
Write-Host "Step 5: Checking security group configuration..." -ForegroundColor Cyan
Write-Host "âš ï¸  Please ensure port $ADMIN_PORT is open in your EC2 Security Group:" -ForegroundColor Yellow
Write-Host "  - Type: Custom TCP Rule"
Write-Host "  - Port: $ADMIN_PORT"
Write-Host "  - Source: 0.0.0.0/0 (or your specific IP range)"
Write-Host ""

# Step 6: Start the server
Write-Host "Step 6: Starting production admin server..." -ForegroundColor Cyan
Write-Host "ðŸš€ Launching admin server on production EC2..." -ForegroundColor Green
Write-Host ""
Write-Host "ðŸ“Š After server starts, you can access the admin dashboard at:" -ForegroundColor Green
Write-Host "   http://$PROD_EC2_IP`:$ADMIN_PORT" -ForegroundColor Green
Write-Host ""
Write-Host "ðŸ’¡ Server will run in the foreground. Press Ctrl+C to stop." -ForegroundColor Yellow
Write-Host "   To run in background later, use:" -ForegroundColor Yellow
Write-Host "   ssh -i `"$KEY_PATH`" $EC2_USER@$PROD_EC2_IP 'cd ~/sjinc_admin && nohup python3 admin_server_prod.py > admin_server.log 2>&1 &'" -ForegroundColor Gray
Write-Host ""

# Connect to EC2 and start server
ssh -i "$KEY_PATH" $EC2_USER@$PROD_EC2_IP "cd ~/sjinc_admin && python3 admin_server_prod.py"

Write-Host ""
Write-Host "ðŸ”„ Server stopped. To restart in background:" -ForegroundColor Yellow
Write-Host "ssh -i `"$KEY_PATH`" $EC2_USER@$PROD_EC2_IP 'cd ~/sjinc_admin && nohup python3 admin_server_prod.py > admin_server.log 2>&1 &'" -ForegroundColor Gray