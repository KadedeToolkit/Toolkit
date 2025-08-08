const { contextBridge, ipcRenderer } = require('electron');

// Create a proper UIComponents implementation for preload context
const ActualUIComponents = {
  showNotification: (message, type = 'info', duration = 5000) => {
    console.log(`[PRELOAD] Creating notification: [${type.toUpperCase()}] ${message}`);
    
    // This will be executed in the renderer process context
    // We need to defer the actual DOM manipulation to when the renderer is ready
    if (typeof document !== 'undefined') {
      // Remove existing notifications
      const existingNotifications = document.querySelectorAll('.notification');
      existingNotifications.forEach((notification) => notification.remove());

      const notification = document.createElement('div');
      notification.className = `notification ${type}`;
      
      const iconMap = {
        success: 'fas fa-check-circle',
        error: 'fas fa-exclamation-circle',
        warning: 'fas fa-exclamation-triangle',
        info: 'fas fa-info-circle',
      };

      notification.innerHTML = `
        <div class="notification-icon">
          <i class="${iconMap[type] || iconMap.info}"></i>
        </div>
        <div class="notification-content">
          <div class="notification-message">${message}</div>
        </div>
        <button class="notification-close" onclick="this.parentElement.remove()">
          <i class="fas fa-times"></i>
        </button>
      `;
      
      // Add bright styling for visibility
      notification.style.cssText = `
        position: fixed !important;
        top: 20px !important;
        right: 20px !important;
        z-index: 99999 !important;
        max-width: 400px !important;
        min-width: 300px !important;
        background: ${type === 'error' ? '#dc3545' : type === 'success' ? '#28a745' : type === 'warning' ? '#ffc107' : '#17a2b8'} !important;
        color: white !important;
        border-radius: 8px !important;
        box-shadow: 0 4px 20px rgba(0,0,0,0.3) !important;
        padding: 15px 20px !important;
        display: flex !important;
        align-items: center !important;
        gap: 12px !important;
        font-size: 14px !important;
        font-weight: 500 !important;
        opacity: 1 !important;
        transform: translateX(0) !important;
        transition: all 0.3s ease !important;
      `;
      
      document.body.appendChild(notification);
      
      // Auto remove after duration
      if (duration > 0) {
        setTimeout(() => {
          if (notification.parentNode) {
            notification.style.opacity = '0';
            notification.style.transform = 'translateX(100%)';
            setTimeout(() => {
              if (notification.parentNode) {
                notification.remove();
              }
            }, 300);
          }
        }, duration);
      }
      
      return notification;
    } else {
      console.log('[PRELOAD] Document not available, notification will be shown when renderer is ready');
    }
  },
  createProgressBar: () => console.log('[PRELOAD] createProgressBar called'),
  createModal: () => console.log('[PRELOAD] createModal called'),
  createDropZone: () => console.log('[PRELOAD] createDropZone called'),
  createLoadingSpinner: () => console.log('[PRELOAD] createLoadingSpinner called'),
  createDataTable: () => console.log('[PRELOAD] createDataTable called')
};

// UIComponents with proper implementation
const UIComponents = {
  showNotification: (message, type = 'info', duration = 5000) => {
    // This will be called from renderer process, so we need to defer to the actual implementation
    // The actual implementation will be loaded in the renderer process
    console.log(`[PRELOAD] UIComponents.showNotification called: [${type.toUpperCase()}] ${message}`);
    return ActualUIComponents.showNotification(message, type, duration);
  },
  createProgressBar: (containerId, options = {}) => ActualUIComponents.createProgressBar(containerId, options),
  createModal: (id, title, content, options = {}) => ActualUIComponents.createModal(id, title, content, options),
  createDropZone: (containerId, options = {}) => ActualUIComponents.createDropZone(containerId, options),
  createLoadingSpinner: (containerId, message = 'Loading...') => ActualUIComponents.createLoadingSpinner(containerId, message),
  createDataTable: (containerId, options = {}) => ActualUIComponents.createDataTable(containerId, options),
};

const AppConfig = {
  getSessionTimeoutDuration: () => 30 * 60 * 1000, // 30 minutes
  getActivityCheckInterval: () => 60 * 1000, // 1 minute
  isDevMode: () => {
    // Check if we're in development mode based on environment or command line args
    return process.env.NODE_ENV === 'development' || 
           process.argv.includes('--dev') ||
           process.argv.includes('npm') ||
           process.argv.includes('start');
  },
};

contextBridge.exposeInMainWorld('electronAPI', {
  // Window controls
  minimizeWindow: () => ipcRenderer.invoke('minimize-window'),
  maximizeWindow: () => ipcRenderer.invoke('maximize-window'),
  closeWindow: () => ipcRenderer.invoke('close-window'),

  // User data (local storage)
  saveUserData: (data) => ipcRenderer.invoke('save-user-data', data),
  getUserData: () => ipcRenderer.invoke('get-user-data'),
  clearUserData: () => ipcRenderer.invoke('clear-user-data'),

  // Application launchers
  checkAppAvailability: () => ipcRenderer.invoke('check-app-availability'),
  launchCloudUploader: () => ipcRenderer.invoke('launch-cloud-uploader'),
  launchRewriter: () => ipcRenderer.invoke('launch-rewriter'),
  getRunningApps: () => ipcRenderer.invoke('get-running-apps'),
  closeAllRunningApps: () => ipcRenderer.invoke('close-all-running-apps'),
  onAppClosed: (callback) => ipcRenderer.on('app-closed', callback),

  // Firebase user management
  checkFirebaseAvailability: () => ipcRenderer.invoke('firebase-check-availability'),
  addUser: (userData) => ipcRenderer.invoke('firebase-add-user', userData),
  getAllUsers: () => ipcRenderer.invoke('firebase-get-all-users'),
  getUserById: (userId) => ipcRenderer.invoke('firebase-get-user-by-id', userId),
  getUserByEmail: (email) => ipcRenderer.invoke('firebase-get-user-by-email', email),
  getUsersByRole: (role) => ipcRenderer.invoke('firebase-get-users-by-role', role),
  getUsersByStatus: (status) => ipcRenderer.invoke('firebase-get-users-by-status', status),
  updateUser: (userId, userData) => ipcRenderer.invoke('firebase-update-user', userId, userData),
  deleteUser: (userId) => ipcRenderer.invoke('firebase-delete-user', userId),
  batchImportUsers: (usersArray) => ipcRenderer.invoke('firebase-batch-import-users', usersArray),

  // App mode management
  getAppMode: () => ipcRenderer.invoke('get-app-mode'),

  // Authentication
  login: (username, password) => ipcRenderer.invoke('login', username, password),
  logout: () => ipcRenderer.invoke('logout'),
  updateSettings: (settings) => ipcRenderer.invoke('update-settings', settings),

  // Application Settings
  getAppSettings: () => ipcRenderer.invoke('get-app-settings'),
  saveAppSettings: (settings) => ipcRenderer.invoke('save-app-settings', settings),

  // User Preferences API
  getUserPreferences: () => ipcRenderer.invoke('get-user-preferences'),
  saveUserPreferences: (preferences) => ipcRenderer.invoke('save-user-preferences', preferences),

  // Update System API
  checkForUpdates: () => ipcRenderer.invoke('check-for-updates'),
  downloadUpdate: () => ipcRenderer.invoke('download-update'),
  installUpdate: () => ipcRenderer.invoke('install-update'),
  getUpdateStatus: () => ipcRenderer.invoke('get-update-status'),
  cancelUpdate: () => ipcRenderer.invoke('cancel-update'),
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),

  // Update event listeners
  onUpdateChecking: (callback) => ipcRenderer.on('update-checking', callback),
  onUpdateAvailable: (callback) => ipcRenderer.on('update-available', callback),
  onUpdateNotAvailable: (callback) => ipcRenderer.on('update-not-available', callback),
  onUpdateError: (callback) => ipcRenderer.on('update-error', callback),
  onUpdateDownloadProgress: (callback) => ipcRenderer.on('update-download-progress', callback),
  onUpdateDownloaded: (callback) => ipcRenderer.on('update-downloaded', callback),
  removeUpdateListeners: () => {
    ipcRenderer.removeAllListeners('update-checking');
    ipcRenderer.removeAllListeners('update-available');
    ipcRenderer.removeAllListeners('update-not-available');
    ipcRenderer.removeAllListeners('update-error');
    ipcRenderer.removeAllListeners('update-download-progress');
    ipcRenderer.removeAllListeners('update-downloaded');
  },

  // Module management
  moduleAction: (moduleName, action, data) => ipcRenderer.invoke('module-action', moduleName, action, data),
  getModuleUI: (moduleName) => ipcRenderer.invoke('get-module-ui', moduleName),
  getAllModules: () => ipcRenderer.invoke('get-all-modules'),
  getSystemHealth: () => ipcRenderer.invoke('get-system-health'),
  showOpenDialog: (options) => ipcRenderer.invoke('show-open-dialog', options),
  openPath: (path) => ipcRenderer.invoke('open-path', path),

  // Module event handling
  onModuleEvent: (callback) => {
    ipcRenderer.on('module-event', (event, eventData) => callback(eventData));
  },
  removeModuleEventListener: (callback) => {
    ipcRenderer.removeListener('module-event', callback);
  },

  // File operations
  selectFile: (options) => ipcRenderer.invoke('select-file', options),
  selectDirectory: () => ipcRenderer.invoke('selectDirectory'),
  readFile: (filePath) => ipcRenderer.invoke('read-file', filePath),
  writeFile: (filePath, content) => ipcRenderer.invoke('write-file', filePath, content),
  getHomeDir: () => ipcRenderer.invoke('get-home-dir'),
  pathJoin: (...args) => ipcRenderer.invoke('path-join', ...args),
  openFileLocation: (filePath) => ipcRenderer.invoke('open-file-location', filePath),

  // Electron store operations
  getFromStore: (key) => ipcRenderer.invoke('get-from-store', key),

  // File dialog operations for video editor
  browseVideoFile: () => ipcRenderer.invoke('browse-video-file'),
  browseVideoFolder: () => ipcRenderer.invoke('browse-video-folder'),
  browseOutputFolder: () => ipcRenderer.invoke('browse-output-folder'),
  browseAudioFile: () => ipcRenderer.invoke('browse-audio-file'),
  browseAudioFolder: () => ipcRenderer.invoke('browse-audio-folder'),
  browseOverlayFolder: () => ipcRenderer.invoke('browse-overlay-folder'),
  browseImageFile: () => ipcRenderer.invoke('browse-image-file'),

  // General file dialog operations (duplicate removed)

  // Instagram Downloader
  launchInstagramDownloader: () => ipcRenderer.invoke('launch-instagram-downloader'),

  // Facebook Downloader
  launchFacebookDownloader: () => ipcRenderer.invoke('launch-facebook-downloader'),
  facebookDownloadContent: (urls, options) => ipcRenderer.invoke('facebook-download-content', urls, options),
  facebookGetDownloadPath: () => ipcRenderer.invoke('facebook-get-download-path'),
  facebookSetDownloadPath: (downloadPath) => ipcRenderer.invoke('facebook-set-download-path', downloadPath),

  // Instagram Downloader specific APIs
  selectSaveLocation: () => ipcRenderer.invoke('select-save-location'),
  analyzeInstagramUrl: (url) => ipcRenderer.invoke('analyze-instagram-url', url),
  downloadInstagramContent: (urls, options) =>
    ipcRenderer.invoke('download-instagram-content', urls, options),

  // Instagram Downloader Listeners
  onIGDownloadProgress: (callback) =>
    ipcRenderer.on('ig-download-progress', (event, progressData) => {
      console.log('[PRELOAD] 📊 Received ig-download-progress event:', progressData);
      ipcRenderer.invoke('log-to-main', '[PRELOAD] 📊 Received ig-download-progress event');
      if (event && progressData) {
        callback(event, progressData);
      }
    }),
  onIGDownloadComplete: (callback) =>
    ipcRenderer.on('ig-download-complete', (event, completionData) => {
      console.log('[PRELOAD] ✅ Received ig-download-complete event:', completionData);
      ipcRenderer.invoke('log-to-main', '[PRELOAD] ✅ Received ig-download-complete event: ' + JSON.stringify(completionData));
      if (event && completionData) {
        callback(event, completionData);
      }
    }),
  onIGDownloadError: (callback) =>
    ipcRenderer.on('ig-download-error', (event, errorData) => {
      console.log('[PRELOAD] ❌ Received ig-download-error event:', errorData);
      ipcRenderer.invoke('log-to-main', '[PRELOAD] ❌ Received ig-download-error event: ' + JSON.stringify(errorData));
      if (event && errorData) {
        callback(event, errorData);
      }
    }),
  onIGDownloadItemComplete: (callback) =>
    ipcRenderer.on('ig-download-item-complete', (event, itemData) => {
      console.log('[PRELOAD] ✅ Received ig-download-item-complete event:', itemData);
      ipcRenderer.invoke('log-to-main', '[PRELOAD] ✅ Received ig-download-item-complete event: ' + JSON.stringify(itemData));
      if (event && itemData) {
        callback(event, itemData);
      }
    }),
  onIGDownloadItemError: (callback) =>
    ipcRenderer.on('ig-download-item-error', (event, itemData) => {
      console.log('[PRELOAD] ❌ Received ig-download-item-error event:', itemData);
      ipcRenderer.invoke('log-to-main', '[PRELOAD] ❌ Received ig-download-item-error event: ' + JSON.stringify(itemData));
      if (event && itemData) {
        callback(event, itemData);
      }
    }),

  // Pinterest Downloader Listeners
  onPinterestDownloadProgress: (callback) =>
    ipcRenderer.on('pinterest-download-progress', (event, progressData) => {
      console.log('[PRELOAD] 📊 Received pinterest-download-progress event:', progressData);
      ipcRenderer.invoke('log-to-main', '[PRELOAD] 📊 Received pinterest-download-progress event');
      if (event && progressData) {
        callback(event, progressData);
      }
    }),
  onPinterestDownloadComplete: (callback) =>
    ipcRenderer.on('pinterest-download-complete', (event, completionData) => {
      console.log('[PRELOAD] ✅ Received pinterest-download-complete event:', completionData);
      ipcRenderer.invoke('log-to-main', '[PRELOAD] ✅ Received pinterest-download-complete event: ' + JSON.stringify(completionData));
      if (event && completionData) {
        callback(event, completionData);
      }
    }),
  onPinterestDownloadError: (callback) =>
    ipcRenderer.on('pinterest-download-error', (event, errorData) => {
      console.log('[PRELOAD] ❌ Received pinterest-download-error event:', errorData);
      ipcRenderer.invoke('log-to-main', '[PRELOAD] ❌ Received pinterest-download-error event: ' + JSON.stringify(errorData));
      if (event && errorData) {
        callback(event, errorData);
      }
    }),
  onPinterestDownloadItemComplete: (callback) =>
    ipcRenderer.on('pinterest-download-item-complete', (event, itemData) => {
      console.log('[PRELOAD] ✅ Received pinterest-download-item-complete event:', itemData);
      ipcRenderer.invoke('log-to-main', '[PRELOAD] ✅ Received pinterest-download-item-complete event: ' + JSON.stringify(itemData));
      if (event && itemData) {
        callback(event, itemData);
      }
    }),
  onPinterestDownloadItemError: (callback) =>
    ipcRenderer.on('pinterest-download-item-error', (event, itemData) => {
      console.log('[PRELOAD] ❌ Received pinterest-download-item-error event:', itemData);
      ipcRenderer.invoke('log-to-main', '[PRELOAD] ❌ Received pinterest-download-item-error event: ' + JSON.stringify(itemData));
      if (event && itemData) {
        callback(event, itemData);
      }
    }),

  // Pinterest Downloader History APIs
  getPinterestHistory: () => ipcRenderer.invoke('getPinterestHistory'),
  clearPinterestHistory: () => ipcRenderer.invoke('clearPinterestHistory'),
  deletePinterestHistoryItem: (id) => ipcRenderer.invoke('deletePinterestHistoryItem', id),
  exportPinterestHistory: (format) => ipcRenderer.invoke('exportPinterestHistory', format),
  onLoadModuleUI: (callback) =>
    ipcRenderer.on('load-module-ui', (event, ...args) => callback(...args)),
    
  onModuleLaunchApp: (callback) =>
    ipcRenderer.on('module-launch-app', (event, data) => {
      callback(data);
    }),
  openDevTools: () => ipcRenderer.invoke('open-dev-tools'),

  // Development mode check
  isDevMode: () => {
    // Check if we're in development mode based on environment or command line args
    return process.env.NODE_ENV === 'development' || 
           process.argv.includes('--dev') ||
           process.argv.includes('npm') ||
           process.argv.includes('start');
  },

  // Logging to main process
  logToMain: (message) => {
    console.log('[RENDERER]', message);
    ipcRenderer.send('log-to-main', message);
  },

  // IPC Renderer for direct communication
  ipcRenderer: {
    on: (channel, callback) => ipcRenderer.on(channel, callback),
    send: (channel, data) => ipcRenderer.send(channel, data),
    invoke: (channel, ...args) => ipcRenderer.invoke(channel, ...args),
  },
});

// Expose UIComponents and AppConfig to renderer
contextBridge.exposeInMainWorld('UIComponents', UIComponents);
contextBridge.exposeInMainWorld('AppConfig', AppConfig);
