// modules/shared/app-config.js

const path = require('path');

class AppConfig {
  static getWindowConfig() {
    return {
      width: 1024,
      height: 700,
      minWidth: 800,
      minHeight: 450,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        enableRemoteModule: false,
        preload: path.join(__dirname, 'preload.js'),
        devTools: true, // Enable dev tools in dev mode
      },
      titleBarStyle: 'hidden',
      frame: false,
      show: false,
      icon: path.join(__dirname, 'assets', 'icon.svg'),
    };
  }

  static getSessionTimeoutDuration() {
    return 30 * 60 * 1000; // 30 minutes
  }

  static getActivityCheckInterval() {
    return 60 * 1000; // Check every minute
  }

  static isDevMode() {
    return process.argv.includes('--dev');
  }
}

module.exports = AppConfig;
