// modules/shared/app-config-renderer.js
// ES6 version for renderer process

export class AppConfig {
  static getSessionTimeoutDuration() {
    return 30 * 60 * 1000; // 30 minutes
  }

  static getActivityCheckInterval() {
    return 60 * 1000; // Check every minute
  }

  static isDevMode() {
    return typeof process !== 'undefined' && process.argv && process.argv.includes('--dev');
  }
}
