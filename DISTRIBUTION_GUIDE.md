# KaDeDe Toolkit - Panduan Distribusi Aplikasi

## Overview
Panduan ini menjelaskan cara membuat file instalasi yang aman dan mudah didistribusikan untuk KaDeDe Toolkit.

## Persiapan Sebelum Build

### 1. Verifikasi Konfigurasi Keamanan
- ✅ Developer tools diblokir di production mode
- ✅ Security measures aktif untuk user umum
- ✅ Firebase credentials aman
- ✅ Environment variables dikonfigurasi dengan benar

### 2. Update Versi Aplikasi
```bash
# Update version di package.json
npm version patch  # untuk bug fixes
npm version minor  # untuk new features
npm version major  # untuk breaking changes
```

### 3. Clean Build Environment
```bash
npm run clean
npm install
```

## Build Process

### 1. Development Build (Testing)
```bash
# Build untuk testing lokal
npm run build
```

### 2. Production Build
```bash
# Build untuk distribusi
npm run dist
```

### 3. Build dengan Auto-Update
```bash
# Build dan publish ke GitHub releases
npm run publish
```

## Konfigurasi Keamanan untuk Distribusi

### 1. Code Signing (Recommended)
Untuk distribusi yang aman, aplikasi harus di-sign:

```json
// Tambahkan ke package.json build config
"win": {
  "certificateFile": "path/to/certificate.p12",
  "certificatePassword": "your-certificate-password",
  "signingHashAlgorithms": ["sha256"],
  "signDlls": true
}
```

### 2. Environment Variables untuk Production
Buat file `.env.production`:
```env
NODE_ENV=production
ELECTRON_IS_DEV=false
DEBUG=false
```

### 3. Firebase Security
- Pastikan Firebase rules membatasi akses
- Gunakan service account dengan permissions minimal
- Encrypt sensitive data

## File Output Distribusi

Setelah build berhasil, file berikut akan tersedia di folder `dist/`:

### 1. Installer (NSIS)
- `KaDeDe Toolkit Launcher Setup 1.0.0.exe` - File installer utama
- `KaDeDe Toolkit Launcher Setup 1.0.0.exe.blockmap` - Checksum file

### 2. Portable Version
- `win-unpacked/` - Folder aplikasi portable
- `KaDeDe Toolkit Launcher.exe` - Executable utama

### 3. Update Files
- `latest.yml` - Metadata untuk auto-updater
- `builder-effective-config.yaml` - Build configuration

## Distribusi yang Aman

### 1. Verifikasi File Integrity
```bash
# Generate checksums untuk verifikasi
certutil -hashfile "KaDeDe Toolkit Launcher Setup 1.0.0.exe" SHA256
```

### 2. Virus Scanning
- Scan semua file dengan antivirus sebelum distribusi
- Submit ke VirusTotal untuk verifikasi publik

### 3. Digital Signature Verification
```bash
# Verifikasi signature (jika sudah di-sign)
signtool verify /pa "KaDeDe Toolkit Launcher Setup 1.0.0.exe"
```

## Metode Distribusi

### 1. GitHub Releases (Recommended)
```bash
# Automatic release dengan auto-updater
npm run publish
```

**Keuntungan:**
- Auto-update terintegrasi
- Version control
- Download statistics
- Secure hosting

### 2. Direct Download
- Upload installer ke website/server
- Provide SHA256 checksums
- Include installation instructions

### 3. Package Managers
```bash
# Chocolatey (Windows)
choco install kadede-toolkit

# Winget (Windows)
winget install KaDeDe.Toolkit
```

## Installation Instructions untuk User

### Sistem Requirements
- Windows 10/11 (64-bit)
- .NET Framework 4.7.2 atau lebih baru
- 500MB free disk space
- Internet connection (untuk updates)

### Installation Steps
1. Download `KaDeDe Toolkit Launcher Setup 1.0.0.exe`
2. Right-click → "Run as administrator" (jika diperlukan)
3. Follow installation wizard
4. Launch aplikasi dari Start Menu atau Desktop shortcut

### Security Warnings
- Windows SmartScreen mungkin menampilkan warning untuk aplikasi unsigned
- User dapat klik "More info" → "Run anyway"
- Untuk menghindari ini, gunakan code signing certificate

## Auto-Update System

### Konfigurasi Update Server
- GitHub Releases sebagai update server
- Automatic check setiap startup
- User notification untuk updates tersedia

### Update Process
1. App checks GitHub releases
2. Download update jika tersedia
3. Install dan restart aplikasi
4. Backup data user sebelum update

## Security Checklist untuk Distribusi

- [ ] Code signed dengan valid certificate
- [ ] Virus scan passed
- [ ] Developer tools diblokir di production
- [ ] Firebase credentials secure
- [ ] No debug information dalam build
- [ ] Environment variables dikonfigurasi untuk production
- [ ] Auto-updater berfungsi dengan benar
- [ ] Installation tested di clean Windows environment
- [ ] Uninstallation bersih (tidak meninggalkan file)

## Troubleshooting Distribusi

### Build Errors
```bash
# Clear cache dan rebuild
npm run clean
rm -rf node_modules
npm install
npm run build
```

### Signing Issues
- Pastikan certificate valid dan tidak expired
- Check certificate password
- Verify certificate chain

### Update Issues
- Verify GitHub repository access
- Check release tags format
- Ensure latest.yml is accessible

## Best Practices

1. **Version Management**
   - Use semantic versioning (x.y.z)
   - Tag releases di Git
   - Maintain changelog

2. **Security**
   - Regular security audits
   - Keep dependencies updated
   - Monitor for vulnerabilities

3. **Testing**
   - Test installer di multiple Windows versions
   - Verify auto-update functionality
   - Test uninstallation process

4. **Documentation**
   - Provide clear installation instructions
   - Include system requirements
   - Document known issues

## Support dan Maintenance

- Monitor GitHub issues untuk bug reports
- Regular updates untuk security patches
- User feedback collection
- Performance monitoring

Dengan mengikuti panduan ini, KaDeDe Toolkit dapat didistribusikan dengan aman dan mudah kepada user umum.