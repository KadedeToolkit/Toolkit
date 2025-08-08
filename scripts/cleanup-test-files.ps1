#!/usr/bin/env pwsh
# Cleanup Test Files Script - Menghapus file test yang tidak terpakai
# Usage: .\scripts\cleanup-test-files.ps1 [-DryRun] [-Interactive]

param(
    [switch]$DryRun = $false,
    [switch]$Interactive = $false
)

function Write-Log {
    param(
        [string]$Message,
        [string]$Level = "INFO"
    )
    
    $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    $color = switch ($Level) {
        "INFO" { "White" }
        "SUCCESS" { "Green" }
        "WARNING" { "Yellow" }
        "ERROR" { "Red" }
        "CRITICAL" { "Magenta" }
        default { "White" }
    }
    
    Write-Host "[$timestamp] [$Level] $Message" -ForegroundColor $color
}

function Get-TestFiles {
    Write-Log "Mencari file test yang tidak terpakai..." "INFO"
    
    # File test di root directory
    $rootTestFiles = @(
        "test-carousel-debug.js",
        "test-facebook-photo.js",
        "test-facebook-simple.js",
        "test-facebook-ytdlp.js",
        "test-profile-analysis.js",
        "test-unicode-export.js",
        "test_unicode.js",
        "test_unicode_export.js"
    )
    
    # File test URLs dan data
    $testDataFiles = @(
        "test-facebook-urls.txt",
        "test-instagram-urls-sample.txt",
        "test-instagram-urls.txt",
        "test-urls.txt"
    )
    
    # Folder test downloads
    $testFolders = @(
        "test-downloads"
    )
    
    # File test di modules/facebook-downloader
    $facebookTestFiles = @(
        "modules\facebook-downloader\test-bochil-scraper.js",
        "modules\facebook-downloader\test-demo-public.js",
        "modules\facebook-downloader\test-enhanced-downloader.js",
        "modules\facebook-downloader\test-fixes.js",
        "modules\facebook-downloader\test-hybrid-final.js",
        "modules\facebook-downloader\test-import.js",
        "modules\facebook-downloader\test-integration.js",
        "modules\facebook-downloader\test-photo-download.js",
        "modules\facebook-downloader\test-public-access.js",
        "modules\facebook-downloader\test-public-photo.js",
        "modules\facebook-downloader\test-public-url.js",
        "modules\facebook-downloader\test-puppeteer.js",
        "modules\facebook-downloader\test-specific-url.js",
        "modules\facebook-downloader\test-user-photo.js"
    )
    
    # Folder test di facebook-downloader
    $facebookTestFolders = @(
        "modules\facebook-downloader\test-downloads",
        "modules\facebook-downloader\test-downloads-hybrid",
        "modules\facebook-downloader\test-downloads-puppeteer"
    )
    
    # File test di modules/instagram-downloader
    $instagramTestFiles = @(
        "modules\instagram-downloader\test-scraping.js"
    )
    
    # File yang HARUS DIPERTAHANKAN (masih digunakan)
    $keepFiles = @(
        "scripts\test-update-system.js"  # Masih digunakan untuk testing update system
    )
    
    return @{
        RootTestFiles = $rootTestFiles
        TestDataFiles = $testDataFiles
        TestFolders = $testFolders
        FacebookTestFiles = $facebookTestFiles
        FacebookTestFolders = $facebookTestFolders
        InstagramTestFiles = $instagramTestFiles
        KeepFiles = $keepFiles
    }
}

function Show-FilesToDelete {
    param([hashtable]$TestFiles)
    
    Write-Log "" "INFO"
    Write-Log "=== FILE TEST YANG AKAN DIHAPUS ===" "WARNING"
    Write-Log "" "INFO"
    
    $totalFiles = 0
    $totalFolders = 0
    
    # Root test files
    if ($TestFiles.RootTestFiles.Count -gt 0) {
        Write-Log "[ROOT] File Test di Root Directory:" "INFO"
        foreach ($file in $TestFiles.RootTestFiles) {
            if (Test-Path $file) {
                $size = (Get-Item $file).Length
                $sizeKB = [math]::Round($size / 1KB, 2)
                Write-Log "  - $file ($sizeKB KB)" "WARNING"
                $totalFiles++
            }
        }
        Write-Log "" "INFO"
    }
    
    # Test data files
    if ($TestFiles.TestDataFiles.Count -gt 0) {
        Write-Log "[DATA] File Data Test:" "INFO"
        foreach ($file in $TestFiles.TestDataFiles) {
            if (Test-Path $file) {
                $size = (Get-Item $file).Length
                $sizeKB = [math]::Round($size / 1KB, 2)
                Write-Log "  - $file ($sizeKB KB)" "WARNING"
                $totalFiles++
            }
        }
        Write-Log "" "INFO"
    }
    
    # Facebook test files
    if ($TestFiles.FacebookTestFiles.Count -gt 0) {
        Write-Log "[FACEBOOK] File Test Facebook Downloader:" "INFO"
        foreach ($file in $TestFiles.FacebookTestFiles) {
            if (Test-Path $file) {
                $size = (Get-Item $file).Length
                $sizeKB = [math]::Round($size / 1KB, 2)
                Write-Log "  - $file ($sizeKB KB)" "WARNING"
                $totalFiles++
            }
        }
        Write-Log "" "INFO"
    }
    
    # Instagram test files
    if ($TestFiles.InstagramTestFiles.Count -gt 0) {
        Write-Log "[INSTAGRAM] File Test Instagram Downloader:" "INFO"
        foreach ($file in $TestFiles.InstagramTestFiles) {
            if (Test-Path $file) {
                $size = (Get-Item $file).Length
                $sizeKB = [math]::Round($size / 1KB, 2)
                Write-Log "  - $file ($sizeKB KB)" "WARNING"
                $totalFiles++
            }
        }
        Write-Log "" "INFO"
    }
    
    # Test folders
    $allTestFolders = $TestFiles.TestFolders + $TestFiles.FacebookTestFolders
    if ($allTestFolders.Count -gt 0) {
        Write-Log "[FOLDERS] Folder Test:" "INFO"
        foreach ($folder in $allTestFolders) {
            if (Test-Path $folder) {
                $folderSize = (Get-ChildItem -Recurse $folder | Measure-Object -Property Length -Sum).Sum
                $folderSizeMB = [math]::Round($folderSize / 1MB, 2)
                $fileCount = (Get-ChildItem -Recurse $folder -File).Count
                Write-Log "  - $folder ($fileCount files, $folderSizeMB MB)" "WARNING"
                $totalFolders++
            }
        }
        Write-Log "" "INFO"
    }
    
    # Files to keep
    Write-Log "[KEEP] File yang DIPERTAHANKAN:" "SUCCESS"
    foreach ($file in $TestFiles.KeepFiles) {
        if (Test-Path $file) {
            Write-Log "  - $file (masih digunakan)" "SUCCESS"
        }
    }
    
    Write-Log "" "INFO"
    Write-Log "[SUMMARY] RINGKASAN:" "INFO"
    Write-Log "  - Total file yang akan dihapus: $totalFiles" "WARNING"
    Write-Log "  - Total folder yang akan dihapus: $totalFolders" "WARNING"
    Write-Log "  - File yang dipertahankan: $($TestFiles.KeepFiles.Count)" "SUCCESS"
    
    return @{ TotalFiles = $totalFiles; TotalFolders = $totalFolders }
}

function Remove-TestFiles {
    param(
        [hashtable]$TestFiles,
        [bool]$DryRun,
        [bool]$Interactive
    )
    
    $deletedFiles = 0
    $deletedFolders = 0
    $errors = @()
    
    # Function to delete file with confirmation
    function Remove-FileWithConfirmation {
        param([string]$FilePath, [string]$Type = "file")
        
        if (!(Test-Path $FilePath)) {
            return $false
        }
        
        if ($Interactive) {
            $response = Read-Host "Hapus $Type '$FilePath'? (y/N)"
            if ($response -ne 'y' -and $response -ne 'Y') {
                Write-Log "Dilewati: $FilePath" "INFO"
                return $false
            }
        }
        
        if ($DryRun) {
            Write-Log "[DRY RUN] Akan menghapus: $FilePath" "WARNING"
            return $true
        }
        
        try {
            if ($Type -eq "folder") {
                Remove-Item -Recurse -Force $FilePath
            } else {
                Remove-Item -Force $FilePath
            }
            Write-Log "Dihapus: $FilePath" "SUCCESS"
            return $true
        } catch {
            $errors += "Gagal menghapus $FilePath : $($_.Exception.Message)"
            Write-Log "Gagal menghapus $FilePath : $($_.Exception.Message)" "ERROR"
            return $false
        }
    }
    
    # Delete root test files
    foreach ($file in $TestFiles.RootTestFiles) {
        if (Remove-FileWithConfirmation -FilePath $file -Type "file") {
            $deletedFiles++
        }
    }
    
    # Delete test data files
    foreach ($file in $TestFiles.TestDataFiles) {
        if (Remove-FileWithConfirmation -FilePath $file -Type "file") {
            $deletedFiles++
        }
    }
    
    # Delete facebook test files
    foreach ($file in $TestFiles.FacebookTestFiles) {
        if (Remove-FileWithConfirmation -FilePath $file -Type "file") {
            $deletedFiles++
        }
    }
    
    # Delete instagram test files
    foreach ($file in $TestFiles.InstagramTestFiles) {
        if (Remove-FileWithConfirmation -FilePath $file -Type "file") {
            $deletedFiles++
        }
    }
    
    # Delete test folders
    $allTestFolders = $TestFiles.TestFolders + $TestFiles.FacebookTestFolders
    foreach ($folder in $allTestFolders) {
        if (Remove-FileWithConfirmation -FilePath $folder -Type "folder") {
            $deletedFolders++
        }
    }
    
    return @{
        DeletedFiles = $deletedFiles
        DeletedFolders = $deletedFolders
        Errors = $errors
    }
}

function Update-GitIgnore {
    Write-Log "Memperbarui .gitignore untuk mencegah file test di masa depan..." "INFO"
    
    $gitignoreContent = @(
        "",
        "# Test files and folders (auto-generated by cleanup script)",
        "test-*.js",
        "test-*.txt",
        "test_*.js",
        "test-downloads/",
        "**/test-*.js",
        "**/test-downloads*/",
        "**/test_*.js"
    )
    
    try {
        if (Test-Path ".gitignore") {
            $existingContent = Get-Content ".gitignore" -Raw
            if ($existingContent -notmatch "# Test files and folders") {
                Add-Content ".gitignore" -Value ($gitignoreContent -join "`n")
                Write-Log ".gitignore diperbarui dengan aturan untuk file test." "SUCCESS"
            } else {
                Write-Log ".gitignore sudah berisi aturan untuk file test." "INFO"
            }
        } else {
            Set-Content ".gitignore" -Value ($gitignoreContent -join "`n")
            Write-Log ".gitignore dibuat dengan aturan untuk file test." "SUCCESS"
        }
    } catch {
        Write-Log "Gagal memperbarui .gitignore: $($_.Exception.Message)" "WARNING"
    }
}

# Main execution
Write-Log "=== CLEANUP TEST FILES SCRIPT ===" "INFO"

if ($DryRun) {
    Write-Log "MODE: DRY RUN (tidak ada file yang akan dihapus)" "WARNING"
}
if ($Interactive) {
    Write-Log "MODE: INTERACTIVE (konfirmasi untuk setiap file)" "INFO"
}

Write-Log "" "INFO"

# Get test files
$testFiles = Get-TestFiles

# Show files to delete
$summary = Show-FilesToDelete -TestFiles $testFiles

if ($summary.TotalFiles -eq 0 -and $summary.TotalFolders -eq 0) {
    Write-Log "Tidak ada file test yang perlu dihapus." "SUCCESS"
    exit 0
}

# Confirmation
if (!$DryRun -and !$Interactive) {
    Write-Log "" "INFO"
    Write-Log "[WARNING] Script ini akan menghapus $($summary.TotalFiles) file dan $($summary.TotalFolders) folder!" "CRITICAL"
    $response = Read-Host "Lanjutkan? (y/N)"
    if ($response -ne 'y' -and $response -ne 'Y') {
        Write-Log "Operasi dibatalkan oleh pengguna." "INFO"
        exit 0
    }
}

# Remove test files
Write-Log "" "INFO"
Write-Log "Memulai penghapusan file test..." "INFO"
$result = Remove-TestFiles -TestFiles $testFiles -DryRun $DryRun -Interactive $Interactive

# Update .gitignore
if (!$DryRun) {
    Update-GitIgnore
}

# Final report
Write-Log "" "INFO"
Write-Log "=== LAPORAN CLEANUP ===" "INFO"
Write-Log "File dihapus: $($result.DeletedFiles)" "SUCCESS"
Write-Log "Folder dihapus: $($result.DeletedFolders)" "SUCCESS"

if ($result.Errors.Count -gt 0) {
    Write-Log "Error yang terjadi: $($result.Errors.Count)" "ERROR"
    foreach ($error in $result.Errors) {
        Write-Log "  - $error" "ERROR"
    }
}

if ($DryRun) {
    Write-Log "" "INFO"
    Write-Log "Untuk benar-benar menghapus file, jalankan tanpa parameter -DryRun:" "INFO"
    Write-Log ".\scripts\cleanup-test-files.ps1" "INFO"
} else {
    Write-Log "" "INFO"
    Write-Log "[SUCCESS] Cleanup selesai! Repository sekarang lebih bersih." "SUCCESS"
    Write-Log "" "INFO"
    Write-Log "Langkah selanjutnya:" "INFO"
    Write-Log "1. Commit perubahan: git add . && git commit -m 'cleanup: remove unused test files'" "INFO"
    Write-Log "2. Push ke repository: git push" "INFO"
    Write-Log "3. Jalankan build bersih: .\scripts\clean-release.ps1" "INFO"
}

exit 0