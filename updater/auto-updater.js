const { autoUpdater } = require('electron-updater');
const { dialog, BrowserWindow } = require('electron');
const log = require('electron-log');
const path = require('path');

// Configure logging
log.transports.file.level = 'info';
autoUpdater.logger = log;

class UpdateManager {
  constructor() {
    this.mainWindow = null;
    this.updateAvailable = false;
    this.updateInfo = null;
    this.setupAutoUpdater();
  }

  setMainWindow(window) {
    this.mainWindow = window;
  }

  setupAutoUpdater() {
    // Configure auto-updater
    autoUpdater.autoDownload = false; // Don't auto-download
    autoUpdater.autoInstallOnAppQuit = false; // Don't auto-install

    // Event listeners
    autoUpdater.on('checking-for-update', () => {
      log.info('Checking for update...');
      this.sendToRenderer('update-checking');
    });

    autoUpdater.on('update-available', (info) => {
      log.info('Update available:', info);
      this.updateAvailable = true;
      this.updateInfo = info;
      this.sendToRenderer('update-available', info);
    });

    autoUpdater.on('update-not-available', (info) => {
      log.info('Update not available:', info);
      this.updateAvailable = false;
      this.sendToRenderer('update-not-available', info);
    });

    autoUpdater.on('error', (err) => {
      log.error('Update error:', err);
      this.sendToRenderer('update-error', err.message);
    });

    autoUpdater.on('download-progress', (progressObj) => {
      log.info('Download progress:', progressObj);
      this.sendToRenderer('update-download-progress', progressObj);
    });

    autoUpdater.on('update-downloaded', (info) => {
      log.info('Update downloaded:', info);
      this.sendToRenderer('update-downloaded', info);
    });
  }

  // Manual check for updates
  async checkForUpdates() {
    try {
      log.info('Manual update check initiated');
      return await autoUpdater.checkForUpdates();
    } catch (error) {
      log.error('Error checking for updates:', error);
      throw error;
    }
  }

  // Download update
  async downloadUpdate() {
    try {
      if (!this.updateAvailable) {
        throw new Error('No update available to download');
      }
      log.info('Starting update download');
      return await autoUpdater.downloadUpdate();
    } catch (error) {
      log.error('Error downloading update:', error);
      throw error;
    }
  }

  // Install update and restart
  installAndRestart() {
    try {
      log.info('Installing update and restarting');
      autoUpdater.quitAndInstall();
    } catch (error) {
      log.error('Error installing update:', error);
      throw error;
    }
  }

  // Get current version
  getCurrentVersion() {
    const { app } = require('electron');
    return app.getVersion();
  }

  // Get update info
  getUpdateInfo() {
    return {
      available: this.updateAvailable,
      info: this.updateInfo,
      currentVersion: this.getCurrentVersion(),
    };
  }

  // Send message to renderer process
  sendToRenderer(channel, data = null) {
    if (this.mainWindow && this.mainWindow.webContents) {
      this.mainWindow.webContents.send(channel, data);
    }
  }

  // Show update dialog
  async showUpdateDialog(updateInfo) {
    const result = await dialog.showMessageBox(this.mainWindow, {
      type: 'info',
      title: 'Update Available',
      message: `A new version (${updateInfo.version}) is available!`,
      detail: `Current version: ${this.getCurrentVersion()}\nNew version: ${updateInfo.version}\n\nWould you like to download and install the update?`,
      buttons: ['Download Now', 'Later', 'View Release Notes'],
      defaultId: 0,
      cancelId: 1,
    });

    return result.response;
  }

  // Show download progress dialog
  showDownloadProgress() {
    // This could be implemented as a custom dialog or notification
    // For now, we'll use the renderer process to show progress
    this.sendToRenderer('show-download-progress');
  }
}

module.exports = UpdateManager;
