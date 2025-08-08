// modules/shared/config-manager.js

const path = require('path');
const fs = require('fs');
const { Logger } = require('./logger');

class ConfigManager {
  constructor() {
    this.config = {};
    this.configPath = path.join(__dirname, '../../config/app-config.json');
    this.defaultConfig = this.getDefaultConfig();
    this.loadConfig();
  }

  getDefaultConfig() {
    return {
      app: {
        name: 'KaDeDe Toolkit',
        version: '1.0.0',
        environment: process.env.NODE_ENV || 'development',
        logLevel: process.env.LOG_LEVEL || 'info',
        autoUpdate: true,
        crashReporting: true,
      },
      window: {
        width: 1200,
        height: 800,
        minWidth: 1000,
        minHeight: 500,
        resizable: true,
        maximizable: true,
        minimizable: true,
        alwaysOnTop: false,
        titleBarStyle: 'hidden',
        frame: false,
        show: false,
      },
      security: {
        nodeIntegration: false,
        contextIsolation: true,
        enableRemoteModule: false,
        allowRunningInsecureContent: false,
        experimentalFeatures: false,
      },
      session: {
        timeoutDuration: 30 * 60 * 1000, // 30 minutes
        activityCheckInterval: 60 * 1000, // 1 minute
        persistSession: true,
        maxSessions: 1,
      },
      modules: {
        autoLoad: true,
        loadTimeout: 30000, // 30 seconds
        retryAttempts: 3,
        retryDelay: 1000,
        enabledModules: ['cloud-uploader', 'instagram-downloader', 'kadede-rewriter'],
      },
      performance: {
        enableMetrics: true,
        memoryThreshold: 500 * 1024 * 1024, // 500MB
        cpuThreshold: 80, // 80%
        diskSpaceThreshold: 1024 * 1024 * 1024, // 1GB
        cleanupInterval: 5 * 60 * 1000, // 5 minutes
      },
      firebase: {
        enabled: true,
        connectionTimeout: 10000,
        retryAttempts: 3,
        retryDelay: 2000,
      },
      logging: {
        level: 'info',
        maxFiles: 10,
        maxSize: '10m',
        datePattern: 'YYYY-MM-DD',
        enableConsole: true,
        enableFile: true,
      },
      ui: {
        theme: 'default',
        language: 'en',
        animations: true,
        notifications: true,
        soundEffects: false,
      },
      network: {
        timeout: 30000,
        retryAttempts: 3,
        retryDelay: 1000,
        userAgent: 'KaDeDe-Toolkit/1.0.0',
      },
    };
  }

  loadConfig() {
    try {
      if (fs.existsSync(this.configPath)) {
        const fileContent = fs.readFileSync(this.configPath, 'utf8');
        const userConfig = JSON.parse(fileContent);
        this.config = this.mergeConfigs(this.defaultConfig, userConfig);
        Logger.info('Configuration loaded successfully');
      } else {
        Logger.info('No config file found, using default configuration');
        this.config = { ...this.defaultConfig };
        this.saveConfig();
      }
    } catch (error) {
      Logger.error('Failed to load configuration:', error);
      this.config = { ...this.defaultConfig };
    }

    // Validate configuration
    this.validateConfig();
  }

  mergeConfigs(defaultConfig, userConfig) {
    const merged = { ...defaultConfig };

    for (const key in userConfig) {
      if (typeof userConfig[key] === 'object' && !Array.isArray(userConfig[key])) {
        merged[key] = this.mergeConfigs(defaultConfig[key] || {}, userConfig[key]);
      } else {
        merged[key] = userConfig[key];
      }
    }

    return merged;
  }

  validateConfig() {
    const validations = [
      {
        path: 'window.width',
        validator: (value) => typeof value === 'number' && value >= 800,
        message: 'Window width must be a number >= 800',
      },
      {
        path: 'window.height',
        validator: (value) => typeof value === 'number' && value >= 600,
        message: 'Window height must be a number >= 600',
      },
      {
        path: 'session.timeoutDuration',
        validator: (value) => typeof value === 'number' && value > 0,
        message: 'Session timeout must be a positive number',
      },
      {
        path: 'modules.loadTimeout',
        validator: (value) => typeof value === 'number' && value > 0,
        message: 'Module load timeout must be a positive number',
      },
      {
        path: 'logging.level',
        validator: (value) => ['error', 'warn', 'info', 'debug'].includes(value),
        message: 'Logging level must be one of: error, warn, info, debug',
      },
    ];

    let isValid = true;
    for (const validation of validations) {
      const value = this.get(validation.path);
      if (!validation.validator(value)) {
        Logger.error(`Configuration validation failed: ${validation.message}`);
        isValid = false;
      }
    }

    if (!isValid) {
      Logger.warn('Some configuration values are invalid, using defaults where necessary');
    }
  }

  saveConfig() {
    try {
      const configDir = path.dirname(this.configPath);
      if (!fs.existsSync(configDir)) {
        fs.mkdirSync(configDir, { recursive: true });
      }

      fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2));
      Logger.info('Configuration saved successfully');
    } catch (error) {
      Logger.error('Failed to save configuration:', error);
    }
  }

  get(path, defaultValue = undefined) {
    const keys = path.split('.');
    let current = this.config;

    for (const key of keys) {
      if (current && typeof current === 'object' && key in current) {
        current = current[key];
      } else {
        return defaultValue;
      }
    }

    return current;
  }

  set(path, value) {
    const keys = path.split('.');
    let current = this.config;

    for (let i = 0; i < keys.length - 1; i++) {
      const key = keys[i];
      if (!(key in current) || typeof current[key] !== 'object') {
        current[key] = {};
      }
      current = current[key];
    }

    current[keys[keys.length - 1]] = value;
    this.saveConfig();
  }

  has(path) {
    return this.get(path) !== undefined;
  }

  delete(path) {
    const keys = path.split('.');
    let current = this.config;

    for (let i = 0; i < keys.length - 1; i++) {
      const key = keys[i];
      if (!(key in current) || typeof current[key] !== 'object') {
        return false;
      }
      current = current[key];
    }

    delete current[keys[keys.length - 1]];
    this.saveConfig();
    return true;
  }

  reset() {
    this.config = { ...this.defaultConfig };
    this.saveConfig();
    Logger.info('Configuration reset to defaults');
  }

  getAll() {
    return { ...this.config };
  }

  // Environment-specific getters
  isDevelopment() {
    return this.get('app.environment') === 'development';
  }

  isProduction() {
    return this.get('app.environment') === 'production';
  }

  isDevMode() {
    return process.argv.includes('--dev') || this.isDevelopment();
  }

  // Convenience getters for common configurations
  getWindowConfig() {
    const windowConfig = this.get('window');
    const securityConfig = this.get('security');

    return {
      ...windowConfig,
      webPreferences: {
        ...securityConfig,
        preload: path.join(__dirname, '../../preload.js'),
        devTools: this.isDevMode(),
      },
      icon: path.join(__dirname, '../../assets/icon.svg'),
    };
  }

  getSessionConfig() {
    return this.get('session');
  }

  getModuleConfig() {
    return this.get('modules');
  }

  getPerformanceConfig() {
    return this.get('performance');
  }

  getFirebaseConfig() {
    return this.get('firebase');
  }

  getLoggingConfig() {
    return this.get('logging');
  }

  getNetworkConfig() {
    return this.get('network');
  }
}

// Export singleton instance
module.exports = new ConfigManager();
