# KaDeDe Toolkit - Dokumentasi Alur Kerja dan Proses

## Daftar Isi
1. [Gambaran Umum](#gambaran-umum)
2. [Arsitektur Aplikasi](#arsitektur-aplikasi)
3. [Alur Kerja Utama](#alur-kerja-utama)
4. [Struktur Modul](#struktur-modul)
5. [Proses Inisialisasi](#proses-inisialisasi)
6. [Sistem Autentikasi](#sistem-autentikasi)
7. [Manajemen Modul](#manajemen-modul)
8. [Integrasi Firebase](#integrasi-firebase)
9. [Sistem Logging](#sistem-logging)
10. [UI dan Interaksi User](#ui-dan-interaksi-user)
11. [Pengembangan Lanjutan](#pengembangan-lanjutan)

---

## Gambaran Umum

KaDeDe Toolkit adalah aplikasi desktop berbasis Electron yang berfungsi sebagai launcher dan manager untuk berbagai tools utility. Aplikasi ini mengintegrasikan tiga modul utama:

- **Instagram Downloader**: Download konten dari Instagram
- **Cloud Uploader**: Upload file ke berbagai platform cloud
- **KaDeDe ReWriter**: Tool AI untuk rewriting teks

### Teknologi Stack
- **Frontend**: HTML, CSS, JavaScript (Vanilla)
- **Backend**: Node.js dengan Electron
- **Database**: Firebase Firestore
- **Authentication**: Firebase Auth
- **Storage**: Electron Store untuk data lokal
- **Logging**: Winston dengan rotasi file harian

---

## Arsitektur Aplikasi

```
KaDeDe Toolkit
├── Main Process (main.js)
│   ├── Window Management
│   ├── IPC Handlers
│   ├── Module Initialization
│   └── Firebase Integration
├── Renderer Process (renderer.js)
│   ├── UI Management
│   ├── User Authentication
│   ├── Module Interaction
│   └── Event Handling
├── Preload Script (preload.js)
│   ├── API Exposure
│   ├── Security Bridge
│   └── Context Isolation
└── Modules
    ├── Instagram Downloader
    ├── Cloud Uploader
    ├── KaDeDe ReWriter
    └── Shared Utilities
```

### Komponen Utama

1. **Main Process**: Mengelola window, IPC, dan lifecycle aplikasi
2. **Renderer Process**: Menangani UI dan interaksi user
3. **Module Manager**: Mengelola inisialisasi dan komunikasi antar modul
4. **Shared Utilities**: Library bersama untuk logging, config, UI components
5. **Firebase Services**: Integrasi dengan Firebase untuk auth dan database

---

## Alur Kerja Utama

### 1. Startup Sequence
```
1. App Ready Event
   ↓
2. Initialize Firebase Admin SDK
   ↓
3. Initialize Integrated Modules
   ↓
4. Create Main Window
   ↓
5. Load UI (index.html)
   ↓
6. Initialize Renderer Process
   ↓
7. Setup Event Listeners
   ↓
8. Ready for User Interaction
```

### 2. Module Launch Flow
```
User Clicks Tool Button
   ↓
Check User Permissions
   ↓
Validate Module Availability
   ↓
Load Module UI
   ↓
Initialize Module Instance
   ↓
Setup Event Listeners
   ↓
Display Module Interface
   ↓
Handle User Actions
```

### 3. Data Flow
```
User Input → Renderer Process → IPC → Main Process → Module → Firebase/Local Storage
                                                      ↓
UI Update ← Renderer Process ← IPC ← Main Process ← Event Emission
```

---

## Struktur Modul

### Base Module Structure
Setiap modul mengikuti struktur standar:

```javascript
class ModuleBase extends EventEmitter {
    constructor() {
        this.name = 'Module Name';
        this.version = '1.0.0';
        this.isInitialized = false;
        this.config = {};
        this.statistics = {};
    }
    
    async initialize() { /* Setup module */ }
    async cleanup() { /* Cleanup resources */ }
    async getUI() { /* Return UI content */ }
    async handleAction(action, data) { /* Handle user actions */ }
    getMetadata() { /* Return module info */ }
}
```

### Module Manager
Mengelola semua modul melalui:
- **Initialization**: Inisialisasi semua modul secara paralel
- **Event Routing**: Meneruskan event antar modul
- **Resource Management**: Mengelola cleanup dan memory
- **Health Monitoring**: Memantau status modul

---

## Proses Inisialisasi

### 1. Firebase Initialization
```javascript
// 1. Load Firebase Config
const config = loadFirebaseConfig();

// 2. Initialize Admin SDK
firebaseAdmin.initializeApp({
    credential: firebaseAdmin.credential.cert(serviceAccount),
    projectId: config.projectId
});

// 3. Test Connection
const testResult = await testFirebaseConnection();

// 4. Setup Firestore
const db = firebaseAdmin.firestore();
```

### 2. Module Initialization
```javascript
// 1. Create Module Instances
const modules = [
    new InstagramDownloaderModule(),
    new CloudUploaderModule(),
    new KaDeDeReWriterModule()
];

// 2. Initialize All Modules
const initResults = await Promise.allSettled(
    modules.map(module => module.initialize())
);

// 3. Handle Failed Modules
const failedModules = initResults
    .filter(result => result.status === 'rejected')
    .map((result, index) => ({ name: modules[index].name, error: result.reason }));

// 4. Register Successful Modules
successfulModules.forEach(module => {
    moduleManager.register(module.name, module);
});
```

### 3. UI Initialization
```javascript
// 1. Load DOM Elements
const elements = {
    navItems: document.querySelectorAll('.nav-item'),
    contentSections: document.querySelectorAll('.content-section'),
    actionCards: document.querySelectorAll('.action-card')
};

// 2. Setup Event Listeners
elements.actionCards.forEach(card => {
    card.addEventListener('click', handleModuleLaunch);
});

// 3. Initialize Components
initWindowControls();
initLogin();
initToolLaunchers();
initUserManagement();
```

---

## Sistem Autentikasi

### Authentication Flow
```
1. User Input Credentials
   ↓
2. Validate Input Format
   ↓
3. Generate Device Fingerprint
   ↓
4. Send to Firebase Auth
   ↓
5. Verify User Permissions
   ↓
6. Create Session Token
   ↓
7. Store User Data
   ↓
8. Update UI State
   ↓
9. Start Session Timeout
```

### Permission System
```javascript
const permissions = {
    'cloud_uploader': ['admin', 'uploader'],
    'instagram_downloader': ['admin', 'downloader'],
    'rewriter': ['admin', 'writer'],
    'user_management': ['admin'],
    'settings': ['admin']
};

function checkPermission(action, userRole) {
    return permissions[action]?.includes(userRole) || false;
}
```

### Session Management
- **Timeout**: 30 menit inaktivitas
- **Activity Tracking**: Mouse, keyboard, scroll events
- **Auto Logout**: Saat session expired
- **Device Fingerprinting**: Untuk keamanan tambahan

---

## Manajemen Modul

### Module Lifecycle
```
Registration → Initialization → Active → Cleanup → Destroyed
```

### Event System
```javascript
// Module Events
module.on('progress', (data) => {
    mainWindow.webContents.send('module-progress', data);
});

module.on('complete', (result) => {
    mainWindow.webContents.send('module-complete', result);
});

module.on('error', (error) => {
    mainWindow.webContents.send('module-error', error);
});
```

### Resource Management
- **Memory Monitoring**: Track module memory usage
- **Cleanup Handlers**: Proper resource disposal
- **Error Recovery**: Automatic restart untuk module yang crash
- **Performance Metrics**: Monitoring kinerja module

---

## Integrasi Firebase

### Services
1. **Authentication**: User login/logout
2. **Firestore**: Data storage dan sync
3. **Analytics**: Usage tracking
4. **Crash Reporting**: Error monitoring

### Data Structure
```javascript
// Users Collection
{
    uid: 'user_id',
    email: 'user@example.com',
    role: 'admin|user',
    permissions: ['cloud_uploader', 'instagram_downloader'],
    lastLogin: timestamp,
    deviceFingerprint: 'fingerprint_hash'
}

// Usage Analytics
{
    userId: 'user_id',
    module: 'instagram-downloader',
    action: 'download',
    timestamp: timestamp,
    metadata: { url: 'instagram_url', success: true }
}
```

### Connection Management
- **Retry Logic**: Automatic reconnection
- **Offline Mode**: Local storage fallback
- **Sync Queue**: Pending operations saat offline
- **Health Checks**: Periodic connection testing

---

## Sistem Logging

### Log Levels
- **DEBUG**: Development information
- **INFO**: General information
- **WARN**: Warning messages
- **ERROR**: Error messages

### Log Structure
```javascript
{
    timestamp: '2025-01-24T10:30:00.000Z',
    level: 'INFO',
    message: 'Module initialized successfully',
    module: 'instagram-downloader',
    metadata: {
        userId: 'user_id',
        action: 'initialize',
        duration: 1500
    }
}
```

### File Management
- **Daily Rotation**: File baru setiap hari
- **Size Limits**: Max 10MB per file
- **Retention**: Keep 30 hari
- **Compression**: Gzip untuk file lama

---

## UI dan Interaksi User

### Component Architecture
```
App Container
├── Title Bar (Custom)
│   ├── Logo & Title
│   └── Window Controls
├── Sidebar
│   ├── User Section
│   └── Navigation Menu
└── Content Area
    ├── Dashboard
    ├── Tools Section
    ├── User Management
    └── Settings
```

### State Management
```javascript
const appState = {
    currentUser: null,
    activeModule: null,
    moduleStates: {},
    permissions: [],
    isOnline: true,
    lastActivity: timestamp
};
```

### Event Handling
- **IPC Communication**: Main ↔ Renderer
- **Module Events**: Progress, completion, errors
- **UI Events**: Clicks, form submissions, navigation
- **System Events**: Window controls, session timeout

---

## Pengembangan Lanjutan

### Menambah Modul Baru

1. **Buat Struktur Folder**
```
modules/
└── new-module/
    ├── index.js          # Main module class
    ├── new-module.js     # Core logic
    ├── ui.html          # UI template
    ├── styles.css       # Module styles
    └── script.js        # Client-side logic
```

2. **Implement Base Class**
```javascript
class NewModule extends EventEmitter {
    constructor() {
        super();
        this.name = 'New Module';
        this.version = '1.0.0';
        // ... other properties
    }
    
    async initialize() {
        // Module initialization logic
    }
    
    async getUI() {
        // Return UI content
    }
    
    async handleAction(action, data) {
        // Handle user actions
    }
}
```

3. **Register di Module Manager**
```javascript
// modules/index.js
const NewModule = require('./new-module');

// Add to initialization
const newModule = new NewModule();
await newModule.initialize();
moduleManager.register('new-module', newModule);
```

4. **Update UI**
```html
<!-- Add to index.html -->
<button class="action-card" data-action="launch-new-module">
    <div class="action-icon">
        <i class="fas fa-new-icon"></i>
    </div>
    <div class="action-info">
        <h3>New Module</h3>
        <p>Description of new module</p>
    </div>
</button>
```

### Best Practices

1. **Error Handling**
   - Always wrap async operations dalam try-catch
   - Provide meaningful error messages
   - Log errors dengan context yang cukup

2. **Performance**
   - Lazy load modules yang tidak digunakan
   - Cleanup resources saat module ditutup
   - Monitor memory usage

3. **Security**
   - Validate semua user input
   - Sanitize data sebelum storage
   - Implement proper permission checks

4. **Testing**
   - Unit tests untuk core logic
   - Integration tests untuk module interaction
   - E2E tests untuk user workflows

### Debugging

1. **Development Mode**
```bash
npm run dev  # Enables hot reload dan dev tools
```

2. **Debug Console**
   - F12 atau Ctrl+Shift+I untuk dev tools
   - Console logs untuk debugging
   - Network tab untuk Firebase requests

3. **Log Files**
   - Check `logs/` folder untuk application logs
   - Daily rotation dengan timestamp
   - Error stack traces untuk debugging

### Deployment

1. **Build Process**
```bash
npm run build      # Build untuk semua platform
npm run build-win  # Build khusus Windows
```

2. **Distribution**
   - NSIS installer untuk Windows
   - Auto-updater support
   - Code signing untuk security

---

## Kesimpulan

KaDeDe Toolkit menggunakan arsitektur modular yang memungkinkan pengembangan dan maintenance yang mudah. Dengan sistem event-driven dan proper separation of concerns, aplikasi ini dapat dengan mudah diperluas dengan modul-modul baru.

Untuk pengembangan selanjutnya, fokus pada:
- Penambahan modul baru sesuai kebutuhan
- Optimasi performance dan memory usage
- Peningkatan security dan error handling
- Implementasi testing yang comprehensive
- Documentation yang lebih detail untuk setiap modul

---

*Dokumentasi ini akan terus diupdate seiring dengan perkembangan aplikasi.*