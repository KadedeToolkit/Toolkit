# Panduan Release Ulang yang Bersih

## Langkah 1: Persiapan Sebelum Release

### 1.1 Bersihkan Kode dari API yang Tidak Diinginkan

```bash
# Periksa semua file untuk API keys atau endpoints yang tidak diinginkan
findstr /s /i "api" *.js *.json
findstr /s /i "key" *.js *.json
findstr /s /i "token" *.js *.json
```

### 1.2 Verifikasi File yang Akan Di-release

**File yang HARUS ada di release:**
- `KaDeDe-Toolkit-Launcher-Setup-1.0.2.exe` (installer utama)
- `latest.yml` (untuk auto-update)
- `RELEASES` (metadata electron-builder)

**File yang TIDAK boleh ada:**
- File dengan API keys pribadi
- File konfigurasi development
- File temporary atau cache

## Langkah 2: Build Ulang yang Bersih

### 2.1 Bersihkan Build Sebelumnya

```powershell
# Hapus folder dist
Remove-Item -Recurse -Force dist -ErrorAction SilentlyContinue

# Hapus node_modules dan reinstall
Remove-Item -Recurse -Force node_modules -ErrorAction SilentlyContinue
npm install
```

### 2.2 Build Aplikasi

```powershell
# Build aplikasi
npm run build

# Verifikasi hasil build
ls dist
```

### 2.3 Verifikasi File latest.yml

```powershell
# Periksa isi latest.yml
Get-Content dist/latest.yml
```

Pastikan latest.yml berisi:
```yaml
version: 1.0.2
files:
  - url: KaDeDe-Toolkit-Launcher-Setup-1.0.2.exe
    sha512: [hash]
    size: [ukuran]
path: KaDeDe-Toolkit-Launcher-Setup-1.0.2.exe
sha512: [hash]
releaseDate: [tanggal]
```

## Langkah 3: Upload Manual ke GitHub

### 3.1 Buat Release Baru

1. Buka https://github.com/KadedeToolkit/Toolkit/releases
2. Klik "Create a new release"
3. Tag version: `v1.0.2`
4. Release title: `KaDeDe Toolkit v1.0.2`
5. Deskripsi release:

```markdown
## KaDeDe Toolkit v1.0.2

### ✨ Fitur Baru
- [Daftar fitur baru]

### 🐛 Perbaikan Bug
- [Daftar bug yang diperbaiki]

### 🔧 Peningkatan
- [Daftar peningkatan]

### 📦 Download
- **Windows Installer**: KaDeDe-Toolkit-Launcher-Setup-1.0.2.exe
- **Auto-update**: Tersedia untuk pengguna versi sebelumnya

### 🔍 Verifikasi
- SHA512: [akan diisi otomatis]
- Ukuran: [akan diisi otomatis]
```

### 3.2 Upload File

**Upload dalam urutan ini:**
1. `KaDeDe-Toolkit-Launcher-Setup-1.0.2.exe` (installer utama)
2. `latest.yml` (untuk auto-update)
3. `RELEASES` (jika ada)

### 3.3 Publikasi Release

1. ✅ Centang "Set as the latest release"
2. ✅ Centang "Create a discussion for this release" (opsional)
3. Klik "Publish release"

## Langkah 4: Verifikasi Release

### 4.1 Verifikasi File Tersedia

```powershell
# Test download latest.yml
Invoke-WebRequest -Uri "https://github.com/KadedeToolkit/Toolkit/releases/download/v1.0.2/latest.yml" -OutFile "test-latest.yml"
Get-Content test-latest.yml
```

### 4.2 Test Auto-Update

1. Buka aplikasi versi lama (1.0.1)
2. Klik "Check for Updates"
3. Verifikasi bahwa update terdeteksi
4. Test proses download dan instalasi

## Langkah 5: Script Otomatis untuk Masa Depan

### 5.1 Script Build dan Upload Otomatis

Buat file `scripts/clean-release.ps1`:

```powershell
# Clean Release Script
param(
    [Parameter(Mandatory=$true)]
    [string]$Version
)

# Bersihkan build sebelumnya
Write-Host "Membersihkan build sebelumnya..." -ForegroundColor Yellow
Remove-Item -Recurse -Force dist -ErrorAction SilentlyContinue

# Build aplikasi
Write-Host "Building aplikasi..." -ForegroundColor Yellow
npm run build

# Verifikasi file yang diperlukan
Write-Host "Verifikasi file..." -ForegroundColor Yellow
$installer = "dist/KaDeDe-Toolkit-Launcher-Setup-$Version.exe"
$latestYml = "dist/latest.yml"

if (!(Test-Path $installer)) {
    Write-Error "Installer tidak ditemukan: $installer"
    exit 1
}

if (!(Test-Path $latestYml)) {
    Write-Error "latest.yml tidak ditemukan: $latestYml"
    exit 1
}

Write-Host "✅ Build berhasil!" -ForegroundColor Green
Write-Host "File yang siap di-upload:" -ForegroundColor Cyan
Write-Host "- $installer" -ForegroundColor White
Write-Host "- $latestYml" -ForegroundColor White

Write-Host "\n📋 Langkah selanjutnya:" -ForegroundColor Yellow
Write-Host "1. Buka https://github.com/KadedeToolkit/Toolkit/releases/new" -ForegroundColor White
Write-Host "2. Tag: v$Version" -ForegroundColor White
Write-Host "3. Upload file di atas" -ForegroundColor White
Write-Host "4. Publish release" -ForegroundColor White
```

### 5.2 Penggunaan Script

```powershell
# Jalankan script untuk versi baru
.\scripts\clean-release.ps1 -Version "1.0.3"
```

## Checklist Release

### ✅ Sebelum Build
- [ ] Hapus semua API keys yang tidak diinginkan
- [ ] Update version di package.json
- [ ] Update changelog/release notes
- [ ] Commit semua perubahan

### ✅ Proses Build
- [ ] Bersihkan folder dist
- [ ] Reinstall dependencies
- [ ] Build aplikasi
- [ ] Verifikasi file installer dan latest.yml

### ✅ Upload ke GitHub
- [ ] Hapus release lama (jika perlu)
- [ ] Buat release baru dengan tag yang benar
- [ ] Upload installer (.exe)
- [ ] Upload latest.yml
- [ ] Set sebagai latest release
- [ ] Publish release

### ✅ Verifikasi
- [ ] Test download file dari release
- [ ] Test auto-update dari aplikasi lama
- [ ] Verifikasi tidak ada API yang terekspos

## Troubleshooting

### Masalah Umum

1. **latest.yml tidak ter-generate**
   - Pastikan electron-builder dikonfigurasi dengan benar
   - Periksa package.json untuk konfigurasi publish

2. **Auto-update tidak bekerja**
   - Verifikasi latest.yml dapat diakses publik
   - Periksa format dan isi latest.yml
   - Pastikan URL dalam latest.yml benar

3. **File installer terlalu besar**
   - Periksa dependencies yang tidak perlu
   - Gunakan asar untuk kompresi
   - Exclude file development dari build

### Kontak

Jika ada masalah, periksa:
1. GitHub Issues: https://github.com/KadedeToolkit/Toolkit/issues
2. Documentation: README.md
3. Build logs: npm run build --verbose