# Database replication script
# Replace with your actual RDS endpoints and credentials

$devEndpoint = "your-dev-rds-endpoint.region.rds.amazonaws.com"
$prodEndpoint = "your-prod-rds-endpoint.region.rds.amazonaws.com"
$username = "your_username"
$devDb = "sjindb"
$prodDb = "sjincdbprod"

# Prompt for password
$password = Read-Host -Prompt "Enter MySQL password" -AsSecureString
$plainPassword = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto([System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($password))

Write-Host "Exporting dev database..." -ForegroundColor Green
$exportCmd = "mysqldump -h $devEndpoint -u $username -p$plainPassword --single-transaction --routines --triggers $devDb > sjindb_export.sql"
Invoke-Expression $exportCmd

if ($LASTEXITCODE -eq 0) {
    Write-Host "Export completed successfully!" -ForegroundColor Green
    
    Write-Host "Importing to prod database..." -ForegroundColor Green
    $importCmd = "mysql -h $prodEndpoint -u $username -p$plainPassword $prodDb < sjindb_export.sql"
    Invoke-Expression $importCmd
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "Import completed successfully!" -ForegroundColor Green
        Remove-Item "sjindb_export.sql" -Force
        Write-Host "Temporary export file cleaned up." -ForegroundColor Yellow
    } else {
        Write-Host "Import failed!" -ForegroundColor Red
    }
} else {
    Write-Host "Export failed!" -ForegroundColor Red
}