const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const AppConfig = require('./modules/shared/app-config');
const UpdateManager = require('./updater/auto-updater');

const loggerInstance = require('./modules/shared/logger');
loggerInstance.setLevel('debug');
loggerInstance.setLogToConsole(true);
global.Logger = loggerInstance; // Make the logger globally accessible


// Global error handling for uncaught exceptions and unhandled promise rejections
process.on('uncaughtException', (error) => {
  Logger.error('Uncaught Exception:', error);
  // Optionally, perform graceful shutdown or restart
});

process.on('unhandledRejection', (reason, promise) => {
  Logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
  // Optionally, perform graceful shutdown or restart
});

let Store;

try {
  Store = require('electron-store');
} catch (error) {
  Logger.warn('electron-store not available:', error.message);
  Store = null;
}
const firebaseAdminService = require('./firebase-admin-service');

// Disable hot reload to prevent uncomfortable refresh/blinking
// Enable hot reload for development (DISABLED to prevent flicker)
// if (AppConfig.isDevMode()) {
//   try {
//     const electronReload = require('electron-reload');
//     electronReload(__dirname, {
//       electron: path.join(__dirname, 'node_modules', '.bin', 'electron.cmd'),
//       hardResetMethod: 'exit',
//       // Add a listener for errors during reload
//       chokidar: {
//         ignored: /node_modules/,
//       },
//     });
//     Logger.info('Electron reload enabled for development');
//   } catch (error) {
//     Logger.error('Failed to enable electron-reload:', error.message);
//     // Consider notifying the user or logging to a persistent file
//   }
// }
Logger.info('Hot reload disabled to prevent application flicker');

// Import integrated modules
const {
  moduleManager,
  CloudUploaderModule,
  KaDeDeReWriterModule,
  initialize,

  getModule,
  getAllModules,
  handleAction,
  getModuleUI,
  getSystemHealth,
} = require('./modules');

// Global variables for integrated modules
let moduleInstances = {};

// Application now runs in integrated mode by default

// Initialize Firebase Admin Service
let initResult;
try {
  initResult = firebaseAdminService.initialize();
  if (initResult.success) {
    Logger.info('Firebase Admin SDK initialized successfully');
    // Test Firebase connection
    firebaseAdminService
      .testConnection()
      .then((result) => {
        if (result.available) {
          Logger.info('Firebase is ready for use!');
        } else {
          Logger.warn(
            'Firebase connection test indicated not available:',
            result.error || 'Unknown error',
          );
        }
      })
      .catch((err) => {
        Logger.error('Firebase connection test failed unexpectedly:', err);
      });
  } else {
    Logger.error('Firebase Admin SDK initialization failed:', initResult.error);
    // Attempt to test connection even if initialization failed to get more details
    firebaseAdminService.testConnection().catch((err) => {
      Logger.error('Firebase connection test failed after initialization error:', err);
    });
  }
} catch (error) {
  Logger.error('Critical error during Firebase Admin SDK initialization:', error);
  // Potentially disable Firebase-dependent features or exit gracefully
}

// Note: Application tracking is now handled by integrated modules

// Initialize electron store for user data
let store;
if (Store) {
  try {
    store = new Store();
    Logger.info('electron-store initialized successfully.');
  } catch (error) {
    Logger.error('Failed to initialize electron-store:', error.message);
    // Provide a fallback store that logs operations but doesn't persist
    store = {
      get: (key) => {
        Logger.warn(`Attempted to get key '${key}' from a failed store.`);
        return undefined;
      },
      set: (key, value) => {
        Logger.warn(`Attempted to set key '${key}' with value '${value}' to a failed store.`);
      },
      delete: (key) => {
        Logger.warn(`Attempted to delete key '${key}' from a failed store.`);
      },
      clear: () => {
        Logger.warn('Attempted to clear a failed store.');
      },
      has: (key) => {
        Logger.warn(`Attempted to check for key '${key}' in a failed store.`);
        return false;
      },
    };
  }
} else {
  Logger.warn('Running without persistent storage (electron-store not available).');
  // Create a mock store object that logs operations
  store = {
    get: (key) => {
      Logger.warn(`Attempted to get key '${key}' from a mock store.`);
      return undefined;
    },
    set: (key, value) => {
      Logger.warn(`Attempted to set key '${key}' with value '${value}' to a mock store.`);
    },
    delete: (key) => {
      Logger.warn(`Attempted to delete key '${key}' from a mock store.`);
    },
    clear: () => {
      Logger.warn('Attempted to clear a mock store.');
    },
    has: (key) => {
      Logger.warn(`Attempted to check for key '${key}' in a mock store.`);
      return false;
    },
  };
}

// Firebase service is already initialized above with connection test

// Initialize update manager
const updateManager = new UpdateManager();

// Initialize integrated modules
const initializeIntegratedModules = async () => {
  try {
    Logger.info('KaDeDe Toolkit starting up');

    // Initialize all modules using module manager
    const initResult = await initialize();

    if (!initResult.success) {
      Logger.error(
        'Failed to initialize all integrated modules:',
        initResult.message,
        initResult.error,
      );
      if (initResult.failedModules && initResult.failedModules.length > 0) {
        initResult.failedModules.forEach((failed) => {
          Logger.error(`Module ${failed.name} failed with error:`, failed.error);
        });
      }
      // Even if some modules fail, we might still want to proceed with available ones
      // Or, decide to exit/show a critical error message to the user
      return false; // Indicate partial or full failure
    }

    // Setup event listeners for the Video Editor module
    const videoModule = getModule('video-editor');
    if (videoModule) {
      videoModule.on('ffmpeg-start', (data) => {
        if (mainWindow) {
          mainWindow.webContents.send('module-event', {
            module: 'video-editor',
            event: 'ffmpeg-start',
            data: data,
          });
        }
      });
      videoModule.on('ffmpeg-progress', (progress) => {
        if (mainWindow) {
          mainWindow.webContents.send('module-event', {
            module: 'video-editor',
            event: 'ffmpeg-progress',
            data: progress,
          });
        }
      });
      videoModule.on('ffmpeg-complete', (result) => {
        if (mainWindow) {
          mainWindow.webContents.send('module-event', {
            module: 'video-editor',
            event: 'ffmpeg-complete',
            data: result,
          });
        }
      });
      videoModule.on('ffmpeg-error', (error) => {
        if (mainWindow) {
          mainWindow.webContents.send('module-event', {
            module: 'video-editor',
            event: 'ffmpeg-error',
            data: error,
          });
        }
      });
    } else {
      Logger.warn('Video Editor module not found or not initialized.');
    }

    // Setup event listeners for the Instagram Downloader module
    const instagramModule = getModule('instagram-downloader');
    if (instagramModule) {
      instagramModule.on('download-progress', (progress) => {
        Logger.info('[MAIN PROCESS] 📊 Instagram download-progress event received:', progress);
        if (mainWindow) {
          Logger.info('[MAIN PROCESS] 📤 Sending ig-download-progress to renderer process');
          mainWindow.webContents.send('ig-download-progress', progress);
        } else {
          Logger.warn('[MAIN PROCESS] ⚠️ mainWindow not available for ig-download-progress');
        }
      });
      instagramModule.on('download-complete', (result) => {
        Logger.info('[MAIN PROCESS] ✅ Instagram download-complete event received:', result);
        if (mainWindow) {
          Logger.info('[MAIN PROCESS] 📤 Sending ig-download-complete to renderer process');
          mainWindow.webContents.send('ig-download-complete', result);
        } else {
          Logger.warn('[MAIN PROCESS] ⚠️ mainWindow not available for ig-download-complete');
        }
      });
      instagramModule.on('download-error', (error) => {
        Logger.info('[MAIN PROCESS] ❌ Instagram download-error event received:', error);
        if (mainWindow) {
          Logger.info('[MAIN PROCESS] 📤 Sending ig-download-error to renderer process');
          mainWindow.webContents.send('ig-download-error', error);
        } else {
          Logger.warn('[MAIN PROCESS] ⚠️ mainWindow not available for ig-download-error');
        }
      });
      instagramModule.on('download-item-complete', (itemData) => {
        Logger.info('[MAIN PROCESS] ✅ Instagram download-item-complete event received:', itemData);
        if (mainWindow) {
          Logger.info('[MAIN PROCESS] 📤 Sending ig-download-item-complete to renderer process');
          mainWindow.webContents.send('ig-download-item-complete', itemData);
        } else {
          Logger.warn('[MAIN PROCESS] ⚠️ mainWindow not available for ig-download-item-complete');
        }
      });
      instagramModule.on('download-item-error', (itemData) => {
        Logger.info('[MAIN PROCESS] ❌ Instagram download-item-error event received:', itemData);
        if (mainWindow) {
          Logger.info('[MAIN PROCESS] 📤 Sending ig-download-item-error to renderer process');
          mainWindow.webContents.send('ig-download-item-error', itemData);
        } else {
          Logger.warn('[MAIN PROCESS] ⚠️ mainWindow not available for ig-download-item-error');
        }
      });
      instagramModule.on('launch-app', (data) => {
        console.log(`[INFO ] 🚀 Received launch-app event from module: ${data.module}`);
        console.log(`[INFO ] 📤 Sending module-launch-app event to renderer with data:`, data);
        if (mainWindow) {
          mainWindow.webContents.send('module-launch-app', data);
        }
      });
      Logger.info('Instagram Downloader event listeners setup completed');
    } else {
      Logger.warn('Instagram Downloader module not found or not initialized.');
    }

    Logger.info('All integrated modules initialized successfully');
    return true;
  } catch (error) {
    Logger.error('Critical error during integrated module initialization:', error);
    // This catch block handles unexpected errors during the setup of modules
    // For example, if getModule or getModuleUI throws an error not caught internally
    return false;
  }
};

let mainWindow;

function createWindow() {
  const windowConfig = AppConfig.getWindowConfig();
  windowConfig.webPreferences.preload = path.join(__dirname, 'preload.js');
  windowConfig.icon = path.join(__dirname, 'assets', 'icon.svg');

  mainWindow = new BrowserWindow(windowConfig);
  
  // Make mainWindow globally accessible for modules
  global.mainWindow = mainWindow;

  // Load main HTML file
  try {
    mainWindow.loadFile('index.html');
  } catch (error) {
    Logger.error('Failed to load index.html:', error);
    // Optionally, show a critical error message to the user or exit
    mainWindow.destroy(); // Close the window if loading fails
    return;
  }

  // Set main window for update manager
  updateManager.setMainWindow(mainWindow);

  mainWindow.once('ready-to-show', () => {
    try {
      Logger.info('Window ready-to-show event triggered');
      mainWindow.show();
      Logger.info('Window show() called');
    } catch (error) {
      Logger.error('Error showing main window on ready-to-show:', error);
      // Handle cases where show() might fail (e.g., display issues)
      mainWindow.destroy();
    }
  });

  // Handle IPC for opening dev tools
  ipcMain.handle('open-dev-tools', () => {
    if (mainWindow) {
      mainWindow.webContents.openDevTools();
    }
  });

  // Handle IPC for saving to electron-store
  ipcMain.on('save-to-store', (event, data) => {
    try {
      if (store && data.key && data.value !== undefined) {
        store.set(data.key, data.value);
        Logger.info(`Saved to store: ${data.key} = ${data.value}`);
      }
    } catch (error) {
      Logger.error('Failed to save to store:', error);
    }
  });

  // Handle IPC for getting from electron-store
  ipcMain.handle('get-from-store', (event, key) => {
    try {
      if (store && key) {
        const value = store.get(key);
        Logger.info(`Retrieved from store: ${key} = ${value}`);
        return value;
      }
      return null;
    } catch (error) {
      Logger.error('Failed to get from store:', error);
      return null;
    }
  });

  // Conditional developer tools access based on environment
  mainWindow.webContents.on('before-input-event', (event, input) => {
    try {
      const isDevelopment = process.env.NODE_ENV === 'development' || process.argv.includes('--dev');
      
      if (isDevelopment) {
        // Allow F12 for developer tools in development
        if (input.key === 'F12') {
          mainWindow.webContents.openDevTools();
          return;
        }
        // Allow Ctrl+Shift+I for developer tools in development
        if (input.control && input.shift && input.key === 'I') {
          mainWindow.webContents.openDevTools();
          return;
        }
        // Allow Ctrl+Shift+J (Console) in development
        if (input.control && input.shift && input.key === 'J') {
          mainWindow.webContents.openDevTools();
          return;
        }
        // Allow Ctrl+Shift+C (Element Inspector) in development
        if (input.control && input.shift && input.key === 'C') {
          mainWindow.webContents.openDevTools();
          return;
        }
      } else {
        // Block developer tools shortcuts in production
        if (input.key === 'F12' || 
            (input.control && input.shift && input.key === 'I') ||
            (input.control && input.shift && input.key === 'J') ||
            (input.control && input.shift && input.key === 'C')) {
          event.preventDefault();
          return;
        }
      }
      
      // Always disable Ctrl+U (View Source) for security
      if (input.control && input.key === 'U') {
        event.preventDefault();
      }
    } catch (error) {
      Logger.error('Error handling before-input-event:', error);
    }
  });

  // Fallback to show window after a delay if ready-to-show doesn't trigger
  setTimeout(() => {
    if (mainWindow && !mainWindow.isVisible()) {
      Logger.warn('Fallback: Showing window after timeout');
      mainWindow.show();
    }
  }, 3000);

  mainWindow.on('close', async (event) => {
    event.preventDefault();

    let response;
    try {
      response = await dialog.showMessageBox(mainWindow, {
        type: 'warning',
        buttons: ['Ya, Tutup', 'Batal'],
        defaultId: 1,
        title: 'Konfirmasi Penutupan',
        message: 'Apakah Anda yakin ingin menutup aplikasi?',
        detail: 'Semua modul yang sedang berjalan akan dihentikan.',
      });
    } catch (error) {
      Logger.error('Error showing close confirmation dialog:', error);
      // If dialog fails, assume user wants to close to prevent app from hanging
      response = { response: 0 };
    }

    if (response.response === 0) {
      try {
        await moduleManager.cleanup();
        Logger.info('Modules cleaned up successfully');
        mainWindow.destroy();
      } catch (error) {
        Logger.error('Error during cleanup on close:', error);
        mainWindow.destroy();
      }
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    global.mainWindow = null;
  });
}

app
  .whenReady()
  .then(async () => {
    try {
      Logger.info('App ready, starting initialization...');
      
      // Initialize integrated modules
      const moduleInitResult = await initializeIntegratedModules();
      Logger.info('Module initialization result:', moduleInitResult);

      // Disable default menu in production
      if (!process.env.NODE_ENV || process.env.NODE_ENV === 'production') {
        Menu.setApplicationMenu(null);
      }

      createWindow();
    } catch (error) {
      Logger.error('Failed to initialize application:', error);
      app.quit();
    }
  })
  .catch((error) => {
    Logger.error('App initialization failed:', error);
    app.quit();
  });

// Disable right-click context menu
app.on('web-contents-created', (event, contents) => {
  contents.on('context-menu', (event, navigationParams) => {
    event.preventDefault();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// Window controls
ipcMain.handle('minimize-window', () => {
  try {
    mainWindow.minimize();
  } catch (error) {
    Logger.error('Failed to minimize window:', error.message);
  }
});

ipcMain.handle('maximize-window', () => {
  try {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  } catch (error) {
    Logger.error('Failed to maximize/unmaximize window:', error.message);
  }
});

ipcMain.handle('close-window', () => {
  try {
    mainWindow.close();
  } catch (error) {
    Logger.error('Failed to close window:', error.message);
  }
});

// Get running apps status
ipcMain.handle('get-running-apps', async () => {
  // In integrated mode, modules are not running as separate processes
  // so we always return false to avoid showing 'running' status
  return {
    cloudUploader: false,
    instagramDownloader: false,
    rewriter: false,
  };
});

// User management (Local storage - for backward compatibility)
ipcMain.handle('save-user-data', async (event, userData) => {
  try {
    store.set('currentUser', userData);
    return { success: true };
  } catch (error) {
    Logger.error('Failed to save user data:', error.message);
    return { success: false, error: error.message };
  }
});

// Handle request for home directory
ipcMain.handle('get-home-dir', async () => {
  try {
    return { success: true, path: os.homedir() };
  } catch (error) {
    Logger.error('Failed to get home directory:', error.message);
    return { success: false, error: error.message };
  }
});

// Removed duplicate path-join handler - using the async version below

ipcMain.handle('get-user-data', async () => {
  try {
    const userData = store.get('currentUser', null);
    return { success: true, data: userData };
  } catch (error) {
    Logger.error('Failed to get user data:', error.message);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('clear-user-data', async () => {
  try {
    store.delete('currentUser');
    return { success: true };
  } catch (error) {
    Logger.error('Failed to clear user data:', error.message);
    return { success: false, error: error.message };
  }
});

// Firebase User Management IPC Handlers
ipcMain.handle('firebase-add-user', async (event, userData) => {
  try {
    return await firebaseAdminService.addUser(userData);
  } catch (error) {
    Logger.error('Error adding user:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('firebase-get-all-users', async () => {
  try {
    return await firebaseAdminService.getAllUsers();
  } catch (error) {
    Logger.error('Error getting all users:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('firebase-get-user-by-id', async (event, userId) => {
  try {
    return await firebaseAdminService.getUser(userId);
  } catch (error) {
    Logger.error('Error getting user by ID:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('firebase-update-user', async (event, userId, userData) => {
  try {
    return await firebaseAdminService.updateUser(userId, userData);
  } catch (error) {
    Logger.error('Error updating user:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('firebase-delete-user', async (event, userId) => {
  try {
    return await firebaseAdminService.deleteUser(userId);
  } catch (error) {
    Logger.error('Error deleting user:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('firebase-get-user-by-email', async (event, email) => {
  try {
    return await firebaseAdminService.getUserByEmail(email);
  } catch (error) {
    Logger.error('Error getting user by email:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('firebase-get-users-by-role', async (event, role) => {
  try {
    return await firebaseAdminService.getUsersByRole(role);
  } catch (error) {
    Logger.error('Error getting users by role:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('firebase-get-users-by-status', async (event, status) => {
  try {
    return await firebaseAdminService.getUsersByStatus(status);
  } catch (error) {
    Logger.error('Error getting users by status:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('firebase-batch-import-users', async (event, usersArray) => {
  try {
    return await firebaseAdminService.batchImportUsers(usersArray);
  } catch (error) {
    Logger.error('Error batch importing users:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('firebase-check-availability', async () => {
  try {
    return await firebaseAdminService.checkAvailability();
  } catch (error) {
    Logger.error('Error checking Firebase availability:', error);
    return { available: false, error: error.message };
  }
});

// App mode IPC handlers
ipcMain.handle('get-app-mode', async () => {
  return { integrated: true };
});

// Authentication IPC handlers
ipcMain.handle('login', async (event, username, password) => {
  try {
    // Simple authentication logic - you can enhance this with Firebase Auth
    if (username && password) {
      // For now, accept any non-empty credentials
      // In production, implement proper authentication
      const userData = {
        username: username,
        loginTime: new Date().toISOString(),
        isAuthenticated: true,
        permissions: {
          canAccessCloudUploader: true,
          canAccessInstagramDownloader: true,
          canAccessRewriter: true,
          canAccessVideoEditor: true,
          canAccessUserManagement: true,
          canAccessSettings: true
        }
      };

      store.set('currentUser', userData);
      Logger.info(`User ${username} logged in successfully`);
      return { success: true, user: userData };
    } else {
      return { success: false, error: 'Username and password are required' };
    }
  } catch (error) {
    Logger.error('Login error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('logout', async () => {
  try {
    const currentUser = store.get('currentUser');
    if (currentUser) {
      Logger.info(`User ${currentUser.username} logged out`);
      
      // Update user status in Firebase if available
      if (currentUser.id) {
        try {
          await firebaseAdminService.updateUser(currentUser.id, {
            sessionId: null,
            status: 'inactive',
            lastLogout: new Date().toISOString(),
            lastActivity: new Date().toISOString()
          });
          Logger.info(`User ${currentUser.username} session cleared in Firebase`);
        } catch (firebaseError) {
          Logger.warn('Failed to update logout status in Firebase:', firebaseError.message);
        }
      }
    }
    
    // Clear local user data
    store.delete('currentUser');
    return { success: true };
  } catch (error) {
    Logger.error('Logout error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('update-settings', async (event, settings) => {
  try {
    // Simple settings update - enhance as needed
    const currentUser = store.get('currentUser');
    if (!currentUser) {
      return { success: false, error: 'User not logged in' };
    }

    // Update user settings
    const updatedUser = { ...currentUser, ...settings, lastUpdated: new Date().toISOString() };
    store.set('currentUser', updatedUser);

    Logger.info(`Settings updated for user ${currentUser.username}`);
    return { success: true, user: updatedUser };
  } catch (error) {
    Logger.error('Update settings error:', error);
    return { success: false, error: error.message };
  }
});

// Application Settings IPC Handlers
ipcMain.handle('get-app-settings', async () => {
  try {
    const settings = {
      autoLaunch: store.get('appSettings.autoLaunch', false),
      minimizeToTray: store.get('appSettings.minimizeToTray', false),
      theme: store.get('appSettings.theme', 'dark'),
    };
    return { success: true, settings };
  } catch (error) {
    Logger.error('Failed to get app settings:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('save-app-settings', async (event, settings) => {
  try {
    // Save auto-launch setting
    if (settings.autoLaunch !== undefined) {
      store.set('appSettings.autoLaunch', settings.autoLaunch);
      app.setLoginItemSettings({
        openAtLogin: settings.autoLaunch,
        path: process.execPath,
      });
      Logger.info(`Auto-launch ${settings.autoLaunch ? 'enabled' : 'disabled'}`);
    }

    // Save minimize to tray setting
    if (settings.minimizeToTray !== undefined) {
      store.set('appSettings.minimizeToTray', settings.minimizeToTray);
      Logger.info(`Minimize to tray ${settings.minimizeToTray ? 'enabled' : 'disabled'}`);
    }

    // Save theme setting
    if (settings.theme !== undefined) {
      store.set('appSettings.theme', settings.theme);
      Logger.info(`Theme changed to ${settings.theme}`);
    }

    return { success: true, message: 'Settings saved successfully' };
  } catch (error) {
    Logger.error('Failed to save app settings:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-user-preferences', async () => {
  try {
    const currentUser = store.get('currentUser');
    if (!currentUser) {
      return { success: false, error: 'User not logged in' };
    }

    const preferences = {
      username: currentUser.username || '',
      email: currentUser.email || '',
      notifications: store.get('userPreferences.notifications', true),
      language: store.get('userPreferences.language', 'en'),
    };

    return { success: true, preferences };
  } catch (error) {
    Logger.error('Failed to get user preferences:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('save-user-preferences', async (event, preferences) => {
  try {
    const currentUser = store.get('currentUser');
    if (!currentUser) {
      return { success: false, error: 'User not logged in' };
    }

    // Update user data
    if (preferences.username !== undefined) {
      currentUser.username = preferences.username;
    }
    if (preferences.email !== undefined) {
      currentUser.email = preferences.email;
    }

    // Save user preferences
    if (preferences.notifications !== undefined) {
      store.set('userPreferences.notifications', preferences.notifications);
    }
    if (preferences.language !== undefined) {
      store.set('userPreferences.language', preferences.language);
    }

    // Update current user
    currentUser.lastUpdated = new Date().toISOString();
    store.set('currentUser', currentUser);

    Logger.info(`User preferences updated for ${currentUser.username}`);
    return { success: true, message: 'Preferences saved successfully' };
  } catch (error) {
    Logger.error('Failed to save user preferences:', error);
    return { success: false, error: error.message };
  }
});

// File operations
ipcMain.handle('read-file', async (event, filePath) => {
  try {
    const fs = require('fs').promises;
    const path = require('path');

    let fullPath;
    
    // Check if filePath is already an absolute path
    if (path.isAbsolute(filePath)) {
      fullPath = filePath;
    } else {
      // Resolve path relative to app directory for relative paths
      fullPath = path.resolve(__dirname, filePath);
      
      // Security check - ensure relative file is within app directory
      if (!fullPath.startsWith(__dirname)) {
        throw new Error('Access denied: File outside application directory');
      }
    }

    const data = await fs.readFile(fullPath, 'utf8');
    Logger.debug(`File read successfully: ${filePath}`);
    return data;
  } catch (error) {
    Logger.error(`Failed to read file ${filePath}:`, error);
    throw error;
  }
});

ipcMain.handle('write-file', async (event, filePath, content) => {
  try {
    const fs = require('fs').promises;
    const path = require('path');

    Logger.info(`Writing file: ${filePath}`);

    // Ensure directory exists
    const dir = path.dirname(filePath);
    await fs.mkdir(dir, { recursive: true });

    // Write file
    await fs.writeFile(filePath, content, 'utf8');
    Logger.info(`File written successfully: ${filePath}`);
    return { success: true, filePath: filePath };
  } catch (error) {
    Logger.error(`Failed to write file ${filePath}:`, error);
    throw error;
  }
});

// Integrated module IPC handlers
ipcMain.handle('module-action', async (event, moduleName, action, data) => {
  try {
    const result = await handleAction(moduleName, action, data);
    return { success: true, data: result };
  } catch (error) {
    Logger.error(`Failed to handle action ${action} for module ${moduleName}:`, error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-all-modules', async (event) => {
  try {
    const modules = getAllModules();
    return { success: true, data: modules };
  } catch (error) {
    Logger.error('Failed to get all modules', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-system-health', async (event) => {
  try {
    const health = getSystemHealth();
    return { success: true, data: health };
  } catch (error) {
    Logger.error('Failed to get system health', error);
    return { success: false, error: error.message };
  }
});

// Launch modules
ipcMain.handle('launch-cloud-uploader', async () => {
  try {
    const result = await handleAction('cloud-uploader', 'launch', {});
    return { success: true, message: 'Cloud Uploader module launched successfully', data: result };
  } catch (error) {
    Logger.error('Failed to launch Cloud Uploader module:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('launch-instagram-downloader', async () => {
  try {
    const result = await handleAction('instagram-downloader', 'launch', {});
    return {
      success: true,
      message: 'Instagram Downloader module launched successfully',
      data: result,
    };
  } catch (error) {
    Logger.error('Failed to launch Instagram Downloader module:', error);
    return { success: false, error: error.message };
  }
});
ipcMain.handle('launch-rewriter', async () => {
  try {
    const result = await handleAction('kadede-rewriter', 'launch', {});
    return { success: true, message: 'KaDeDe ReWriter module launched successfully', data: result };
  } catch (error) {
    Logger.error('Failed to launch KaDeDe ReWriter module:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('launch-pinterest-downloader', async () => {
  try {
    const result = await handleAction('pinterest-downloader', 'launch', {});
    return { success: true, message: 'Pinterest Downloader module launched successfully', data: result };
  } catch (error) {
    Logger.error('Failed to launch Pinterest Downloader module:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('launch-facebook-downloader', async () => {
  try {
    const result = await handleAction('facebook-downloader', 'launch', {});
    return { success: true, message: 'Facebook Downloader module launched successfully', data: result };
  } catch (error) {
    Logger.error('Failed to launch Facebook Downloader module:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('launch-text-to-image-generator', async () => {
  try {
    const result = await handleAction('text-to-image-generator', 'launch', {});
    return { success: true, message: 'Text to Image Generator module launched successfully', data: result };
  } catch (error) {
    Logger.error('Failed to launch Text to Image Generator module:', error);
    return { success: false, error: error.message };
  }
});

// Facebook Downloader specific IPC handlers
ipcMain.handle('facebook-download-content', async (event, urls, options) => {
  try {
    Logger.info('Facebook download request received:', { urls, options });
    const result = await handleAction('facebook-downloader', 'downloadContent', { urls, options });
    return result;
  } catch (error) {
    Logger.error('Failed to download Facebook content:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('facebook-get-download-path', async () => {
  try {
    const result = await handleAction('facebook-downloader', 'getDownloadPath', {});
    return result;
  } catch (error) {
    Logger.error('Failed to get Facebook download path:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('facebook-set-download-path', async (event, downloadPath) => {
  try {
    const result = await handleAction('facebook-downloader', 'setDownloadPath', { downloadPath });
    return result;
  } catch (error) {
    Logger.error('Failed to set Facebook download path:', error);
    return { success: false, error: error.message };
  }
});
// Check if modules are available
ipcMain.handle('check-app-availability', async () => {
  try {
    // Check if module manager is initialized
    if (!moduleManager.isInitialized) {
      Logger.warn('Module manager not yet initialized, returning false for all modules');
      return {
        cloudUploader: false,
        instagramDownloader: false,
        rewriter: false,
        pinterestDownloader: false,
        facebookDownloader: false,
        textToImageGenerator: false,
      };
    }

    const modules = getAllModules();

    Logger.info('Checking module availability:');
    Logger.info('Available modules:', Object.keys(modules));

    const result = {
      cloudUploader: modules['cloud-uploader'] && modules['cloud-uploader'].isInitialized ? true : false,
      instagramDownloader: modules['instagram-downloader'] && modules['instagram-downloader'].isInitialized ? true : false,
      rewriter: modules['kadede-rewriter'] && modules['kadede-rewriter'].isInitialized ? true : false,
      pinterestDownloader: modules['pinterest-downloader'] && modules['pinterest-downloader'].isInitialized ? true : false,
      facebookDownloader: modules['facebook-downloader'] && modules['facebook-downloader'].isInitialized ? true : false,
      textToImageGenerator: modules['text-to-image-generator'] && modules['text-to-image-generator'].isInitialized ? true : false,
    };

    Logger.info('Module availability result:', result);
    return result;
  } catch (error) {
    Logger.error('Error checking module availability:', error);
    return {
      cloudUploader: false,
      instagramDownloader: false,
      rewriter: false,
      pinterestDownloader: false,
      facebookDownloader: false,
      textToImageGenerator: false,
    };
  }
});

// Get module UI
ipcMain.handle('get-module-ui', async (event, moduleName) => {
  try {
    const result = await getModuleUI(moduleName);
    return result;
  } catch (error) {
    Logger.error(`Failed to get UI for module ${moduleName}:`, error);
    return { success: false, error: error.message };
  }
});

// File dialog handlers for video editor
ipcMain.handle('browse-video-file', async () => {
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Video File',
      filters: [
        {
          name: 'Video Files',
          extensions: ['mp4', 'avi', 'mov', 'mkv', 'wmv', 'flv', 'webm', 'm4v'],
        },
        { name: 'All Files', extensions: ['*'] },
      ],
      properties: ['openFile'],
    });

    if (!result.canceled && result.filePaths.length > 0) {
      Logger.info('Video file selected:', result.filePaths[0]);
      return { success: true, filePath: result.filePaths[0] };
    }

    return { success: false, canceled: true };
  } catch (error) {
    Logger.error('Error browsing video file:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('browse-video-folder', async () => {
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Video Folder',
      properties: ['openDirectory'],
    });

    if (!result.canceled && result.filePaths.length > 0) {
      Logger.info('Video folder selected:', result.filePaths[0]);
      return { success: true, folderPath: result.filePaths[0] };
    }

    return { success: false, canceled: true };
  } catch (error) {
    Logger.error('Error browsing video folder:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('browse-output-folder', async () => {
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Output Folder',
      properties: ['openDirectory'],
    });

    if (!result.canceled && result.filePaths.length > 0) {
      Logger.info('Output folder selected:', result.filePaths[0]);
      return { success: true, folderPath: result.filePaths[0] };
    }

    return { success: false, canceled: true };
  } catch (error) {
    Logger.error('Error browsing output folder:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('browse-audio-file', async () => {
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Audio File',
      filters: [
        { name: 'Audio Files', extensions: ['mp3', 'wav', 'aac', 'flac', 'ogg', 'm4a', 'wma'] },
        { name: 'All Files', extensions: ['*'] },
      ],
      properties: ['openFile'],
    });

    if (!result.canceled && result.filePaths.length > 0) {
      Logger.info('Audio file selected:', result.filePaths[0]);
      return { success: true, filePath: result.filePaths[0] };
    }

    return { success: false, canceled: true };
  } catch (error) {
    Logger.error('Error browsing audio file:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('browse-audio-folder', async () => {
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Audio Folder',
      properties: ['openDirectory'],
    });

    if (!result.canceled && result.filePaths.length > 0) {
      Logger.info('Audio folder selected:', result.filePaths[0]);
      return { success: true, folderPath: result.filePaths[0] };
    }

    return { success: false, canceled: true };
  } catch (error) {
    Logger.error('Error browsing audio folder:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('browse-overlay-folder', async () => {
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Overlay Folder',
      properties: ['openDirectory'],
    });

    if (!result.canceled && result.filePaths.length > 0) {
      Logger.info('Overlay folder selected:', result.filePaths[0]);
      return { success: true, folderPath: result.filePaths[0] };
    }

    return { success: false, canceled: true };
  } catch (error) {
    Logger.error('Error browsing overlay folder:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('browse-image-file', async () => {
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Image File',
      filters: [
        {
          name: 'Image Files',
          extensions: ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'tiff', 'webp', 'svg'],
        },
        { name: 'All Files', extensions: ['*'] },
      ],
      properties: ['openFile'],
    });

    if (!result.canceled && result.filePaths.length > 0) {
      Logger.info('Image file selected:', result.filePaths[0]);
      return { success: true, filePath: result.filePaths[0] };
    }

    return { success: false, canceled: true };
  } catch (error) {
    Logger.error('Error browsing image file:', error);
    return { success: false, error: error.message };
  }
});

// General file dialog handler
ipcMain.handle('show-open-dialog', async (event, options) => {
  try {
    const result = await dialog.showOpenDialog(mainWindow, options);
    return {
      success: true,
      filePaths: result.filePaths,
      canceled: result.canceled,
    };
  } catch (error) {
    Logger.error('Error showing open dialog:', error);
    return { success: false, error: error.message };
  }
});

// Open path in file explorer
ipcMain.handle('open-path', async (event, path) => {
  try {
    const { shell } = require('electron');
    await shell.openPath(path);
    Logger.info('Opened path:', path);
    return { success: true };
  } catch (error) {
    Logger.error('Error opening path:', error);
    return { success: false, error: error.message };
  }
});

// Open file location in file explorer
ipcMain.handle('open-file-location', async (event, filePath) => {
  try {
    const { shell } = require('electron');
    const fs = require('fs');
    
    // Check if file exists
    if (fs.existsSync(filePath)) {
      // Show the file in its folder
      shell.showItemInFolder(filePath);
      Logger.info('Opened file location:', filePath);
      return { success: true };
    } else {
      Logger.warn('File does not exist:', filePath);
      return { success: false, error: 'File does not exist' };
    }
  } catch (error) {
    Logger.error('Error opening file location:', error);
    return { success: false, error: error.message };
  }
});

// Handle selecting save location for Instagram downloader
// Removed duplicate select-save-location handler - now handled through module-action pattern

// Path utilities for video editor sequential processing
ipcMain.handle('path-join', async (event, ...args) => {
  try {
    const path = require('path');
    const result = path.join(...args);
    return result;
  } catch (error) {
    Logger.error('Error joining paths:', error);
    throw error;
  }
});

ipcMain.handle('path-dirname', async (event, filePath) => {
  try {
    const path = require('path');
    const result = path.dirname(filePath);
    return result;
  } catch (error) {
    Logger.error('Error getting dirname:', error);
    throw error;
  }
});

ipcMain.handle('path-basename', async (event, filePath, ext) => {
  try {
    const path = require('path');
    const result = ext ? path.basename(filePath, ext) : path.basename(filePath);
    return result;
  } catch (error) {
    Logger.error('Error getting basename:', error);
    throw error;
  }
});

ipcMain.handle('ensure-directory', async (event, dirPath) => {
  try {
    const fs = require('fs').promises;
    await fs.mkdir(dirPath, { recursive: true });
    return { success: true };
  } catch (error) {
    Logger.error('Error creating directory:', error);
    throw error;
  }
});

ipcMain.handle('remove-directory', async (event, dirPath) => {
  try {
    const fs = require('fs').promises;
    await fs.rmdir(dirPath, { recursive: true });
    return { success: true };
  } catch (error) {
    Logger.warn('Warning: Could not remove directory:', error);
    throw error;
  }
});

// Close all running modules
ipcMain.handle('close-all-running-apps', async () => {
  Logger.info('Closing all running modules...');
  try {
    await moduleManager.cleanup();
    Logger.info('All integrated modules closed successfully');
    return { success: true, closedApps: ['all-modules'] };
  } catch (error) {
    Logger.error('Error closing modules:', error);
    return { success: false, error: error.message };
  }
});

// Note: cleanup function is imported from modules

// Update system IPC handlers
ipcMain.handle('check-for-updates', async () => {
  try {
    return await updateManager.checkForUpdates();
  } catch (error) {
    Logger.error('Error checking for updates:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('download-update', async () => {
  try {
    return await updateManager.downloadUpdate();
  } catch (error) {
    Logger.error('Error downloading update:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('install-update', async () => {
  try {
    return await updateManager.installUpdate();
  } catch (error) {
    Logger.error('Error installing update:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-update-status', async () => {
  try {
    return await updateManager.getUpdateStatus();
  } catch (error) {
    Logger.error('Error getting update status:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('cancel-update', async () => {
  try {
    return await updateManager.cancelUpdate();
  } catch (error) {
    Logger.error('Error canceling update:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-app-version', async () => {
  try {
    return { success: true, version: app.getVersion() };
  } catch (error) {
    Logger.error('Error getting app version:', error);
    return { success: false, error: error.message };
  }
});

// Handle logging from renderer process
ipcMain.handle('log-to-main', async (event, message) => {
  Logger.info(`[RENDERER LOG] ${message}`);
  return { success: true };
});

// Pinterest Downloader History IPC Handlers
ipcMain.handle('getPinterestHistory', async () => {
  try {
    const result = await handleAction('pinterest-downloader', 'get-download-history', {});
    if (result.success) {
      return result.data;
    } else {
      Logger.error('Failed to get Pinterest history:', result.error);
      return [];
    }
  } catch (error) {
    Logger.error('Error getting Pinterest history:', error);
    return [];
  }
});

ipcMain.handle('clearPinterestHistory', async () => {
  try {
    const result = await handleAction('pinterest-downloader', 'clear-history', {});
    return result;
  } catch (error) {
    Logger.error('Error clearing Pinterest history:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('deletePinterestHistoryItem', async (event, id) => {
  try {
    const result = await handleAction('pinterest-downloader', 'delete-history-item', { id });
    return result;
  } catch (error) {
    Logger.error('Error deleting Pinterest history item:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('exportPinterestHistory', async (event, format) => {
  try {
    const action = format === 'csv' ? 'export-csv-log' : 'export-excel-log';
    const result = await handleAction('pinterest-downloader', action, {});
    
    if (result.success && result.data && result.data.filePath) {
      // Read the file content and send it to frontend for download
      const fs = require('fs').promises;
      const fileContent = await fs.readFile(result.data.filePath, 'utf8');
      const fileName = path.basename(result.data.filePath);
      
      return {
        success: true,
        fileContent: fileContent,
        fileName: fileName,
        filePath: result.data.filePath,
        message: result.data.message
      };
    }
    
    return result;
  } catch (error) {
    Logger.error('Error exporting Pinterest history:', error);
    return { success: false, error: error.message };
  }
});

// Handle selecting files for Instagram downloader
ipcMain.handle('select-file', async (event, options = {}) => {
  try {
    Logger.debug('🔍 DEBUG: select-file handler called');
    const dialogOptions = {
      properties: ['openFile'],
      title: options.title || 'Select File',
      filters: options.filters || [{ name: 'All Files', extensions: ['*'] }]
    };
    
    Logger.debug('🔍 DEBUG: About to show dialog for select-file');
    const result = await dialog.showOpenDialog(mainWindow, dialogOptions);
    Logger.info('File selection result:', result);
    Logger.debug('🔍 DEBUG: select-file handler returning result');
    return result;
  } catch (error) {
    Logger.error('Error selecting file:', error);
    throw error;
  }
});

// Handle selecting save location for Instagram downloader
ipcMain.handle('select-save-location', async (event) => {
  try {
    Logger.debug('🔍 DEBUG: select-save-location handler called');
    Logger.debug('🔍 DEBUG: About to show dialog for select-save-location');
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory'],
      title: 'Select Save Location'
    });
    Logger.debug('🔍 DEBUG: selectSaveLocation called in backend');
    if (result.canceled) {
      Logger.debug('🔍 DEBUG: select-save-location returning canceled result');
      return { success: false, canceled: true };
    } else {
      Logger.info('Save location selected:', result.filePaths[0]);
      Logger.debug('🔍 DEBUG: select-save-location returning success result');
      return { success: true, path: result.filePaths[0] };
    }
  } catch (error) {
    Logger.error('Error selecting save location:', error);
    return { success: false, error: error.message };
  }
});

// Handle selecting directory for Pinterest downloader
ipcMain.handle('selectDirectory', async (event) => {
  try {
    Logger.debug('🔍 DEBUG: selectDirectory handler called');
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory'],
      title: 'Select Download Directory'
    });
    Logger.debug('🔍 DEBUG: selectDirectory dialog result:', result);
    if (result.canceled) {
      Logger.debug('🔍 DEBUG: selectDirectory returning canceled result');
      return { success: false, canceled: true };
    } else {
      Logger.info('Directory selected:', result.filePaths[0]);
      Logger.debug('🔍 DEBUG: selectDirectory returning success result');
      return { success: true, path: result.filePaths[0] };
    }
  } catch (error) {
    Logger.error('Error selecting directory:', error);
    return { success: false, error: error.message };
  }
});

// Graceful shutdown
process.on('SIGINT', async () => {
  Logger.info('Received SIGINT, shutting down gracefully...');

  // Cleanup integrated modules if needed
  try {
    await moduleManager.cleanup();
  } catch (error) {
    Logger.error('Error during shutdown cleanup:', error);
  }

  if (mainWindow) {
    mainWindow.close();
  }
  app.quit();
});
