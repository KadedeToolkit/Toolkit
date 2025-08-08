# Script PowerShell untuk mengunggah latest.yml ke GitHub release
# Diperlukan untuk sistem auto-update

param(
    [string]$Version = "1.0.2",
    [string]$RepoOwner = "KadedeToolkit",
    [string]$RepoName = "Toolkit"
)

$ErrorActionPreference = "Stop"

# Configuration
$TagName = "v$Version"
$LatestYmlPath = Join-Path $PSScriptRoot "..\dist\latest.yml"
$Token = $env:GH_TOKEN

function Write-Log {
    param([string]$Message, [string]$Type = "Info")
    $Timestamp = Get-Date -Format "yyyy-MM-ddTHH:mm:ss.fffZ"
    $Prefix = switch ($Type) {
        "Info" { "[INFO]" }
        "Success" { "[SUCCESS]" }
        "Error" { "[ERROR]" }
        "Warning" { "[WARNING]" }
        default { "[INFO]" }
    }
    Write-Host "$Prefix [$Timestamp] $Message"
}

try {
    Write-Log "Starting latest.yml upload for version $Version"
    
    # Check prerequisites
    Write-Log "Checking prerequisites..."
    
    if (-not $Token) {
        throw "GH_TOKEN environment variable is not set"
    }
    
    if (-not (Test-Path $LatestYmlPath)) {
        throw "latest.yml not found: $LatestYmlPath"
    }
    
    Write-Log "Prerequisites check passed" "Success"
    
    # Get release information
    Write-Log "Getting release information..."
    $Headers = @{
        'Authorization' = "Bearer $Token"
        'Accept' = 'application/vnd.github.v3+json'
        'User-Agent' = 'KaDeDe-Toolkit-Uploader'
    }
    
    $ReleaseUrl = "https://api.github.com/repos/$RepoOwner/$RepoName/releases/tags/$TagName"
    
    try {
        $Response = Invoke-RestMethod -Uri $ReleaseUrl -Headers $Headers -Method Get
        $ReleaseId = $Response.id
        Write-Log "Found release ID: $ReleaseId"
    }
    catch {
        if ($_.Exception.Response.StatusCode -eq 404) {
            throw "Release $TagName not found. Please create the release first."
        }
        else {
            throw "Failed to get release information: $($_.Exception.Message)"
        }
    }
    
    # Check if latest.yml already exists
    $ExistingAsset = $Response.assets | Where-Object { $_.name -eq "latest.yml" }
    
    if ($ExistingAsset) {
        Write-Log "latest.yml already exists, deleting old version..."
        $DeleteUrl = "https://api.github.com/repos/$RepoOwner/$RepoName/releases/assets/$($ExistingAsset.id)"
        try {
            Invoke-RestMethod -Uri $DeleteUrl -Headers $Headers -Method Delete
            Write-Log "Old latest.yml deleted"
        }
        catch {
            Write-Log "Warning: Could not delete old latest.yml: $($_.Exception.Message)" "Warning"
        }
    }
    
    # Upload new latest.yml
    Write-Log "Uploading latest.yml..."
    $UploadUrl = "https://uploads.github.com/repos/$RepoOwner/$RepoName/releases/$ReleaseId/assets?name=latest.yml"
    
    $LatestYmlContent = Get-Content $LatestYmlPath -Raw
    $LatestYmlBytes = [System.Text.Encoding]::UTF8.GetBytes($LatestYmlContent)
    
    $UploadHeaders = $Headers.Clone()
    $UploadHeaders['Content-Type'] = 'application/x-yaml'
    
    try {
        $UploadResponse = Invoke-RestMethod -Uri $UploadUrl -Headers $UploadHeaders -Method Post -Body $LatestYmlBytes
        
        if ($UploadResponse.id) {
            Write-Log "latest.yml uploaded successfully!" "Success"
            Write-Log "Asset ID: $($UploadResponse.id)"
            Write-Log "Download URL: $($UploadResponse.browser_download_url)"
        }
        else {
            throw "Upload failed: No asset ID returned"
        }
    }
    catch {
        throw "Failed to upload latest.yml: $($_.Exception.Message)"
    }
    
    Write-Log "Upload completed successfully!" "Success"
    Write-Log "Auto-update system should now work properly."
    
}
catch {
    Write-Log "Upload failed: $($_.Exception.Message)" "Error"
    exit 1
}