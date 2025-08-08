# KaDeDe Toolkit

Aplikasi desktop terintegrasi yang menggabungkan semua tools KaDeDe dalam satu interface yang modern dan mudah digunakan.

## Fitur Utama

### 🎯 Main Menu Dashboard
- **Dashboard Overview**: Statistik penggunaan tools dan quick actions
- **User Management**: Sistem login sederhana untuk personalisasi
- **Modern UI**: Interface yang clean dan responsive dengan gradient design
- **Unified Application**: Semua tools berjalan dalam satu aplikasi terintegrasi

### 🛠️ Integrated Tools
1. **Cloud Uploader** (v1.2.0)
   - Upload files ke multiple cloud platforms
   - Firebase Cloud Storage integration
   - Drag & drop interface dengan progress tracking
   - Teknologi: Electron + Firebase
   - Status: Ready to launch

2. **Instagram Downloader** (v1.1.0)
   - Download konten Instagram (posts, reels, stories)
   - Bulk download dari user profiles
   - Automatic caption extraction
   - CSV export untuk download history
   - **Enhanced Error Handling**: Comprehensive error handling dengan detailed logging
   - **Robust Download Process**: Validasi URL, retry mechanism, dan progress tracking
   - **Improved User Feedback**: Detailed error messages dan status notifications
   - **File Verification**: Automatic file validation setelah download
   - Teknologi: Electron + Instagram APIs
   - Status: Ready to launch

3. **KaDeDe ReWriter** (v1.0.0)
   - AI-powered text rewriting dan generation
   - Multiple AI provider support (OpenAI, Anthropic, Google)
   - Various rewriting modes dan language support
   - Custom prompt dan batch processing
   - Teknologi: Electron + AI APIs
   - Status: Ready to launch

### 🏗️ Modular Architecture
- **Integrated Modules**: Semua tools terintegrasi dalam satu aplikasi
- **Shared Utilities**: Common functions dan UI components
- **Centralized Configuration**: Unified settings management melalui `modules/shared/app-config.js` untuk pengaturan jendela, mode pengembangan, dan timeout sesi.
- **Consistent Logging**: Standardized logging across modules
- **Event-driven Architecture**: Loose coupling between components
- **Single Process**: Semua tools berjalan dalam satu proses Electron
- **Modal Management**: Sistem modal yang mencegah pembukaan multiple windows
- **Launch Protection**: Mencegah multiple launch dari tool yang sama secara bersamaan

### 👤 User Management & Security
- **Firebase Authentication**: Secure user authentication dengan Firebase
- **Role-based Access Control**: Akses fitur berdasarkan role dan permission pengguna
- **Session Management**: Automatic session timeout dan device fingerprinting
- **User Preferences**: Storage preferensi pengguna dengan sinkronisasi Firebase
- **Security Features**: Device binding, session validation, dan audit logging
- **Permission System**: Granular permission control untuk setiap fitur
  - `cloud_uploader`: Akses Cloud Uploader
  - `instagram_downloader`: Akses Instagram Downloader
  - `rewriter`: Akses KaDeDe ReWriter
  - `user_management`: Akses User Management
  - `settings`: Akses Settings
  - `my_tools`: Akses My Tools dashboard

## Recent Updates

### Bug Fix - Async/Await Error Resolution

**Masalah yang Diperbaiki:**
- Error `Uncaught SyntaxError: await is only valid in async functions` saat mengklik tombol login
- Callback `onload` dan `onerror` di `renderer.js` menggunakan `await` tanpa deklarasi `async`

**Perbaikan yang Dilakukan:**
- Mengubah callback `onload` dan `onerror` menjadi `async` functions di `renderer.js` baris 756 dan 762
- Memastikan semua fungsi yang menggunakan `await` telah dideklarasikan sebagai `async`
- Verifikasi komprehensif terhadap seluruh codebase untuk mencegah error serupa

**Hasil:**
- Tombol login sekarang berfungsi normal tanpa error sintaks
- Modul login dapat dimuat dengan benar
- Aplikasi berjalan stabil tanpa error async/await

### Instagram Downloader v1.1.0 - Enhanced Error Handling

**Perbaikan Error Handling yang Dilakukan:**

1. **Fungsi `analyzeUrl`**:
   - Validasi URL yang lebih ketat
   - Penanganan error spesifik untuk setiap tipe konten
   - Logging yang lebih informatif dengan detail error
   - Estimasi ukuran dan waktu download
   - Fallback mechanism untuk scraping yang gagal

2. **Fungsi `startDownload`**:
   - Tracking success/failure count untuk multiple URLs
   - Partial success handling (beberapa URL berhasil, beberapa gagal)
   - Notifikasi yang lebih informatif berdasarkan hasil
   - Reset UI state yang proper saat error
   - Individual error handling per URL

3. **Fungsi `downloadContent`**:
   - Validasi URL dan dependencies sebelum download
   - Inisialisasi otomatis dependencies jika belum ada
   - Validasi dan pembuatan direktori penyimpanan
   - Logging progres yang detail

4. **Fungsi `downloadSingleContent`**:
   - Validasi URL dan save location yang komprehensif
   - Progress tracking dengan byte count
   - Verifikasi file setelah download (existence dan size)
   - Error handling untuk stream download
   - Fallback ke info file jika media extraction gagal

5. **Fungsi `processQueue`**:
   - Timeout handling untuk URL analysis
   - Progress tracking dengan percentage
   - Detailed logging untuk setiap tahap proses
   - Proper queue management dengan delay
   - Event emission untuk progress dan completion

**Manfaat Perbaikan:**
- User mendapat feedback yang lebih jelas saat terjadi error
- Proses download lebih stabil dan reliable
- Logging yang detail memudahkan debugging
- Automatic recovery dari error yang bisa diperbaiki
- Better user experience dengan progress tracking

## Teknologi yang Digunakan

- **Frontend**: HTML5, CSS3, JavaScript
- **Backend**: Electron.js
- **Storage**: electron-store
- **UI Framework**: Custom CSS dengan gradient design
- **Icons**: Font Awesome 6

## Instalasi dan Setup

### Prerequisites
- Node.js (v16 atau lebih baru)
- npm atau yarn
- Python 3.8+ (untuk KaDeDe ReWriter)
- Firebase project dengan Firestore database (untuk user management)
- Firebase Admin SDK service account key

### Langkah Instalasi

1. **Clone atau download project**
   ```bash
   cd KaDeDe_Toolkit
   ```

2. **Install dependencies untuk launcher utama**
   ```bash
   npm install
   ```

3. **Setup Firebase (untuk user management)**
   - Buat project Firebase di [Firebase Console](https://console.firebase.google.com/)
   - Aktifkan Firestore Database
   - Generate service account key dari Project Settings > Service Accounts
   - Simpan file service account key sebagai `firebase-config.json` di root project
   - Lihat `FIREBASE_SETUP.md` untuk panduan detail

4. **Jalankan aplikasi**
   ```bash
   npm start
   ```
   
   Aplikasi akan otomatis berjalan dalam mode terintegrasi dengan semua tools tersedia langsung di dalam interface utama.

## Development

To run the application in development mode:

```bash
npm start
```

To run the integrated version in development mode:

```bash
npm run dev:integrated
```

### Code Quality and Formatting

This project uses ESLint for linting and Prettier for code formatting to ensure consistent code style and catch potential issues.

**Installation (already included in `npm install`):

ESLint and Prettier are installed as development dependencies. If you haven't already, run:

```bash
npm install
```

**Usage:**

- To lint the codebase and identify potential issues:

```bash
npm run lint
```

- To automatically fix linting issues (where possible):

```bash
npm run lint:fix
```

- To format the codebase using Prettier:

```bash
npm run format
```

- To check if the codebase is formatted correctly (without making changes):

```bash
npm run format:check
```

## Cara Penggunaan

### 1. Login (Wajib untuk akses fitur)
- Klik tombol "Login" di sidebar atau tombol "Login Now" di dashboard
- Masukkan email dan password yang terdaftar di Firebase
- Sistem akan memvalidasi kredensial dan role pengguna
- Setelah login berhasil:
  - Modal login akan tertutup otomatis
  - UI akan menampilkan fitur sesuai role dan permission
  - Session akan dimulai dengan timeout otomatis
  - Fitur yang tidak diizinkan akan disembunyikan

### 2. Dashboard
- Lihat statistik tools yang tersedia
- Quick launch tools dari dashboard
- Monitor penggunaan harian

### 3. My Tools
- Akses semua tools terintegrasi dalam satu tempat
- Beralih antar tools dengan mudah
- Semua tools berjalan dalam satu aplikasi

### 4. Settings
- Atur preferensi user
- Konfigurasi aplikasi
- Pilih theme (future feature)

## Struktur Project

```
KaDeDe_Toolkit/
├── main.js                 # Main Electron process
├── index.html             # UI utama
├── renderer.js            # Frontend logic
├── preload.js             # Preload script
├── package.json           # Dependencies
├── firebase-*.js          # Firebase services
├── assets/                # App assets
│   ├── css/              # Stylesheets
│   └── icons/            # App icons
├── config/               # Configuration files
├── logs/                 # Application logs
└── modules/              # Integrated modules
    ├── cloud-uploader/   # Cloud Uploader module
    ├── instagram-downloader/ # Instagram Downloader module
    ├── kadede-rewriter/  # KaDeDe ReWriter module
    └── shared/          # Shared utilities
        ├── app-config.js # App configuration
        ├── logger.js    # Logging system
        └── utils.js     # Utility functions
```

## Fitur yang Akan Datang

- [ ] Theme customization (dark/light mode)
- [ ] Backup dan restore settings
- [ ] Real-time status monitoring

## Build untuk Production

```bash
# Build untuk Windows
npm run build-win

# Build untuk semua platform
npm run build
```

## Troubleshooting

### Module tidak bisa diakses
1. Pastikan aplikasi berjalan dalam mode terintegrasi
2. Check console untuk error messages
3. Restart aplikasi

### UI tidak responsive
1. Refresh aplikasi dengan Ctrl+R
2. Check console untuk error messages
3. Pastikan semua file CSS dan JS ter-load dengan benar

### Error saat startup
1. Pastikan semua dependencies sudah terinstall dengan `npm install`
2. Check apakah ada konflik port atau file yang hilang
3. Lihat log aplikasi untuk detail error

### Multiple windows terbuka (FIXED)
**Masalah**: Ketika membuka fitur (Instagram Downloader, Cloud Uploader, ReWriter), terbuka banyak jendela modal.

**Solusi yang telah diterapkan**:
1. **Modal Management**: Sistem otomatis menutup modal yang sudah ada sebelum membuka yang baru
2. **Launch Protection**: Mencegah multiple klik pada tombol launch dalam waktu bersamaan
3. **Event Listener Cleanup**: Proper cleanup untuk event listeners saat modal ditutup
4. **State Management**: Tracking status launching untuk mencegah konflik

**Fitur perbaikan**:
- Hanya satu modal yang bisa terbuka dalam satu waktu
- Tombol launch disabled sementara saat proses opening
- Proper cleanup saat modal ditutup dengan ESC atau klik overlay
- Notifikasi warning jika user mencoba membuka tool yang sedang loading

## Kontribusi

Untuk berkontribusi pada project ini:
1. Fork repository
2. Buat feature branch
3. Commit changes
4. Push ke branch
5. Buat Pull Request

## Lisensi

MIT License - lihat file LICENSE untuk detail lengkap.

## Kontak

Untuk pertanyaan atau support, hubungi tim KaDeDe.

---

**KaDeDe Toolkit** - Satu aplikasi terintegrasi untuk semua tools KaDeDe Anda! 🚀