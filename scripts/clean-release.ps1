#!/usr/bin/env pwsh
# Clean Release Script - Build aplikasi tanpa API yang tidak diinginkan
# Usage: .\scripts\clean-release.ps1 -Version "1.0.2"

param(
    [Parameter(Mandatory=$false)]
    [string]$Version = "1.0.2"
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
        default { "White" }
    }
    
    Write-Host "[$timestamp] [$Level] $Message" -ForegroundColor $color
}

function Test-Prerequisites {
    Write-Log "Memeriksa prasyarat..." "INFO"
    
    # Periksa Node.js
    try {
        $nodeVersion = node --version
        Write-Log "Node.js version: $nodeVersion" "SUCCESS"
    } catch {
        Write-Log "Node.js tidak ditemukan. Pastikan Node.js terinstall." "ERROR"
        return $false
    }
    
    # Periksa npm
    try {
        $npmVersion = npm --version
        Write-Log "npm version: $npmVersion" "SUCCESS"
    } catch {
        Write-Log "npm tidak ditemukan." "ERROR"
        return $false
    }
    
    # Periksa package.json
    if (!(Test-Path "package.json")) {
        Write-Log "package.json tidak ditemukan." "ERROR"
        return $false
    }
    
    Write-Log "Semua prasyarat terpenuhi." "SUCCESS"
    return $true
}

function Remove-ApiKeys {
    Write-Log "Memeriksa dan membersihkan API keys..." "WARNING"
    
    $patterns = @(
        "*api*key*",
        "*secret*",
        "*token*",
        "*password*"
    )
    
    $jsFiles = Get-ChildItem -Recurse -Include "*.js", "*.json" -Exclude "node_modules", "dist", "test*"
    
    foreach ($file in $jsFiles) {
        $content = Get-Content $file.FullName -Raw -ErrorAction SilentlyContinue
        if ($content) {
            foreach ($pattern in $patterns) {
                if ($content -match $pattern) {
                    Write-Log "PERINGATAN: File $($file.Name) mungkin mengandung API key/secret" "WARNING"
                    Write-Log "Silakan periksa manual: $($file.FullName)" "WARNING"
                }
            }
        }
    }
}

function Clean-BuildDirectory {
    Write-Log "Membersihkan direktori build..." "INFO"
    
    # Hapus folder dist
    if (Test-Path "dist") {
        Remove-Item -Recurse -Force "dist" -ErrorAction SilentlyContinue
        Write-Log "Folder dist dihapus." "SUCCESS"
    }
    
    # Hapus folder build lainnya
    $buildFolders = @("build", "out", ".cache")
    foreach ($folder in $buildFolders) {
        if (Test-Path $folder) {
            Remove-Item -Recurse -Force $folder -ErrorAction SilentlyContinue
            Write-Log "Folder $folder dihapus." "SUCCESS"
        }
    }
}

function Install-Dependencies {
    Write-Log "Menginstall dependencies..." "INFO"
    
    # Hapus node_modules jika ada
    if (Test-Path "node_modules") {
        Write-Log "Menghapus node_modules lama..." "INFO"
        Remove-Item -Recurse -Force "node_modules" -ErrorAction SilentlyContinue
    }
    
    # Install dependencies
    try {
        npm install
        Write-Log "Dependencies berhasil diinstall." "SUCCESS"
    } catch {
        Write-Log "Gagal menginstall dependencies." "ERROR"
        return $false
    }
    
    return $true
}

function Build-Application {
    Write-Log "Building aplikasi..." "INFO"
    
    try {
        npm run build
        Write-Log "Build berhasil." "SUCCESS"
        return $true
    } catch {
        Write-Log "Build gagal." "ERROR"
        return $false
    }
}

function Verify-BuildOutput {
    param([string]$Version)
    
    Write-Log "Memverifikasi hasil build..." "INFO"
    
    $installer = "dist/KaDeDe-Toolkit-Launcher-Setup-$Version.exe"
    $latestYml = "dist/latest.yml"
    $releases = "dist/RELEASES"
    
    $success = $true
    
    # Periksa installer
    if (Test-Path $installer) {
        $size = (Get-Item $installer).Length
        $sizeInMB = [math]::Round($size / 1MB, 2)
        Write-Log "Installer ditemukan: $installer ($sizeInMB MB)" "SUCCESS"
    } else {
        Write-Log "Installer tidak ditemukan: $installer" "ERROR"
        $success = $false
    }
    
    # Periksa latest.yml
    if (Test-Path $latestYml) {
        Write-Log "latest.yml ditemukan: $latestYml" "SUCCESS"
        
        # Tampilkan isi latest.yml
        Write-Log "Isi latest.yml:" "INFO"
        $content = Get-Content $latestYml
        foreach ($line in $content) {
            Write-Host "  $line" -ForegroundColor Cyan
        }
    } else {
        Write-Log "latest.yml tidak ditemukan: $latestYml" "ERROR"
        $success = $false
    }
    
    # Periksa RELEASES (opsional)
    if (Test-Path $releases) {
        Write-Log "RELEASES ditemukan: $releases" "SUCCESS"
    } else {
        Write-Log "RELEASES tidak ditemukan (opsional): $releases" "WARNING"
    }
    
    return $success
}

function Show-NextSteps {
    param([string]$Version)
    
    Write-Log "" "INFO"
    Write-Log "=== BUILD SELESAI ===" "SUCCESS"
    Write-Log "" "INFO"
    Write-Log "File yang siap di-upload ke GitHub Release:" "INFO"
    Write-Log "1. dist/KaDeDe-Toolkit-Launcher-Setup-$Version.exe" "SUCCESS"
    Write-Log "2. dist/latest.yml" "SUCCESS"
    Write-Log "" "INFO"
    Write-Log "Langkah selanjutnya:" "WARNING"
    Write-Log "1. Buka: https://github.com/KadedeToolkit/Toolkit/releases/new" "INFO"
    Write-Log "2. Tag version: v$Version" "INFO"
    Write-Log "3. Release title: KaDeDe Toolkit v$Version" "INFO"
    Write-Log "4. Upload file installer dan latest.yml" "INFO"
    Write-Log "5. Centang 'Set as the latest release'" "INFO"
    Write-Log "6. Klik 'Publish release'" "INFO"
    Write-Log "" "INFO"
    Write-Log "Untuk panduan lengkap, baca: CLEAN_RELEASE_GUIDE.md" "INFO"
}

# Main execution
Write-Log "=== CLEAN RELEASE SCRIPT ===" "INFO"
Write-Log "Version: $Version" "INFO"
Write-Log "" "INFO"

# Step 1: Check prerequisites
if (!(Test-Prerequisites)) {
    Write-Log "Prasyarat tidak terpenuhi. Script dihentikan." "ERROR"
    exit 1
}

# Step 2: Remove API keys (warning only)
Remove-ApiKeys

# Step 3: Clean build directory
Clean-BuildDirectory

# Step 4: Install dependencies
if (!(Install-Dependencies)) {
    Write-Log "Gagal menginstall dependencies. Script dihentikan." "ERROR"
    exit 1
}

# Step 5: Build application
if (!(Build-Application)) {
    Write-Log "Build gagal. Script dihentikan." "ERROR"
    exit 1
}

# Step 6: Verify build output
if (!(Verify-BuildOutput -Version $Version)) {
    Write-Log "Verifikasi build gagal. Periksa output di atas." "ERROR"
    exit 1
}

# Step 7: Show next steps
Show-NextSteps -Version $Version

Write-Log "Script selesai dengan sukses!" "SUCCESS"
exit 0