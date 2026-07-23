# Quick one-liner commands to copy logo.jpg from dev to production EC2
# Copy and paste these commands one by one in PowerShell

# Configuration
$DEV_EC2 = "YOUR_DEV_SERVER_IP"
$PROD_EC2 = "YOUR_PROD_SERVER_IP" 
$KEY = "C:\path\to\your-key.pem"

# Method 1: Direct copy via local machine (recommended)
Write-Host "ðŸ“¥ Downloading logo.jpg from Dev EC2..." -ForegroundColor Yellow
scp -i "$KEY" "root@${DEV_EC2}:/root/sjinc/logo.jpg" "$env:TEMP\logo.jpg"

Write-Host "ðŸ“¤ Uploading logo.jpg to Production EC2..." -ForegroundColor Yellow  
scp -i "$KEY" "$env:TEMP\logo.jpg" "root@${PROD_EC2}:/root/sjinc/logo.jpg"

Write-Host "âœ… Cleaning up temp file..." -ForegroundColor Green
Remove-Item "$env:TEMP\logo.jpg" -Force -ErrorAction SilentlyContinue

Write-Host "ðŸŽ¯ Done! Logo copied successfully." -ForegroundColor Green

# Method 2: Alternative - Direct EC2 to EC2 copy (if you want to run from dev EC2)
Write-Host ""
Write-Host "Alternative method (run this command on Dev EC2):" -ForegroundColor Cyan
Write-Host "scp -i /path/to/key.pem /root/sjinc/logo.jpg root@YOUR_PROD_SERVER_IP:/root/sjinc/logo.jpg" -ForegroundColor Gray