# 📦 Panduan Publikasi Release untuk Auto-Update

## Status Saat Ini ✅

- ✅ Repository GitHub: `https://github.com/KadedeToolkit/Toolkit.git`
- ✅ Tag v1.0.2 sudah di-push ke GitHub
- ✅ Installer siap: `KaDeDe Toolkit Launcher Setup 1.0.2.exe` (203MB)
- ✅ Sistem auto-update sudah dikonfigurasi
- ✅ Firebase integration untuk update management

## 🚀 Langkah-Langkah Publikasi Release

### Opsi 1: Publikasi Otomatis dengan GitHub Token (Recommended)

#### 1. Setup GitHub Personal Access Token

1. Buka https://github.com/settings/tokens
2. Klik **"Generate new token (classic)"**
3. Berikan nama: `KaDeDe Toolkit Auto Release`
4. Pilih scope yang diperlukan:
   - ✅ `repo` (Full control of repositories)
   - ✅ `write:packages` (Upload packages)
5. Klik **"Generate token"**
6. **COPY dan SIMPAN TOKEN** (tidak akan ditampilkan lagi!)

#### 2. Set Environment Variable

**Windows PowerShell:**
```powershell
# Set untuk session saat ini
$env:GH_TOKEN = "ghp_your_token_here"

# Set permanent (restart terminal setelah ini)
[Environment]::SetEnvironmentVariable("GH_TOKEN", "ghp_your_token_here", "User")
```

**Atau buat file `.env` di root project:**
```env
GH_TOKEN=ghp_your_token_here
```

#### 3. Publish Release

```bash
# Publish release dengan installer
npm run publish

# Jika ada error, coba dengan verbose
npm run publish -- --verbose
```

### Opsi 2: Publikasi Manual di GitHub (Alternatif)

Jika tidak ingin menggunakan token atau ada masalah dengan publikasi otomatis:

#### 1. Buka GitHub Repository

Kunjungi: https://github.com/KadedeToolkit/Toolkit/releases

#### 2. Create New Release

1. Klik **"Create a new release"**
2. **Choose a tag**: Pilih `v1.0.2` (sudah ada)
3. **Release title**: `KaDeDe Toolkit v1.0.2`
4. **Description**:
```markdown
## 🚀 KaDeDe Toolkit v1.0.2

### ✨ New Features
- ✅ SQLite3 database integration untuk history dan cache
- ✅ Pinterest downloader dengan fitur history
- ✅ Facebook downloader dengan Puppeteer fallback
- ✅ Auto-update system terintegrasi
- ✅ Firebase user management dan analytics

### 🔧 Technical Improvements
- Fixed SQLite3 build dan dependency issues
- Optimized installer size dan performance
- Enhanced error handling dan logging
- Improved UI/UX untuk semua modules

### 📦 Installation
1. Download installer di bawah ini
2. Run sebagai Administrator (jika diperlukan)
3. Follow installation wizard
4. Launch aplikasi dan login

### 🔄 Auto-Update
Aplikasi akan otomatis check untuk update baru. User dapat:
- Manual check via Settings > App Updates
- Download dan install update dengan satu klik
- Progress tracking untuk download

---
**File Size**: ~203MB  
**Platform**: Windows x64  
**Requirements**: Windows 10/11
```

#### 3. Upload Installer

1. Drag & drop atau klik **"Attach binaries"**
2. Upload file: `dist/KaDeDe Toolkit Launcher Setup 1.0.2.exe`
3. Tunggu upload selesai

#### 4. Publish Release

1. **Pastikan "Set as the latest release" dicentang**
2. Klik **"Publish release"**

## 🔄 Cara Kerja Auto-Update untuk User

### Untuk User yang Sudah Install Aplikasi

1. **Automatic Check**: Aplikasi akan check update saat startup
2. **Manual Check**: User bisa check via Settings > App Updates
3. **Download**: Klik "Download Update" jika ada update
4. **Install**: Klik "Install Update" setelah download selesai
5. **Restart**: Aplikasi restart otomatis dengan versi baru

### Update Flow

```
User Opens App → Check Firebase → Check GitHub → Download → Install → Restart
                     ↓              ↓           ↓         ↓        ↓
                 [Firebase]    [GitHub API]  [Progress]  [Confirm] [v1.0.2]
```

## 📊 Monitoring Update Success

### Firebase Analytics

Sistem akan log semua update activity ke Firebase:
- Update check attempts
- Download progress dan success rate
- Installation success/failure
- User adoption metrics

### Check Update Logs

```javascript
// Di Firebase Console > Firestore
// Collection: update_logs
{
  userId: "user123",
  fromVersion: "1.0.1",
  toVersion: "1.0.2",
  status: "success",
  timestamp: "2025-01-27T10:00:00Z",
  platform: "win32"
}
```

## 🧪 Testing Update System

### 1. Test dengan Versi Lama

1. Install aplikasi dari installer v1.0.2
2. Update version di `package.json` ke `1.0.3`
3. Build dan publish release baru
4. Buka aplikasi lama → Settings → Check for Updates
5. Verify update detection dan download

### 2. Test Rollback

Jika ada masalah dengan update baru:
1. Buka GitHub Releases
2. Edit release bermasalah
3. Uncheck "Set as the latest release"
4. Set release sebelumnya sebagai latest

## 🔧 Troubleshooting

### Error: "GitHub Personal Access Token is not set"
```bash
# Check environment variable
echo $env:GH_TOKEN  # PowerShell

# Set ulang jika kosong
$env:GH_TOKEN = "your_token_here"
```

### Error: "Repository not found"
- Pastikan repository `KadedeToolkit/Toolkit` accessible
- Check token permissions include repo access
- Verify repository name spelling

### Auto-update tidak detect update
- Check `latest.yml` ada di GitHub release
- Verify version format (semantic versioning)
- Check network connection dan firewall
- Check Firebase configuration

### Update download gagal
- Check disk space (installer ~203MB)
- Verify internet connection stable
- Check antivirus tidak block download

## 📋 Checklist Publikasi

### Pre-Release
- [ ] Version updated di `package.json`
- [ ] Code tested dan stable
- [ ] Installer built successfully
- [ ] GitHub token configured
- [ ] Release notes prepared

### Publication
- [ ] Release published ke GitHub
- [ ] Installer uploaded dan accessible
- [ ] `latest.yml` generated correctly
- [ ] Auto-update tested

### Post-Release
- [ ] Monitor download metrics
- [ ] Check user feedback
- [ ] Monitor error logs
- [ ] Plan next release cycle

## 🎯 Next Steps

1. **Immediate**: Publish release v1.0.2 ke GitHub
2. **Short-term**: Test auto-update functionality
3. **Medium-term**: Setup CI/CD untuk automated releases
4. **Long-term**: Implement gradual rollout via Firebase

---

**Repository**: https://github.com/KadedeToolkit/Toolkit  
**Current Version**: 1.0.2  
**Installer**: `KaDeDe Toolkit Launcher Setup 1.0.2.exe` (203MB)  
**Status**: ✅ Ready for Publication