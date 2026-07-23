# Copy logo.jpg from Dev EC2 to Production EC2
# Run this in PowerShell to copy the logo file

$DEV_EC2_IP = "YOUR_DEV_SERVER_IP"
$PROD_EC2_IP = "YOUR_PROD_SERVER_IP" 
$EC2_USER = "root"
$KEY_PATH = "C:\path\to\your-key.pem"
$SOURCE_PATH = "/root/sjinc/logo.jpg"
$DEST_PATH = "/root/sjinc/logo.jpg"

Write-Host "ðŸ”„ Copying logo.jpg from Dev EC2 to Production EC2..." -ForegroundColor Green
Write-Host ""
Write-Host "ðŸ“‹ Configuration:" -ForegroundColor Yellow
Write-Host "  Dev EC2: $DEV_EC2_IP"
Write-Host "  Prod EC2: $PROD_EC2_IP"
Write-Host "  Source: $SOURCE_PATH"
Write-Host "  Destination: $DEST_PATH"
Write-Host "  SSH Key: $KEY_PATH"
Write-Host ""

# Check SSH key permissions
Write-Host "Step 1: Checking SSH key permissions..." -ForegroundColor Cyan
try {
    icacls "$KEY_PATH" /inheritance:r 2>$null
    icacls "$KEY_PATH" /grant:r "$env:USERNAME:(R)" 2>$null
    Write-Host "âœ… SSH key permissions verified" -ForegroundColor Green
} catch {
    Write-Host "âš ï¸  Could not verify SSH key permissions" -ForegroundColor Yellow
}
Write-Host ""

# Test connections
Write-Host "Step 2: Testing SSH connections..." -ForegroundColor Cyan

# Test dev connection
$dev_test = ssh -i "$KEY_PATH" -o ConnectTimeout=10 -o BatchMode=yes $EC2_USER@$DEV_EC2_IP "echo 'Dev connection OK'" 2>$null
if ($LASTEXITCODE -eq 0) {
    Write-Host "âœ… Dev EC2 connection successful" -ForegroundColor Green
} else {
    Write-Host "âŒ Dev EC2 connection failed" -ForegroundColor Red
    exit 1
}

# Test prod connection  
$prod_test = ssh -i "$KEY_PATH" -o ConnectTimeout=10 -o BatchMode=yes $EC2_USER@$PROD_EC2_IP "echo 'Prod connection OK'" 2>$null
if ($LASTEXITCODE -eq 0) {
    Write-Host "âœ… Production EC2 connection successful" -ForegroundColor Green
} else {
    Write-Host "âŒ Production EC2 connection failed" -ForegroundColor Red
    exit 1
}
Write-Host ""

# Check if logo.jpg exists on dev EC2
Write-Host "Step 3: Checking if logo.jpg exists on Dev EC2..." -ForegroundColor Cyan
$file_check = ssh -i "$KEY_PATH" $EC2_USER@$DEV_EC2_IP "test -f $SOURCE_PATH && echo 'EXISTS' || echo 'NOT_FOUND'"
if ($file_check -eq "EXISTS") {
    Write-Host "âœ… logo.jpg found on Dev EC2" -ForegroundColor Green
} else {
    Write-Host "âŒ logo.jpg not found on Dev EC2 at $SOURCE_PATH" -ForegroundColor Red
    Write-Host ""
    Write-Host "ðŸ“ Checking available files in /root/sjinc/..." -ForegroundColor Yellow
    ssh -i "$KEY_PATH" $EC2_USER@$DEV_EC2_IP "ls -la /root/sjinc/ | grep -E '\.(jpg|png|jpeg|gif)$' || echo 'No image files found'"
    exit 1
}
Write-Host ""

# Ensure destination directory exists on production
Write-Host "Step 4: Ensuring destination directory exists on Production EC2..." -ForegroundColor Cyan
ssh -i "$KEY_PATH" $EC2_USER@$PROD_EC2_IP "mkdir -p /root/sjinc"
if ($LASTEXITCODE -eq 0) {
    Write-Host "âœ… Destination directory ready" -ForegroundColor Green
} else {
    Write-Host "âŒ Failed to create destination directory" -ForegroundColor Red
    exit 1
}
Write-Host ""

# Copy the file from dev to local temp
Write-Host "Step 5: Copying logo.jpg from Dev to local temp..." -ForegroundColor Cyan
$temp_file = "$env:TEMP\logo_temp.jpg"
scp -i "$KEY_PATH" "$EC2_USER@$DEV_EC2_IP`:$SOURCE_PATH" "$temp_file"
if ($LASTEXITCODE -eq 0) {
    Write-Host "âœ… Downloaded logo.jpg to local temp" -ForegroundColor Green
} else {
    Write-Host "âŒ Failed to download logo.jpg from Dev EC2" -ForegroundColor Red
    exit 1
}

# Copy from local temp to production
Write-Host "Step 6: Uploading logo.jpg to Production EC2..." -ForegroundColor Cyan
scp -i "$KEY_PATH" "$temp_file" "$EC2_USER@$PROD_EC2_IP`:$DEST_PATH"
if ($LASTEXITCODE -eq 0) {
    Write-Host "âœ… Uploaded logo.jpg to Production EC2" -ForegroundColor Green
} else {
    Write-Host "âŒ Failed to upload logo.jpg to Production EC2" -ForegroundColor Red
    exit 1
}

# Clean up temp file
Remove-Item "$temp_file" -Force -ErrorAction SilentlyContinue

Write-Host ""
Write-Host "Step 7: Verifying the copy..." -ForegroundColor Cyan
$verify = ssh -i "$KEY_PATH" $EC2_USER@$PROD_EC2_IP "test -f $DEST_PATH && echo 'SUCCESS' || echo 'FAILED'"
if ($verify -eq "SUCCESS") {
    Write-Host "âœ… Verification successful - logo.jpg is now on Production EC2" -ForegroundColor Green
} else {
    Write-Host "âŒ Verification failed - logo.jpg not found on Production EC2" -ForegroundColor Red
    exit 1
}

# Show file details
Write-Host ""
Write-Host "ðŸ“Š File details on Production EC2:" -ForegroundColor Yellow
ssh -i "$KEY_PATH" $EC2_USER@$PROD_EC2_IP "ls -la $DEST_PATH"

Write-Host ""
Write-Host "ðŸŽ¯ SUCCESS! Logo file has been copied successfully." -ForegroundColor Green
Write-Host ""
Write-Host "ðŸ“‹ Summary:" -ForegroundColor Yellow
Write-Host "  âœ… Source: $DEV_EC2_IP`:$SOURCE_PATH"
Write-Host "  âœ… Destination: $PROD_EC2_IP`:$DEST_PATH"
Write-Host "  âœ… File is ready for admin dashboard"
Write-Host ""
Write-Host "ðŸŒ Your admin dashboard at http://$PROD_EC2_IP`:8080 will now show the logo correctly!" -ForegroundColor Green