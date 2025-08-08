# Firebase Update System Documentation

## Overview

Sistem update Firebase memungkinkan aplikasi untuk mengelola pembaruan melalui Firebase Firestore dan Firebase Storage, memberikan kontrol yang lebih fleksibel dibandingkan dengan sistem update GitHub tradisional.

## Arsitektur Sistem

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Electron App  │    │   Firebase      │    │   Admin Panel   │
│                 │    │   Firestore     │    │                 │
│ ┌─────────────┐ │    │                 │    │ ┌─────────────┐ │
│ │ Auto Updater│ │◄──►│ app_updates     │◄──►│ │Update Mgmt  │ │
│ └─────────────┘ │    │ update_logs     │    │ └─────────────┘ │
│                 │    │                 │    │                 │
│ ┌─────────────┐ │    │   Firebase      │    │ ┌─────────────┐ │
│ │File Manager │ │◄──►│   Storage       │◄──►│ │File Upload  │ │
│ └─────────────┘ │    │                 │    │ └─────────────┘ │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

## Struktur Data Firebase

### Collection: `app_updates`

```javascript
{
  "id": "auto-generated-id",
  "version": "1.2.3",
  "releaseDate": "2024-01-15T10:30:00Z",
  "downloadUrl": "https://firebasestorage.googleapis.com/...",
  "fileSize": 52428800,
  "checksum": "sha256:abc123...",
  "releaseNotes": "Bug fixes and improvements",
  "isStable": true,
  "channel": "latest", // latest, beta, alpha
  "targetPlatforms": ["win32", "darwin", "linux"],
  "minimumVersion": "1.2.0",
  "forceUpdate": false,
  "rolloutPercentage": 100,
  "metadata": {
    "buildNumber": 1705312200,
    "buildDate": "2024-01-15T10:30:00Z",
    "createdBy": "admin"
  },
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-15T10:30:00Z"
}
```

### Collection: `update_logs`

```javascript
{
  "id": "auto-generated-id",
  "deviceId": "unique-device-identifier",
  "fromVersion": "1.2.2",
  "toVersion": "1.2.3",
  "updateStatus": "success", // checking, downloading, installing, success, failed
  "platform": "win32",
  "downloadStartTime": "2024-01-15T11:00:00Z",
  "downloadEndTime": "2024-01-15T11:05:00Z",
  "installStartTime": "2024-01-15T11:05:00Z",
  "installEndTime": "2024-01-15T11:06:00Z",
  "errorMessage": null,
  "downloadSize": 52428800,
  "downloadSpeed": 10485760, // bytes per second
  "userAgent": "KaDeDe-Toolkit/1.2.2",
  "createdAt": "2024-01-15T11:00:00Z",
  "updatedAt": "2024-01-15T11:06:00Z"
}
```

## Implementasi

### 1. Firebase Update Manager

File: `firebase-update-manager.js`

**Fitur Utama:**
- ✅ Pengecekan update dari Firebase dengan fallback ke GitHub
- ✅ Download dan instalasi update
- ✅ Logging aktivitas update ke Firebase
- ✅ Gradual rollout berdasarkan device ID
- ✅ Support multiple channels (latest, beta, alpha)
- ✅ Validasi checksum file

### 2. Update Record Manager

File: `scripts/update-manager.js`

**Fitur CLI:**
```bash
# Membuat update record baru
node scripts/update-manager.js create 1.2.3 https://example.com/app.exe

# List semua update records
node scripts/update-manager.js list

# List berdasarkan channel
node scripts/update-manager.js list beta

# Update rollout percentage
node scripts/update-manager.js rollout <recordId> 50

# Disable update (emergency)
node scripts/update-manager.js disable <recordId>

# Lihat statistik update
node scripts/update-manager.js stats <recordId>
```

### 3. Integrasi dengan Auto Updater

Modifikasi `auto-updater.js` untuk menggunakan Firebase:

```javascript
const FirebaseUpdateManager = require('./firebase-update-manager');

class AutoUpdater {
    constructor() {
        this.firebaseUpdater = new FirebaseUpdateManager();
        // ... existing code
    }

    async checkForUpdates() {
        // Cek Firebase terlebih dahulu
        const firebaseUpdate = await this.firebaseUpdater.checkForUpdates();
        
        if (firebaseUpdate.available) {
            return firebaseUpdate;
        }
        
        // Fallback ke GitHub
        return this.checkGitHubUpdates();
    }
}
```

## Alur Kerja Update

### 1. Persiapan Release

```bash
# 1. Build aplikasi
npm run build

# 2. Upload file ke Firebase Storage (manual atau script)
# 3. Buat update record
node scripts/update-manager.js create 1.2.3 https://storage.url/app-1.2.3.exe

# 4. Mulai dengan rollout terbatas
node scripts/update-manager.js rollout <recordId> 10
```

### 2. Monitoring dan Rollout

```bash
# Monitor statistik
node scripts/update-manager.js stats <recordId>

# Tingkatkan rollout secara bertahap
node scripts/update-manager.js rollout <recordId> 25
node scripts/update-manager.js rollout <recordId> 50
node scripts/update-manager.js rollout <recordId> 100

# Emergency rollback jika ada masalah
node scripts/update-manager.js disable <recordId>
```

### 3. Client Update Process

1. **Check for Updates**: Aplikasi memeriksa Firebase untuk update baru
2. **Rollout Check**: Sistem memeriksa apakah device eligible untuk update
3. **Download**: File didownload dari Firebase Storage
4. **Verification**: Checksum diverifikasi
5. **Installation**: Update diinstal
6. **Logging**: Semua aktivitas dicatat ke Firebase

## Keuntungan Firebase Update System

### 1. **Kontrol Granular**
- Rollout bertahap berdasarkan persentase
- Channel-based releases (stable, beta, alpha)
- Platform-specific updates
- Force update untuk critical patches

### 2. **Monitoring Real-time**
- Live statistics update success/failure rates
- Error tracking dan analysis
- Platform-specific metrics
- Download speed monitoring

### 3. **Emergency Controls**
- Instant rollback capabilities
- Update disabling
- Rollout percentage adjustment

### 4. **Analytics**
- User adoption rates
- Update completion times
- Error patterns analysis
- Platform distribution

## Security Considerations

### 1. **File Integrity**
```javascript
// SHA256 checksum verification
const calculateChecksum = (filePath) => {
    const fileBuffer = fs.readFileSync(filePath);
    return 'sha256:' + crypto.createHash('sha256').update(fileBuffer).digest('hex');
};
```

### 2. **Access Control**
- Firebase Security Rules untuk membatasi akses
- Admin-only write permissions
- Read permissions untuk authenticated clients

### 3. **Download Security**
- HTTPS-only downloads
- Signed URLs dengan expiration
- Rate limiting

## Firebase Security Rules

```javascript
// Firestore Security Rules
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // App updates - read for all, write for admins only
    match /app_updates/{document} {
      allow read: if true;
      allow write: if request.auth != null && 
                      request.auth.token.admin == true;
    }
    
    // Update logs - write for authenticated users
    match /update_logs/{document} {
      allow read: if request.auth != null && 
                     request.auth.token.admin == true;
      allow create: if request.auth != null;
      allow update: if request.auth != null && 
                       resource.data.deviceId == request.auth.uid;
    }
  }
}
```

```javascript
// Storage Security Rules
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    // App updates - read for all, write for admins only
    match /app-updates/{allPaths=**} {
      allow read: if true;
      allow write: if request.auth != null && 
                      request.auth.token.admin == true;
    }
  }
}
```

## Admin Dashboard Features

### 1. **Update Management**
- Create new update records
- Upload files to Firebase Storage
- Manage rollout percentages
- Emergency rollback controls

### 2. **Analytics Dashboard**
- Real-time update statistics
- Success/failure rates by platform
- Download speed analytics
- Error tracking and alerts

### 3. **User Management**
- View active users
- Force updates for specific users
- Beta tester management

## Migration dari GitHub Updates

### 1. **Hybrid Approach**
```javascript
// Gunakan Firebase sebagai primary, GitHub sebagai fallback
const checkForUpdates = async () => {
    try {
        // Cek Firebase terlebih dahulu
        const firebaseUpdate = await firebaseUpdateManager.checkForUpdates();
        if (firebaseUpdate.available) {
            return firebaseUpdate;
        }
    } catch (error) {
        console.warn('Firebase update check failed, falling back to GitHub');
    }
    
    // Fallback ke GitHub
    return await githubUpdateManager.checkForUpdates();
};
```

### 2. **Gradual Migration**
1. **Phase 1**: Implement Firebase system alongside GitHub
2. **Phase 2**: Route beta users to Firebase
3. **Phase 3**: Gradually move stable users to Firebase
4. **Phase 4**: Deprecate GitHub updates

## Best Practices

### 1. **Release Management**
- Always start with low rollout percentage (5-10%)
- Monitor for 24-48 hours before increasing
- Have rollback plan ready
- Test on multiple platforms

### 2. **Error Handling**
- Implement retry mechanisms
- Graceful fallback to previous version
- Clear error messages for users
- Automatic error reporting

### 3. **Performance**
- Use CDN for file distribution
- Implement delta updates for large files
- Compress update packages
- Background downloads

### 4. **User Experience**
- Non-intrusive update notifications
- Progress indicators
- Option to postpone updates
- Clear release notes

## Troubleshooting

### Common Issues

1. **Firebase Connection Issues**
```javascript
// Check Firebase connectivity
const testFirebaseConnection = async () => {
    try {
        await db.collection('app_updates').limit(1).get();
        return true;
    } catch (error) {
        console.error('Firebase connection failed:', error);
        return false;
    }
};
```

2. **Checksum Mismatch**
```javascript
// Verify file integrity
const verifyFileIntegrity = (filePath, expectedChecksum) => {
    const actualChecksum = calculateChecksum(filePath);
    return actualChecksum === expectedChecksum;
};
```

3. **Rollout Issues**
```bash
# Check rollout status
node scripts/update-manager.js stats <recordId>

# Adjust rollout if needed
node scripts/update-manager.js rollout <recordId> 0  # Stop rollout
node scripts/update-manager.js rollout <recordId> 100 # Full rollout
```

## Monitoring dan Alerting

### 1. **Key Metrics**
- Update success rate (target: >95%)
- Average download time
- Error rate by platform
- Rollout completion time

### 2. **Alerts**
- Success rate drops below threshold
- High error rate for specific platform
- Download failures spike
- Rollout stalled

### 3. **Logging**
```javascript
// Structured logging for monitoring
const logUpdateEvent = (event, data) => {
    console.log(JSON.stringify({
        timestamp: new Date().toISOString(),
        event,
        ...data
    }));
};
```

## Kesimpulan

Sistem update Firebase memberikan kontrol yang lebih baik, monitoring real-time, dan fleksibilitas dalam mengelola pembaruan aplikasi. Dengan implementasi yang tepat, sistem ini dapat meningkatkan reliabilitas dan user experience dalam proses update aplikasi.

**Next Steps:**
1. Implement Firebase Update Manager
2. Create admin dashboard
3. Set up monitoring dan alerting
4. Test dengan beta users
5. Gradual migration dari GitHub updates