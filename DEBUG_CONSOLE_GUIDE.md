# Debug Console Guide

## Masalah: Log Konsol Terhapus Otomatis

Jika Anda mengalami masalah di mana log konsol di Developer Tools terhapus secara otomatis setiap detik, ini disebabkan oleh fitur keamanan yang membersihkan konsol secara berkala.

## Solusi

### 1. Menggunakan Konfigurasi Debug (Direkomendasikan)

Kami telah membuat sistem konfigurasi debug yang memungkinkan Anda mengontrol pembersihan konsol tanpa mengedit kode:

**File:** `config/debug.json`
```json
{
  "enableConsoleClearing": false,
  "consoleCleanInterval": 1000,
  "enableDevToolsDetection": true,
  "enableSecurityMeasures": true,
  "debugMode": true
}
```

**Pengaturan:**
- `enableConsoleClearing`: `false` = Nonaktifkan pembersihan konsol, `true` = Aktifkan
- `consoleCleanInterval`: Interval pembersihan dalam milidetik (default: 1000ms)
- `debugMode`: Mode debug untuk development

### 2. Cara Menggunakan

1. **Untuk Development/Debugging:**
   - Pastikan `enableConsoleClearing` diset ke `false`
   - Restart aplikasi
   - Log konsol tidak akan dibersihkan otomatis

2. **Untuk Production:**
   - Set `enableConsoleClearing` ke `true`
   - Log konsol akan dibersihkan setiap detik untuk keamanan

### 3. Mengubah Konfigurasi

Edit file `config/debug.json` dan restart aplikasi untuk menerapkan perubahan.

## Fitur Keamanan Lainnya

Aplikasi ini memiliki beberapa fitur keamanan:
- Disable right-click context menu
- Disable keyboard shortcuts untuk Developer Tools (F12, Ctrl+Shift+I, dll)
- Disable text selection (kecuali di input fields)
- Disable drag and drop (kecuali di file upload areas)
- Deteksi Developer Tools

Semua fitur ini dapat dikonfigurasi melalui file `config/debug.json`.

## Troubleshooting

### Jika Konfigurasi Tidak Bekerja:

1. **Periksa file konfigurasi:**
   ```bash
   # Pastikan file ada di:
   config/debug.json
   ```

2. **Periksa format JSON:**
   - Pastikan JSON valid
   - Gunakan JSON validator online jika perlu

3. **Restart aplikasi:**
   - Tutup aplikasi sepenuhnya
   - Jalankan ulang

4. **Periksa console log:**
   - Buka Developer Tools
   - Lihat pesan: "Debug config not found, console clearing disabled"
   - Atau: "Failed to load debug config, console clearing disabled"

### Jika Masih Bermasalah:

Jika konfigurasi tidak bekerja, Anda dapat menonaktifkan pembersihan konsol secara manual:

1. Buka file `renderer.js`
2. Cari baris yang berisi `console.clear()`
3. Tambahkan `//` di depan baris tersebut untuk menonaktifkannya
4. Restart aplikasi

## Catatan Penting

- **Development:** Selalu nonaktifkan pembersihan konsol saat debugging
- **Production:** Aktifkan kembali pembersihan konsol untuk keamanan
- **Backup:** Selalu backup konfigurasi sebelum mengubah

## Contoh Penggunaan

```javascript
// Untuk melihat error yang terjadi:
console.error('Error details:', error);
console.log('Debug info:', debugData);

// Log ini akan tetap terlihat jika enableConsoleClearing = false
```

Dengan konfigurasi ini, Anda dapat dengan mudah men-debug aplikasi tanpa kehilangan log penting di konsol.