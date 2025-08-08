# GitHub Setup Guide untuk KaDeDe Toolkit Auto-Update

## Status Saat Ini ✅

- ✅ Repository Git sudah diinisialisasi
- ✅ Remote GitHub sudah dikonfigurasi: `https://github.com/KadedeToolkit/Toolkit.git`
- ✅ Kode sudah di-push ke GitHub
- ✅ Tag v1.0.2 sudah dibuat dan di-push
- ✅ Installer berhasil dibuild: `KaDeDe Toolkit Launcher Setup 1.0.2.exe` (203MB)
- ✅ Konfigurasi auto-update sudah siap di `app-update.yml` dan `package.json`

## Yang Perlu Dilakukan Selanjutnya

### 1. Setup GitHub Personal Access Token

Untuk auto-publish release, Anda perlu GitHub Personal Access Token:

1. Buka https://github.com/settings/tokens
2. Klik "Generate new token (classic)"
3. Berikan nama: "KaDeDe Toolkit Release"
4. Pilih scope:
   - ✅ `repo` (Full control of private repositories)
   - ✅ `write:packages` (Upload packages to GitHub Package Registry)
5. Klik "Generate token"
6. **SIMPAN TOKEN** - tidak akan ditampilkan lagi!

### 2. Set Environment Variable

Buat environment variable `GH_TOKEN`:

**Windows (PowerShell):**
```powershell
# Temporary (untuk session saat ini)
$env:GH_TOKEN = "your_token_here"

# Permanent (untuk semua session)
[Environment]::SetEnvironmentVariable("GH_TOKEN", "your_token_here", "User")
```

**Atau buat file `.env` di root project:**
```
GH_TOKEN=your_token_here
```

### 3. Publish Release ke GitHub

Setelah token diset, jalankan:

```bash
# Publish release dengan installer
npm run publish

# Atau publish draft (untuk review dulu)
npm run publish-draft
```

### 4. Manual Release (Alternatif)

Jika tidak ingin menggunakan token, buat release manual:

1. Buka https://github.com/KadedeToolkit/Toolkit/releases
2. Klik "Create a new release"
3. Tag: `v1.0.2` (sudah ada)
4. Title: `KaDeDe Toolkit v1.0.2`
5. Description:
   ```markdown
   ## 🚀 KaDeDe Toolkit v1.0.2
   
   ### ✨ New Features
   - ✅ SQLite3 database integration
   - ✅ Pinterest downloader with history
   - ✅ Facebook downloader with Puppeteer fallback
   - ✅ Auto-update system
   
   ### 🔧 Technical Improvements
   - Fixed SQLite3 build issues
   - Optimized installer size
   - Enhanced error handling
   
   ### 📦 Download
   - Windows Installer: `KaDeDe Toolkit Launcher Setup 1.0.2.exe`
   ```
6. Upload file: `dist/KaDeDe Toolkit Launcher Setup 1.0.2.exe`
7. Klik "Publish release"

## Auto-Update System

### Cara Kerja

1. **Firebase Primary**: App cek update dari Firebase terlebih dahulu
2. **GitHub Fallback**: Jika Firebase tidak tersedia, fallback ke GitHub Releases
3. **electron-updater**: Handle download dan instalasi otomatis

### Konfigurasi

**File yang terlibat:**
- `updater/firebase-update-manager.js` - Main update logic
- `app-update.yml` - electron-updater configuration
- `package.json` - Build dan publish configuration

### Testing Auto-Update

1. Install aplikasi dari installer
2. Update version di `package.json` (misal ke 1.0.3)
3. Build dan publish release baru
4. Buka aplikasi lama - akan otomatis detect update

## Struktur Release

```
GitHub Release v1.0.2/
├── KaDeDe Toolkit Launcher Setup 1.0.2.exe (203MB)
├── KaDeDe Toolkit Launcher Setup 1.0.2.exe.blockmap
└── latest.yml (metadata untuk auto-updater)
```

## Troubleshooting

### Error: "GitHub Personal Access Token is not set"
- Pastikan `GH_TOKEN` environment variable sudah diset
- Restart terminal/IDE setelah set environment variable
- Cek token masih valid di GitHub settings

### Error: "Repository not found"
- Pastikan repository `KadedeToolkit/Toolkit` sudah dibuat di GitHub
- Cek permission token mencakup repo access

### Auto-update tidak bekerja
- Cek `latest.yml` ada di GitHub release
- Pastikan version format konsisten (semantic versioning)
- Cek network connection dan firewall

## Next Steps

1. ✅ Setup GitHub token
2. ✅ Publish first release
3. ✅ Test auto-update functionality
4. ✅ Setup CI/CD untuk automated releases
5. ✅ Monitor update analytics via Firebase

---

**Repository**: https://github.com/KadedeToolkit/Toolkit  
**Current Version**: 1.0.2  
**Build Status**: ✅ Ready for Release