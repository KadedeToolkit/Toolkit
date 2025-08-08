# Panduan Upload latest.yml ke GitHub Release

## Masalah
Sistem auto-update memerlukan file `latest.yml` yang tersedia di GitHub release, tetapi file ini tidak otomatis terupload saat rilis dibuat secara manual.

## Error yang Terjadi
Ketika user mencoba check update, muncul error:
```
Update error: Cannot find latest.yml in the latest release artifacts
(https://github.com/KadedeToolkit/Toolkit/releases/download/v1.0.2/latest.yml): HttpError: 404 "method: GET url"
```

## Solusi Manual

### Langkah 1: Persiapan File
1. Pastikan file `latest.yml` ada di direktori `dist/`
2. File ini berisi informasi versi dan installer:
   ```yaml
   version: 1.0.2
   files:
     - url: KaDeDe-Toolkit-Launcher-Setup-1.0.2.exe
       sha512: wX5ivecMVz95DUSCWRvCFWpnGRt6w6WtX5+3b+DBh7Sf0mFGvLHtv/uFqwl3fY5aZJNJEgkaclNhRpU9344aFw==
       size: 203212671
   path: KaDeDe-Toolkit-Launcher-Setup-1.0.2.exe
   sha512: wX5ivecMVz95DUSCWRvCFWpnGRt6w6WtX5+3b+DBh7Sf0mFGvLHtv/uFqwl3fY5aZJNJEgkaclNhRpU9344aFw==
   releaseDate: '2025-08-08T15:50:36.593Z'
   ```

### Langkah 2: Upload ke GitHub Release
1. **Buka GitHub Release**: https://github.com/KadedeToolkit/Toolkit/releases
2. **Pilih release v1.0.2** (yang sudah ada)
3. **Klik "Edit release"**
4. **Scroll ke bagian "Assets"**
5. **Drag & drop file `latest.yml`** dari direktori `dist/` ke area upload
6. **Klik "Update release"**

### Langkah 3: Verifikasi
1. Pastikan file `latest.yml` muncul di daftar assets release
2. Test download URL: https://github.com/KadedeToolkit/Toolkit/releases/download/v1.0.2/latest.yml
3. Jalankan test update system: `npm run test-update`

## Solusi Otomatis (Jika Token GitHub Valid)

Jika Anda memiliki GitHub token yang valid:

### Opsi 1: PowerShell Script
```powershell
powershell -ExecutionPolicy Bypass -File scripts/upload-latest-yml.ps1
```

### Opsi 2: Node.js Script
```bash
node scripts/upload-latest-yml.js
```

## Troubleshooting Token GitHub

Jika script otomatis gagal dengan error 401 Unauthorized:

1. **Periksa Token**:
   ```powershell
   echo "Token length: $($env:GH_TOKEN.Length)"
   ```

2. **Generate Token Baru**:
   - Buka: https://github.com/settings/tokens
   - Generate new token (classic)
   - Pilih scopes: `repo`, `write:packages`
   - Copy token dan set environment variable:
     ```powershell
     $env:GH_TOKEN = "your_new_token_here"
     ```

3. **Test Token**:
   ```powershell
   $headers = @{ 'Authorization' = "Bearer $env:GH_TOKEN" }
   Invoke-RestMethod -Uri 'https://api.github.com/user' -Headers $headers
   ```

## Pencegahan untuk Rilis Berikutnya

Untuk rilis berikutnya, pastikan:
1. Gunakan `npm run release-auto` jika token GitHub valid
2. Atau tambahkan langkah upload `latest.yml` dalam instruksi manual release
3. Selalu verifikasi keberadaan `latest.yml` setelah rilis dipublikasikan

## File Terkait
- `dist/latest.yml` - File yang perlu diupload
- `scripts/upload-latest-yml.ps1` - Script PowerShell untuk upload otomatis
- `scripts/upload-latest-yml.js` - Script Node.js untuk upload otomatis
- `MANUAL_RELEASE_INSTRUCTIONS.md` - Instruksi rilis manual

---
**Dibuat**: 2025-08-08  
**Versi**: 1.0.2  
**Status**: Perlu upload manual latest.yml