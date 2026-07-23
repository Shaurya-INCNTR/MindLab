# PowerShell script to replace database name in dump files
# Run this in PowerShell from the dump directory

$dumpPath = "C:\path\to\your\dump"
$files = Get-ChildItem -Path $dumpPath -Filter "*.sql"

foreach ($file in $files) {
    Write-Host "Processing: $($file.Name)"
    
    # Read the file content
    $content = Get-Content -Path $file.FullName -Raw
    
    # Replace sjincdb with sjincdbprod
    $newContent = $content -replace "sjincdb", "sjincdbprod"
    
    # Write back to file
    Set-Content -Path $file.FullName -Value $newContent -NoNewline
    
    Write-Host "Updated: $($file.Name)"
}

Write-Host "All dump files have been updated to use sjincdbprod database"