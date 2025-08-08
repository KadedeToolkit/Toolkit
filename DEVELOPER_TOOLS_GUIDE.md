# Developer Tools Access Guide

## Overview
KaDeDe Toolkit telah dikonfigurasi untuk memberikan akses developer tools yang kondisional berdasarkan mode aplikasi:

- **Development Mode**: Developer tools dapat diakses
- **Production Mode**: Developer tools diblokir untuk keamanan

## Mode Detection
Aplikasi mendeteksi development mode berdasarkan:

1. Environment variable `NODE_ENV=development`
2. Command line argument `--dev`
3. Jika aplikasi dijalankan dengan `npm start`
4. Jika aplikasi dijalankan dari command line dengan `npm`

## Developer Tools Shortcuts

### Development Mode (Diizinkan)
- **F12**: Membuka Developer Tools
- **Ctrl+Shift+I**: Membuka Developer Tools
- **Ctrl+Shift+J**: Membuka Console
- **Ctrl+Shift+C**: Membuka Element Inspector
- **Right Click**: Context menu diizinkan

### Production Mode (Diblokir)
- Semua shortcut developer tools diblokir
- Right click context menu diblokir
- Akses developer tools dicegah

### Selalu Diblokir (Keamanan)
- **Ctrl+U**: View Source (selalu diblokir)
- **Ctrl+S**: Save Page (selalu diblokir)

## Testing

### Menguji Development Mode
1. Jalankan aplikasi dengan `npm start`
2. Tekan F12 atau Ctrl+Shift+I
3. Developer tools harus terbuka

### Menguji Production Mode
1. Build aplikasi untuk production
2. Jalankan executable yang sudah di-build
3. Tekan F12 atau Ctrl+Shift+I
4. Developer tools harus terblokir

## Implementation Details

### Files Modified
1. **main.js**: Conditional developer tools access di main process
2. **renderer.js**: Conditional security measures di renderer process
3. **preload.js**: Development mode detection function

### Security Features
- Conditional blocking berdasarkan environment
- Multiple detection methods untuk development mode
- Fallback security untuk production
- Selective blocking (beberapa shortcut selalu diblokir)

## Notes
- Implementasi ini memungkinkan developer untuk debugging saat development
- User akhir tidak dapat mengakses developer tools di production
- Keamanan tetap terjaga dengan selective blocking
- Compatible dengan workflow development yang ada