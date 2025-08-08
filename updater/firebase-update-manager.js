const { autoUpdater } = require('electron-updater');
const firebaseAdminService = require('../firebase-admin-service');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

class FirebaseUpdateManager {
  constructor() {
    this.currentVersion = app.getVersion();
    this.deviceId = this.generateDeviceId();
    this.mainWindow = null;
    this.updateInfo = null;
    this.setupEventListeners();
  }

  setMainWindow(window) {
    this.mainWindow = window;
  }

  setupEventListeners() {
    // Setup electron-updater events sebagai fallback
    autoUpdater.on('checking-for-update', () => {
      this.sendToRenderer('update-checking');
    });

    autoUpdater.on('update-available', (info) => {
      this.updateInfo = info;
      this.sendToRenderer('update-available', info);
    });

    autoUpdater.on('update-not-available', (info) => {
      this.sendToRenderer('update-not-available', info);
    });

    autoUpdater.on('error', (err) => {
      this.sendToRenderer('update-error', err.message);
    });

    autoUpdater.on('download-progress', (progressObj) => {
      this.sendToRenderer('update-download-progress', progressObj);
    });

    autoUpdater.on('update-downloaded', (info) => {
      this.sendToRenderer('update-downloaded', info);
    });
  }

  /**
   * Check for updates dari Firebase terlebih dahulu, fallback ke GitHub
   */
  async checkForUpdates() {
    try {
      console.log('🔍 Checking for updates via Firebase...');
      this.sendToRenderer('update-checking');

      // Cek Firebase terlebih dahulu
      const firebaseUpdate = await this.getLatestUpdateFromFirebase();

      if (firebaseUpdate && this.isNewerVersion(firebaseUpdate.version)) {
        console.log('✅ Update found in Firebase:', firebaseUpdate.version);

        // Log update check activity
        await this.logUpdateActivity('checking', firebaseUpdate.version);

        // Check rollout eligibility
        if (this.isEligibleForUpdate(firebaseUpdate)) {
          console.log('✅ Device eligible for update');
          this.updateInfo = firebaseUpdate;
          this.sendToRenderer('update-available', firebaseUpdate);
          return firebaseUpdate;
        } else {
          console.log('⏳ Device not yet eligible for gradual rollout');
          this.sendToRenderer('update-not-available', { reason: 'rollout_pending' });
          return null;
        }
      }

      console.log('📦 No Firebase update found, checking GitHub...');
      // Fallback ke GitHub releases
      return await autoUpdater.checkForUpdates();
    } catch (error) {
      console.error('❌ Error checking Firebase updates:', error);
      console.log('📦 Falling back to GitHub releases...');

      // Fallback ke electron-updater default
      try {
        return await autoUpdater.checkForUpdates();
      } catch (fallbackError) {
        console.error('❌ GitHub update check also failed:', fallbackError);
        this.sendToRenderer('update-error', 'Unable to check for updates');
        throw fallbackError;
      }
    }
  }

  /**
   * Get latest update dari Firebase Firestore
   */
  async getLatestUpdateFromFirebase() {
    try {
      if (!firebaseAdminService.initialized) {
        console.log('⚠️ Firebase not initialized, skipping Firebase update check');
        return null;
      }

      const db = firebaseAdminService.db;
      const updatesRef = db.collection('app_updates');

      const snapshot = await updatesRef
        .where('isStable', '==', true)
        .where('targetPlatforms', 'array-contains', process.platform)
        .orderBy('releaseDate', 'desc')
        .limit(1)
        .get();

      if (!snapshot.empty) {
        const updateData = snapshot.docs[0].data();
        console.log('📋 Firebase update data:', {
          version: updateData.version,
          releaseDate: updateData.releaseDate,
          platform: process.platform,
        });
        return updateData;
      }

      console.log('📭 No updates found in Firebase');
      return null;
    } catch (error) {
      console.error('❌ Error fetching updates from Firebase:', error);
      return null;
    }
  }

  /**
   * Download update dengan progress tracking
   */
  async downloadUpdate() {
    try {
      if (!this.updateInfo) {
        throw new Error('No update available to download');
      }

      console.log('⬇️ Starting update download...');
      await this.logUpdateActivity('downloading', this.updateInfo.version);

      // Jika update dari Firebase dan ada custom download URL
      if (this.updateInfo.downloadUrl && this.updateInfo.checksum) {
        console.log('📦 Downloading from Firebase Storage...');
        return await this.downloadFromFirebase(this.updateInfo);
      } else {
        console.log('📦 Downloading from GitHub...');
        return await autoUpdater.downloadUpdate();
      }
    } catch (error) {
      console.error('❌ Download error:', error);
      await this.logUpdateActivity('failed', this.updateInfo?.version, error.message);
      this.sendToRenderer('update-error', error.message);
      throw error;
    }
  }

  /**
   * Download dari Firebase Storage dengan verification
   */
  async downloadFromFirebase(updateInfo) {
    // Untuk implementasi lengkap, ini memerlukan HTTP download dengan progress
    // Sementara ini, kita fallback ke electron-updater
    console.log('🔄 Firebase download not fully implemented, using electron-updater...');
    return await autoUpdater.downloadUpdate();
  }

  /**
   * Install update dan restart aplikasi
   */
  async installUpdate() {
    try {
      if (!this.updateInfo) {
        throw new Error('No update available to install');
      }

      console.log('🔧 Installing update...');
      await this.logUpdateActivity('installing', this.updateInfo.version);

      // Install menggunakan electron-updater
      autoUpdater.quitAndInstall();
    } catch (error) {
      console.error('❌ Installation error:', error);
      await this.logUpdateActivity('failed', this.updateInfo?.version, error.message);
      this.sendToRenderer('update-error', error.message);
      throw error;
    }
  }

  /**
   * Log update activity ke Firebase
   */
  async logUpdateActivity(status, version, errorMessage = null) {
    try {
      if (!firebaseAdminService.initialized) {
        console.log('⚠️ Firebase not available for logging');
        return;
      }

      const logData = {
        userId: this.getCurrentUserId(),
        deviceId: this.deviceId,
        fromVersion: this.currentVersion,
        toVersion: version,
        updateStatus: status,
        timestamp: new Date().toISOString(),
        errorMessage,
        platform: process.platform,
        appPath: process.execPath,
        downloadSpeed: null, // Bisa ditambahkan nanti
      };

      if (status === 'success') {
        logData.endTime = new Date().toISOString();
      }

      const db = firebaseAdminService.db;
      await db.collection('update_logs').add(logData);

      console.log('📝 Update activity logged:', status, version);
    } catch (error) {
      console.error('❌ Error logging update activity:', error);
      // Don't throw error, logging failure shouldn't break update process
    }
  }

  /**
   * Check apakah version baru lebih tinggi dari current
   */
  isNewerVersion(newVersion) {
    const current = this.parseVersion(this.currentVersion);
    const newer = this.parseVersion(newVersion);

    for (let i = 0; i < 3; i++) {
      if (newer[i] > current[i]) return true;
      if (newer[i] < current[i]) return false;
    }

    return false;
  }

  /**
   * Parse version string ke array numbers
   */
  parseVersion(version) {
    return version
      .replace(/[^0-9.]/g, '')
      .split('.')
      .map((num) => parseInt(num) || 0);
  }

  /**
   * Check apakah device eligible untuk gradual rollout
   */
  isEligibleForUpdate(updateInfo) {
    if (!updateInfo.rolloutPercentage) {
      return true; // Default 100% rollout
    }

    // Generate consistent hash berdasarkan device ID dan version
    const rolloutHash = this.generateRolloutHash(this.deviceId, updateInfo.version);
    const rolloutNumber = parseInt(rolloutHash.substring(0, 2), 16) % 100;

    return rolloutNumber < updateInfo.rolloutPercentage;
  }

  /**
   * Generate hash untuk rollout calculation
   */
  generateRolloutHash(deviceId, version) {
    return crypto
      .createHash('md5')
      .update(deviceId + version)
      .digest('hex');
  }

  /**
   * Generate unique device ID
   */
  generateDeviceId() {
    const os = require('os');
    const machineId = os.hostname() + os.platform() + os.arch();
    return crypto.createHash('sha256').update(machineId).digest('hex').substring(0, 16);
  }

  /**
   * Get current user ID dari session
   */
  getCurrentUserId() {
    // Implementasi tergantung bagaimana user session disimpan
    // Bisa dari localStorage, session storage, atau global variable
    try {
      // Contoh implementasi
      return global.currentUser?.id || 'anonymous';
    } catch (error) {
      return 'anonymous';
    }
  }

  /**
   * Send message ke renderer process
   */
  sendToRenderer(channel, data = null) {
    if (this.mainWindow && this.mainWindow.webContents) {
      this.mainWindow.webContents.send(channel, data);
    }
  }

  /**
   * Get update info
   */
  getUpdateInfo() {
    return {
      available: !!this.updateInfo,
      info: this.updateInfo,
      currentVersion: this.currentVersion,
      deviceId: this.deviceId,
    };
  }

  /**
   * Force check for updates (bypass cache)
   */
  async forceCheckForUpdates() {
    this.updateInfo = null;
    return await this.checkForUpdates();
  }

  /**
   * Get update statistics dari Firebase
   */
  async getUpdateStatistics() {
    try {
      if (!firebaseAdminService.initialized) {
        return null;
      }

      const db = firebaseAdminService.db;
      const logsRef = db.collection('update_logs');

      // Get recent update logs
      const snapshot = await logsRef
        .where('deviceId', '==', this.deviceId)
        .orderBy('timestamp', 'desc')
        .limit(10)
        .get();

      const logs = [];
      snapshot.forEach((doc) => {
        logs.push({ id: doc.id, ...doc.data() });
      });

      return {
        deviceId: this.deviceId,
        currentVersion: this.currentVersion,
        recentLogs: logs,
      };
    } catch (error) {
      console.error('❌ Error getting update statistics:', error);
      return null;
    }
  }
}

module.exports = FirebaseUpdateManager;
