#!/usr/bin/env pwsh
# Verify Clean Build Script - Memastikan tidak ada API keys atau data sensitif
# Usage: .\scripts\verify-clean-build.ps1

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

function Test-SensitivePatterns {
    param(
        [string]$FilePath,
        [string]$Content
    )
    
    $sensitivePatterns = @(
        @{ Pattern = "(?i)api[_-]?key\s*[=:]\s*['\"][^'\"]{10,}['\"]" ; Description = "API Key" },
        @{ Pattern = "(?i)secret[_-]?key\s*[=:]\s*['\"][^'\"]{10,}['\"]" ; Description = "Secret Key" },
        @{ Pattern = "(?i)access[_-]?token\s*[=:]\s*['\"][^'\"]{10,}['\"]" ; Description = "Access Token" },
        @{ Pattern = "(?i)password\s*[=:]\s*['\"][^'\"]{5,}['\"]" ; Description = "Password" },
        @{ Pattern = "(?i)private[_-]?key\s*[=:]\s*['\"][^'\"]{10,}['\"]" ; Description = "Private Key" },
        @{ Pattern = "(?i)client[_-]?secret\s*[=:]\s*['\"][^'\"]{10,}['\"]" ; Description = "Client Secret" },
        @{ Pattern = "(?i)database[_-]?url\s*[=:]\s*['\"][^'\"]{10,}['\"]" ; Description = "Database URL" },
        @{ Pattern = "(?i)firebase[_-]?config\s*[=:]" ; Description = "Firebase Config" },
        @{ Pattern = "(?i)github[_-]?token\s*[=:]\s*['\"][^'\"]{10,}['\"]" ; Description = "GitHub Token" },
        @{ Pattern = "(?i)bearer\s+[a-zA-Z0-9_-]{20,}" ; Description = "Bearer Token" },
        @{ Pattern = "(?i)sk-[a-zA-Z0-9]{20,}" ; Description = "OpenAI API Key" },
        @{ Pattern = "(?i)AIza[a-zA-Z0-9_-]{35}" ; Description = "Google API Key" },
        @{ Pattern = "(?i)AKIA[a-zA-Z0-9]{16}" ; Description = "AWS Access Key" }
    )
    
    $findings = @()
    
    foreach ($pattern in $sensitivePatterns) {
        if ($Content -match $pattern.Pattern) {
            $findings += @{
                File = $FilePath
                Type = $pattern.Description
                Pattern = $pattern.Pattern
            }
        }
    }
    
    return $findings
}

function Scan-SourceFiles {
    Write-Log "Memindai file sumber untuk data sensitif..." "INFO"
    
    $sourceFiles = Get-ChildItem -Recurse -Include "*.js", "*.json", "*.ts", "*.jsx", "*.tsx" -Exclude "node_modules", "dist", "build", "out", ".git", "test*", "*.test.*", "*.spec.*"
    
    $allFindings = @()
    $scannedCount = 0
    
    foreach ($file in $sourceFiles) {
        try {
            $content = Get-Content $file.FullName -Raw -ErrorAction SilentlyContinue
            if ($content) {
                $findings = Test-SensitivePatterns -FilePath $file.FullName -Content $content
                if ($findings.Count -gt 0) {
                    $allFindings += $findings
                }
                $scannedCount++
            }
        } catch {
            Write-Log "Gagal membaca file: $($file.FullName)" "WARNING"
        }
    }
    
    Write-Log "Dipindai $scannedCount file sumber." "INFO"
    return $allFindings
}

function Scan-BuildFiles {
    Write-Log "Memindai file build untuk data sensitif..." "INFO"
    
    if (!(Test-Path "dist")) {
        Write-Log "Folder dist tidak ditemukan. Jalankan build terlebih dahulu." "WARNING"
        return @()
    }
    
    $buildFiles = Get-ChildItem -Recurse -Path "dist" -Include "*.js", "*.json", "*.yml", "*.yaml", "*.txt"
    
    $allFindings = @()
    $scannedCount = 0
    
    foreach ($file in $buildFiles) {
        try {
            $content = Get-Content $file.FullName -Raw -ErrorAction SilentlyContinue
            if ($content) {
                $findings = Test-SensitivePatterns -FilePath $file.FullName -Content $content
                if ($findings.Count -gt 0) {
                    $allFindings += $findings
                }
                $scannedCount++
            }
        } catch {
            Write-Log "Gagal membaca file: $($file.FullName)" "WARNING"
        }
    }
    
    Write-Log "Dipindai $scannedCount file build." "INFO"
    return $allFindings
}

function Check-ConfigFiles {
    Write-Log "Memeriksa file konfigurasi..." "INFO"
    
    $configFiles = @(
        "package.json",
        "package-lock.json",
        ".env",
        ".env.local",
        ".env.production",
        "firebase-config.js",
        "config.json",
        "app-config.js"
    )
    
    $issues = @()
    
    foreach ($configFile in $configFiles) {
        if (Test-Path $configFile) {
            try {
                $content = Get-Content $configFile -Raw
                $findings = Test-SensitivePatterns -FilePath $configFile -Content $content
                if ($findings.Count -gt 0) {
                    $issues += $findings
                }
            } catch {
                Write-Log "Gagal membaca $configFile" "WARNING"
            }
        }
    }
    
    return $issues
}

function Check-LatestYml {
    Write-Log "Memeriksa latest.yml..." "INFO"
    
    $latestYmlPath = "dist/latest.yml"
    
    if (!(Test-Path $latestYmlPath)) {
        Write-Log "latest.yml tidak ditemukan di dist/" "ERROR"
        return $false
    }
    
    try {
        $content = Get-Content $latestYmlPath -Raw
        
        # Periksa format dasar
        if ($content -match "version:\s*[0-9]+\.[0-9]+\.[0-9]+") {
            Write-Log "Format version di latest.yml valid." "SUCCESS"
        } else {
            Write-Log "Format version di latest.yml tidak valid." "ERROR"
            return $false
        }
        
        # Periksa URL file
        if ($content -match "url:\s*KaDeDe-Toolkit-Launcher-Setup-[0-9]+\.[0-9]+\.[0-9]+\.exe") {
            Write-Log "URL installer di latest.yml valid." "SUCCESS"
        } else {
            Write-Log "URL installer di latest.yml tidak valid." "ERROR"
            return $false
        }
        
        # Periksa SHA512
        if ($content -match "sha512:\s*[A-Za-z0-9+/]{88}=") {
            Write-Log "SHA512 di latest.yml valid." "SUCCESS"
        } else {
            Write-Log "SHA512 di latest.yml tidak valid." "WARNING"
        }
        
        # Periksa data sensitif
        $findings = Test-SensitivePatterns -FilePath $latestYmlPath -Content $content
        if ($findings.Count -gt 0) {
            Write-Log "PERINGATAN: Data sensitif ditemukan di latest.yml!" "CRITICAL"
            return $false
        }
        
        Write-Log "latest.yml bersih dari data sensitif." "SUCCESS"
        return $true
        
    } catch {
        Write-Log "Gagal membaca latest.yml: $($_.Exception.Message)" "ERROR"
        return $false
    }
}

function Generate-Report {
    param(
        [array]$SourceFindings,
        [array]$BuildFindings,
        [array]$ConfigFindings
    )
    
    $totalFindings = $SourceFindings.Count + $BuildFindings.Count + $ConfigFindings.Count
    
    Write-Log "" "INFO"
    Write-Log "=== LAPORAN VERIFIKASI KEAMANAN ===" "INFO"
    Write-Log "" "INFO"
    
    if ($totalFindings -eq 0) {
        Write-Log "✅ AMAN: Tidak ada data sensitif ditemukan!" "SUCCESS"
        Write-Log "" "INFO"
        Write-Log "Build siap untuk di-release." "SUCCESS"
        return $true
    } else {
        Write-Log "⚠️  PERINGATAN: $totalFindings potensi masalah keamanan ditemukan!" "CRITICAL"
        Write-Log "" "INFO"
        
        if ($SourceFindings.Count -gt 0) {
            Write-Log "📁 File Sumber ($($SourceFindings.Count) masalah):" "ERROR"
            foreach ($finding in $SourceFindings) {
                Write-Log "  - $($finding.File): $($finding.Type)" "ERROR"
            }
            Write-Log "" "INFO"
        }
        
        if ($BuildFindings.Count -gt 0) {
            Write-Log "🏗️  File Build ($($BuildFindings.Count) masalah):" "CRITICAL"
            foreach ($finding in $BuildFindings) {
                Write-Log "  - $($finding.File): $($finding.Type)" "CRITICAL"
            }
            Write-Log "" "INFO"
        }
        
        if ($ConfigFindings.Count -gt 0) {
            Write-Log "⚙️  File Konfigurasi ($($ConfigFindings.Count) masalah):" "ERROR"
            foreach ($finding in $ConfigFindings) {
                Write-Log "  - $($finding.File): $($finding.Type)" "ERROR"
            }
            Write-Log "" "INFO"
        }
        
        Write-Log "❌ TIDAK AMAN: Perbaiki masalah di atas sebelum release!" "CRITICAL"
        return $false
    }
}

# Main execution
Write-Log "=== VERIFIKASI BUILD BERSIH ===" "INFO"
Write-Log "" "INFO"

# Scan source files
$sourceFindings = Scan-SourceFiles

# Scan build files
$buildFindings = Scan-BuildFiles

# Check config files
$configFindings = Check-ConfigFiles

# Check latest.yml specifically
$latestYmlValid = Check-LatestYml

# Generate report
$isSafe = Generate-Report -SourceFindings $sourceFindings -BuildFindings $buildFindings -ConfigFindings $configFindings

# Final result
if ($isSafe -and $latestYmlValid) {
    Write-Log "" "INFO"
    Write-Log "🎉 VERIFIKASI SELESAI: Build aman untuk di-release!" "SUCCESS"
    Write-Log "" "INFO"
    Write-Log "Langkah selanjutnya:" "INFO"
    Write-Log "1. Upload ke GitHub Release" "INFO"
    Write-Log "2. Test auto-update" "INFO"
    Write-Log "3. Verifikasi download publik" "INFO"
    exit 0
} else {
    Write-Log "" "INFO"
    Write-Log "❌ VERIFIKASI GAGAL: Perbaiki masalah sebelum release!" "CRITICAL"
    Write-Log "" "INFO"
    Write-Log "Tindakan yang diperlukan:" "WARNING"
    Write-Log "1. Hapus atau enkripsi data sensitif" "WARNING"
    Write-Log "2. Perbaiki konfigurasi" "WARNING"
    Write-Log "3. Build ulang aplikasi" "WARNING"
    Write-Log "4. Jalankan verifikasi lagi" "WARNING"
    exit 1
}