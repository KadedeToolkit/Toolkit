# Sistem Update Aplikasi KaDeDe Toolkit dengan Integrasi Firebase

## Overview Sistem Update Saat Ini

KaDeDe Toolkit menggunakan **electron-updater** dengan GitHub sebagai provider untuk sistem update otomatis. Sistem ini sudah terintegrasi dengan Firebase untuk manajemen user, dan dapat diperluas untuk mengelola file update.

## Arsitektur Update System

### 1. Komponen Utama

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   GitHub        │    │   Firebase      │    │   Electron App  │
│   Releases      │◄───┤   Firestore     │◄───┤   Auto-Updater  │
│                 │    │   Storage       │    │                 │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

### 2. File Konfigurasi

- **`app-update.yml`**: Konfigurasi electron-updater
- **`package.json`**: Build dan publish settings
- **`updater/auto-updater.js`**: Update manager implementation
- **`firebase-config.json`**: Firebase credentials

## Integrasi Firebase untuk Update Management

### 1. Struktur Data Firebase

#### Collection: `app_updates`
```javascript
{
  id: "update_v1.0.1",
  version: "1.0.1",
  releaseDate: "2025-01-27T10:00:00Z",
  downloadUrl: "https://github.com/owner/repo/releases/download/v1.0.1/app.exe",
  fileSize: 125000000, // bytes
  checksum: "sha256:abc123...",
  releaseNotes: "Bug fixes and improvements",
  isStable: true,
  channel: "latest", // latest, beta, alpha
  targetPlatforms: ["win32", "darwin", "linux"],
  minimumVersion: "1.0.0",
  forceUpdate: false,
  rolloutPercentage: 100, // gradual rollout
  metadata: {
    buildNumber: 123,
    commitHash: "abc123",
    buildDate: "2025-01-27T09:30:00Z"
  }
}
```

#### Collection: `update_logs`
```javascript
{
  id: "log_123",
  userId: "user_456",
  deviceId: "device_789",
  fromVersion: "1.0.0",
  toVersion: "1.0.1",
  updateStatus: "success", // checking, downloading, installing, success, failed
  startTime: "2025-01-27T10:00:00Z",
  endTime: "2025-01-27T10:05:00Z",
  errorMessage: null,
  downloadSpeed: 1024000, // bytes/second
  platform: "win32",
  appPath: "C:\\Program Files\\KaDeDe Toolkit"
}
```

### 2. Enhanced Update Manager

```javascript
// updater/firebase-update-manager.js
const { autoUpdater } = require('electron-updater');
const firebaseAdminService = require('../firebase-admin-service');

class FirebaseUpdateManager {
    constructor() {
        this.currentVersion = require('../package.json').version;
        this.deviceId = this.generateDeviceId();
        this.setupFirebaseUpdater();
    }

    async checkForUpdates() {
        try {
            // Check Firebase for available updates
            const availableUpdate = await this.getLatestUpdateFromFirebase();
            
            if (availableUpdate && this.isNewerVersion(availableUpdate.version)) {
                // Log update check
                await this.logUpdateActivity('checking', availableUpdate.version);
                
                // Check rollout eligibility
                if (this.isEligibleForUpdate(availableUpdate)) {
                    return availableUpdate;
                }
            }
            
            return null;
        } catch (error) {
            console.error('Error checking for updates:', error);
            // Fallback to GitHub releases
            return await autoUpdater.checkForUpdates();
        }
    }

    async getLatestUpdateFromFirebase() {
        const db = firebaseAdminService.db;
        const updatesRef = db.collection('app_updates');
        
        const snapshot = await updatesRef
            .where('isStable', '==', true)
            .where('targetPlatforms', 'array-contains', process.platform)
            .orderBy('releaseDate', 'desc')
            .limit(1)
            .get();
        
        if (!snapshot.empty) {
            return snapshot.docs[0].data();
        }
        
        return null;
    }

    async downloadUpdate(updateInfo) {
        try {
            await this.logUpdateActivity('downloading', updateInfo.version);
            
            // Use Firebase Storage URL or GitHub release URL
            const downloadUrl = updateInfo.downloadUrl;
            
            // Verify checksum
            const isValid = await this.verifyChecksum(downloadUrl, updateInfo.checksum);
            if (!isValid) {
                throw new Error('Update file checksum verification failed');
            }
            
            // Download using electron-updater
            return await autoUpdater.downloadUpdate();
        } catch (error) {
            await this.logUpdateActivity('failed', updateInfo.version, error.message);
            throw error;
        }
    }

    async installUpdate(updateInfo) {
        try {
            await this.logUpdateActivity('installing', updateInfo.version);
            autoUpdater.quitAndInstall();
        } catch (error) {
            await this.logUpdateActivity('failed', updateInfo.version, error.message);
            throw error;
        }
    }

    async logUpdateActivity(status, version, errorMessage = null) {
        try {
            const logData = {
                userId: this.getCurrentUserId(),
                deviceId: this.deviceId,
                fromVersion: this.currentVersion,
                toVersion: version,
                updateStatus: status,
                timestamp: new Date().toISOString(),
                errorMessage,
                platform: process.platform,
                appPath: process.execPath
            };

            const db = firebaseAdminService.db;
            await db.collection('update_logs').add(logData);
        } catch (error) {
            console.error('Error logging update activity:', error);
        }
    }

    isEligibleForUpdate(updateInfo) {
        // Check rollout percentage
        const rolloutHash = this.generateRolloutHash(this.deviceId, updateInfo.version);
        const rolloutNumber = parseInt(rolloutHash.substring(0, 2), 16) % 100;
        
        return rolloutNumber < updateInfo.rolloutPercentage;
    }

    generateRolloutHash(deviceId, version) {
        const crypto = require('crypto');
        return crypto.createHash('md5').update(deviceId + version).digest('hex');
    }
}
```

### 3. Firebase Storage Integration

```javascript
// Untuk menyimpan file update di Firebase Storage
const { getStorage, ref, uploadBytes, getDownloadURL } = require('firebase-admin/storage');

class UpdateFileManager {
    constructor() {
        this.storage = getStorage();
    }

    async uploadUpdateFile(filePath, version, platform) {
        try {
            const fileName = `updates/${version}/${platform}/app-${version}.exe`;
            const fileRef = ref(this.storage, fileName);
            
            const fileBuffer = fs.readFileSync(filePath);
            const uploadResult = await uploadBytes(fileRef, fileBuffer);
            
            const downloadUrl = await getDownloadURL(fileRef);
            
            return {
                success: true,
                downloadUrl,
                fileName,
                size: uploadResult.metadata.size
            };
        } catch (error) {
            console.error('Error uploading update file:', error);
            return { success: false, error: error.message };
        }
    }

    async createUpdateRecord(updateData) {
        try {
            const db = firebaseAdminService.db;
            const docRef = await db.collection('app_updates').add({
                ...updateData,
                createdAt: new Date().toISOString(),
                createdBy: 'system'
            });

            return { success: true, id: docRef.id };
        } catch (error) {
            console.error('Error creating update record:', error);
            return { success: false, error: error.message };
        }
    }
}
```

## Workflow Update dengan Firebase

### 1. Publishing Update

```bash
# 1. Build aplikasi
npm run build

# 2. Upload ke Firebase Storage (opsional)
node scripts/upload-update.js

# 3. Create update record di Firestore
node scripts/create-update-record.js

# 4. Publish ke GitHub (fallback)
npm run publish
```

### 2. Client Update Process

```
1. App starts → Check Firebase for updates
2. If update available → Check rollout eligibility
3. Download from Firebase Storage or GitHub
4. Verify checksum
5. Install and restart
6. Log update completion
```

### 3. Admin Dashboard Features

```javascript
// Fitur yang bisa ditambahkan di admin dashboard

// 1. Update Management
- Create new update releases
- Set rollout percentages
- Monitor update adoption
- Rollback problematic updates

// 2. Analytics
- Update success rates
- Download speeds by region
- Platform distribution
- Error tracking

// 3. User Management
- Force updates for specific users
- Beta testing groups
- Update notifications
```

## Keuntungan Integrasi Firebase

### 1. **Kontrol Penuh**
- Gradual rollout (bertahap)
- Emergency rollback
- User-specific updates
- A/B testing capabilities

### 2. **Analytics & Monitoring**
- Real-time update metrics
- Error tracking dan debugging
- User adoption rates
- Performance monitoring

### 3. **Fleksibilitas**
- Multiple update channels (stable, beta, alpha)
- Platform-specific updates
- Conditional updates berdasarkan user role
- Custom update logic

### 4. **Reliability**
- Fallback ke GitHub releases
- Checksum verification
- Retry mechanisms
- Offline update caching

## Implementation Steps

### Phase 1: Basic Firebase Integration
1. ✅ Firebase sudah terintegrasi untuk user management
2. Extend Firebase service untuk update management
3. Create Firestore collections untuk updates
4. Implement basic update checking dari Firebase

### Phase 2: Enhanced Features
1. Firebase Storage integration untuk file hosting
2. Gradual rollout system
3. Update analytics dan logging
4. Admin dashboard untuk update management

### Phase 3: Advanced Features
1. Delta updates (incremental)
2. Background updates
3. Update scheduling
4. Multi-tenant support

## Security Considerations

1. **File Integrity**: Checksum verification wajib
2. **Access Control**: Role-based update permissions
3. **Encryption**: Update files di-encrypt saat transit
4. **Audit Trail**: Semua update activity di-log
5. **Rollback**: Emergency rollback mechanism

## Kesimpulan

Dengan Firebase yang sudah terintegrasi untuk user management, menambahkan update management ke Firebase adalah langkah yang logis dan memberikan kontrol penuh atas proses update aplikasi. Sistem ini memungkinkan:

- **Gradual rollout** untuk mengurangi risiko
- **Real-time monitoring** update adoption
- **Flexible update policies** berdasarkan user role
- **Comprehensive analytics** untuk decision making
- **Emergency controls** untuk situasi kritis

Sistem update hybrid (Firebase + GitHub) memberikan reliability terbaik dengan fallback mechanism yang robust.