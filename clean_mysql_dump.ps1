# PowerShell script to remove privileged SQL statements from MySQL dump files
# This fixes the "Access denied; you need SUPER privilege" error

param(
    [string]$DumpPath = "C:\path\to\your\dump"
)

Write-Host "Cleaning MySQL dump files in: $DumpPath" -ForegroundColor Green
Write-Host "Removing statements that require SUPER privileges..." -ForegroundColor Yellow

# Get all SQL files in the dump directory
$sqlFiles = Get-ChildItem -Path $DumpPath -Filter "*.sql" -ErrorAction SilentlyContinue

if ($sqlFiles.Count -eq 0) {
    Write-Host "No SQL files found in $DumpPath" -ForegroundColor Red
    Write-Host "Please check the path and try again." -ForegroundColor Red
    exit
}

Write-Host "Found $($sqlFiles.Count) SQL files to process..." -ForegroundColor Cyan

$totalFilesProcessed = 0
$totalLinesRemoved = 0

foreach ($file in $sqlFiles) {
    Write-Host "Processing: $($file.Name)" -ForegroundColor White
    
    try {
        # Read all lines from the file
        $lines = Get-Content -Path $file.FullName -Encoding UTF8
        $originalLineCount = $lines.Count
        
        # Filter out problematic lines
        $cleanedLines = $lines | Where-Object {
            $line = $_.Trim()
            
            # Skip lines that require SUPER privileges
            -not ($line -match "^SET\s+@@SESSION\.SQL_LOG_BIN\s*=" -or
                  $line -match "^SET\s+@@GLOBAL\.GTID_PURGED\s*=" -or
                  $line -match "^SET\s+@@SESSION\.UNIQUE_CHECKS\s*=" -or
                  $line -match "^SET\s+@@SESSION\.FOREIGN_KEY_CHECKS\s*=" -or
                  $line -match "^SET\s+@@SESSION\.SQL_MODE\s*=" -or
                  $line -match "^SET\s+@@GLOBAL\." -or
                  $line -match "^SET\s+GLOBAL\s+" -or
                  $line -match "^SET\s+SESSION\s+sql_log_bin\s*=" -or
                  $line -match "^SET\s+sql_log_bin\s*=" -or
                  $line -match "^CHANGE\s+MASTER\s+TO" -or
                  $line -match "^START\s+SLAVE" -or
                  $line -match "^STOP\s+SLAVE")
        }
        
        $newLineCount = $cleanedLines.Count
        $linesRemoved = $originalLineCount - $newLineCount
        
        if ($linesRemoved -gt 0) {
            # Write cleaned content back to file
            $cleanedLines | Out-File -FilePath $file.FullName -Encoding UTF8
            Write-Host "  âœ“ Removed $linesRemoved problematic lines" -ForegroundColor Green
            $totalLinesRemoved += $linesRemoved
        } else {
            Write-Host "  âœ“ No problematic lines found" -ForegroundColor Gray
        }
        
        $totalFilesProcessed++
    }
    catch {
        Write-Host "  âœ— Error processing $($file.Name): $($_.Exception.Message)" -ForegroundColor Red
    }
}

Write-Host ""
Write-Host "=== CLEANUP SUMMARY ===" -ForegroundColor Green
Write-Host "Files processed: $totalFilesProcessed" -ForegroundColor White
Write-Host "Total lines removed: $totalLinesRemoved" -ForegroundColor White
Write-Host ""
Write-Host "âœ“ Your dump files are now ready for import to RDS!" -ForegroundColor Green
Write-Host "You can now retry the import in MySQL Workbench." -ForegroundColor Cyan