# 🚀 Quick Release Guide - KaDeDe Toolkit

**Panduan cepat untuk mempublikasikan update yang dapat langsung diunduh oleh pengguna**

## 📋 Ringkasan Proses

Setelah semua konfigurasi selesai, berikut adalah langkah-langkah sederhana untuk mempublikasikan update:

### ⚡ Cara Tercepat (Otomatis)

```bash
# Jalankan seluruh proses release otomatis
npm run release-full
```

### 🔧 Cara Manual (Step by Step)

```bash
# 1. Test sistem update
npm run test-update

# 2. Build dan publish
npm run build-and-publish
```

---

## 📝 Langkah-Langkah Detail

### 1️⃣ Persiapan Sebelum Release

**Pastikan hal-hal berikut sudah siap:**

✅ **GitHub Personal Access Token sudah diset**
```bash
# Windows (PowerShell)
$env:GH_TOKEN = "your_github_token_here"

# Atau set permanent di System Environment Variables
```

✅ **Kode sudah di-commit ke Git**
```bash
git add .
git commit -m "Prepare for release v1.0.x"
git push origin main
```

✅ **Version di package.json sudah diupdate** (opsional, bisa diupdate saat build)

### 2️⃣ Menjalankan Test Sistem Update

```bash
npm run test-update
```

**Script ini akan mengecek:**
- ✅ Koneksi ke GitHub repository
- ✅ Konfigurasi update files (app-update.yml, package.json)
- ✅ Firebase update manager
- ✅ Environment variables (GH_TOKEN)
- ✅ File installer yang ada

**Jika semua test PASS, lanjut ke step berikutnya.**

### 3️⃣ Build dan Publish Release

```bash
npm run build-and-publish
```

**Script ini akan:**
1. 🔍 Cek prerequisites (GH_TOKEN, git status)
2. ❓ Tanya apakah ingin update version
3. 🧹 Clean dist directory
4. 🔨 Build aplikasi (npm install + npm run build)
5. 🧪 Run tests
6. 🏷️ Create git tag dan push
7. 🚀 Publish ke GitHub
8. 📊 Show summary

---

## 🎯 Hasil yang Diharapkan

Setelah proses selesai, pengguna akan dapat:

### ✅ Untuk Pengguna Aplikasi:
1. **Buka aplikasi KaDeDe Toolkit**
2. **Masuk ke Settings → Updates**
3. **Klik "Check for Updates"**
4. **Jika ada update baru, akan muncul notifikasi**
5. **Klik "Download Update"** untuk mengunduh
6. **Klik "Install Update"** untuk menginstal
7. **Aplikasi akan restart dengan versi terbaru**

### ✅ Untuk Developer:
1. **Release baru tersedia di GitHub**: https://github.com/KadedeToolkit/Toolkit/releases
2. **Auto-update berfungsi untuk semua pengguna**
3. **Firebase Analytics mencatat update statistics**

---

## 🔧 Troubleshooting

### ❌ Problem: "GH_TOKEN not set"
**Solution:**
```bash
# Set environment variable
$env:GH_TOKEN = "ghp_your_token_here"

# Atau buat file .env di root project:
GH_TOKEN=ghp_your_token_here
```

### ❌ Problem: "Build failed"
**Solution:**
```bash
# Clean install dependencies
rm -rf node_modules
npm install

# Try build manually
npm run build
```

### ❌ Problem: "Git working directory not clean"
**Solution:**
```bash
# Commit changes
git add .
git commit -m "Fix before release"

# Or stash changes
git stash
```

### ❌ Problem: "Automatic publish failed"
**Solution:**
Script akan memberikan instruksi manual:
1. Go to: https://github.com/KadedeToolkit/Toolkit/releases/new
2. Tag version: v1.0.x
3. Upload installer dari dist/ directory
4. Upload latest.yml dari dist/ directory
5. Publish release

---

## 📊 Monitoring Update Success

### 1️⃣ GitHub Release Stats
- Cek download count di: https://github.com/KadedeToolkit/Toolkit/releases
- Monitor release assets (installer + latest.yml)

### 2️⃣ Firebase Analytics (jika dikonfigurasi)
- Update check events
- Download success/failure rates
- Installation completion rates

### 3️⃣ User Feedback
- Monitor issue reports
- Check user reviews
- Track support requests

---

## 🎉 Quick Commands Summary

```bash
# Test everything
npm run test-update

# Full automated release
npm run release-full

# Manual step-by-step
npm run build-and-publish

# Just build (no publish)
npm run build

# Just publish existing build
npm run release-auto
```

---

## 📚 Related Documentation

- [`UPDATE_SYSTEM.md`](./UPDATE_SYSTEM.md) - Sistem update lengkap
- [`UPDATE_SYSTEM_FIREBASE_INTEGRATION.md`](./UPDATE_SYSTEM_FIREBASE_INTEGRATION.md) - Integrasi Firebase
- [`GITHUB_SETUP_GUIDE.md`](./GITHUB_SETUP_GUIDE.md) - Setup GitHub repository
- [`RELEASE_PUBLICATION_GUIDE.md`](./RELEASE_PUBLICATION_GUIDE.md) - Panduan publikasi detail

---

**🚀 Ready to release? Run: `npm run release-full`**