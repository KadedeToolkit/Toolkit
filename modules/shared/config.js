// Shared Configuration Manager for KaDeDe Toolkit
// Centralized configuration management for all modules

const fs = require('fs');
const path = require('path');

class ConfigManager {
  constructor() {
    this.configDir = path.join(process.cwd(), 'config');
    this.configFile = path.join(this.configDir, 'app-config.json');
    this.defaultConfig = {
      app: {
        name: 'KaDeDe Toolkit',
        version: '1.0.0',
        theme: 'light',
        language: 'en',
        autoSave: true,
        notifications: true,
      },
      instagram: {
        downloadPath: path.join(process.cwd(), 'downloads', 'instagram'),
        quality: 'high',
        downloadVideos: true,
        downloadImages: true,
        downloadReels: true,
        maxConcurrentDownloads: 3,
        retryAttempts: 3,
        timeout: 30000,
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      cloudUploader: {
        uploadPath: path.join(process.cwd(), 'uploads'),
        maxFileSize: 100 * 1024 * 1024, // 100MB
        allowedExtensions: [
          '.jpg',
          '.jpeg',
          '.png',
          '.gif',
          '.mp4',
          '.mov',
          '.avi',
          '.pdf',
          '.doc',
          '.docx',
        ],
        compressionEnabled: true,
        compressionQuality: 0.8,
        maxConcurrentUploads: 2,
        retryAttempts: 3,
        firebase: {
          projectId: '',
          privateKeyId: '',
          privateKey: '',
          clientEmail: '',
          clientId: '',
          authUri: 'https://accounts.google.com/o/oauth2/auth',
          tokenUri: 'https://oauth2.googleapis.com/token',
          storageBucket: '',
        },
      },
      rewriter: {
        defaultProvider: 'openai',
        defaultModel: 'gpt-3.5-turbo',
        maxTokens: 2000,
        temperature: 0.7,
        retryAttempts: 3,
        timeout: 30000,
        providers: {
          openai: {
            apiKey: '',
            baseUrl: 'https://api.openai.com/v1',
            models: ['gpt-3.5-turbo', 'gpt-4', 'gpt-4-turbo'],
          },
          anthropic: {
            apiKey: '',
            baseUrl: 'https://api.anthropic.com/v1',
            models: ['claude-3-sonnet', 'claude-3-opus', 'claude-3-haiku'],
          },
          google: {
            apiKey: '',
            baseUrl: 'https://generativelanguage.googleapis.com/v1',
            models: ['gemini-pro', 'gemini-pro-vision'],
          },
          groq: {
            apiKey: '',
            baseUrl: 'https://api.groq.com/openai/v1',
            models: ['llama3-8b-8192', 'llama3-70b-8192', 'mixtral-8x7b-32768'],
            type: 'free',
            limits: '6,000 tokens/min',
          },
          together: {
            apiKey: '',
            baseUrl: 'https://api.together.xyz/v1',
            models: ['meta-llama/Llama-2-7b-chat-hf', 'meta-llama/Llama-2-13b-chat-hf', 'mistralai/Mixtral-8x7B-Instruct-v0.1'],
            type: 'free',
            limits: '$25 free credits/month',
          },
          huggingface: {
            apiKey: '',
            baseUrl: 'https://api-inference.huggingface.co',
            models: ['microsoft/DialoGPT-large', 'facebook/blenderbot-400M-distill', 'google/flan-t5-large'],
            type: 'free',
            limits: 'Rate limited',
          },
        },
        prompts: {
          rewrite: 'Please rewrite the following text to make it more engaging and professional:',
          summarize: 'Please provide a concise summary of the following text:',
          translate: 'Please translate the following text to {language}:',
          expand: 'Please expand and elaborate on the following text:',
          simplify: 'Please simplify the following text to make it easier to understand:',
        },
      },
      ui: {
        theme: 'light',
        primaryColor: '#007bff',
        secondaryColor: '#6c757d',
        fontSize: '14px',
        fontFamily: 'Arial, sans-serif',
        animations: true,
        compactMode: false,
        showTooltips: true,
      },
      security: {
        encryptApiKeys: true,
        sessionTimeout: 3600000, // 1 hour
        maxLoginAttempts: 5,
        lockoutDuration: 900000, // 15 minutes
        requireStrongPasswords: true,
      },
      logging: {
        level: 'info', // debug, info, warn, error
        maxFileSize: 10 * 1024 * 1024, // 10MB
        maxFiles: 5,
        logToFile: true,
        logToConsole: true,
        logPath: path.join(process.cwd(), 'logs'),
      },
      performance: {
        enableCaching: true,
        cacheSize: 100,
        cacheTTL: 3600000, // 1 hour
        enableCompression: true,
        maxMemoryUsage: 512 * 1024 * 1024, // 512MB
        enableMetrics: true,
      },
    };

    this.config = null;
    this.watchers = new Map();
    this.init();
  }

  // Initialize configuration
  init() {
    try {
      this.ensureConfigDirectory();
      this.loadConfig();
      this.validateConfig();
    } catch (error) {
      console.error('Failed to initialize configuration:', error);
      this.config = { ...this.defaultConfig };
    }
  }

  // Ensure config directory exists
  ensureConfigDirectory() {
    if (!fs.existsSync(this.configDir)) {
      fs.mkdirSync(this.configDir, { recursive: true });
    }
  }

  // Load configuration from file
  loadConfig() {
    if (fs.existsSync(this.configFile)) {
      try {
        const configData = fs.readFileSync(this.configFile, 'utf8');
        const loadedConfig = JSON.parse(configData);
        this.config = this.mergeConfig(this.defaultConfig, loadedConfig);
      } catch (error) {
        console.error('Failed to load config file:', error);
        this.config = { ...this.defaultConfig };
      }
    } else {
      this.config = { ...this.defaultConfig };
      this.saveConfig();
    }
  }

  // Save configuration to file
  saveConfig() {
    try {
      const configData = JSON.stringify(this.config, null, 2);
      fs.writeFileSync(this.configFile, configData, 'utf8');
      return true;
    } catch (error) {
      console.error('Failed to save config file:', error);
      return false;
    }
  }

  // Merge configurations (deep merge)
  mergeConfig(defaultConfig, userConfig) {
    const merged = { ...defaultConfig };

    for (const key in userConfig) {
      if (userConfig.hasOwnProperty(key)) {
        if (
          typeof userConfig[key] === 'object' &&
          userConfig[key] !== null &&
          !Array.isArray(userConfig[key])
        ) {
          merged[key] = this.mergeConfig(merged[key] || {}, userConfig[key]);
        } else {
          merged[key] = userConfig[key];
        }
      }
    }

    return merged;
  }

  // Validate configuration
  validateConfig() {
    // Validate paths
    const paths = [
      this.config.instagram.downloadPath,
      this.config.cloudUploader.uploadPath,
      this.config.logging.logPath,
    ];

    paths.forEach((dirPath) => {
      if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
      }
    });

    // Validate numeric values
    if (this.config.instagram.maxConcurrentDownloads < 1) {
      this.config.instagram.maxConcurrentDownloads = 1;
    }
    if (this.config.instagram.maxConcurrentDownloads > 10) {
      this.config.instagram.maxConcurrentDownloads = 10;
    }

    if (this.config.cloudUploader.maxConcurrentUploads < 1) {
      this.config.cloudUploader.maxConcurrentUploads = 1;
    }
    if (this.config.cloudUploader.maxConcurrentUploads > 5) {
      this.config.cloudUploader.maxConcurrentUploads = 5;
    }
  }

  // Get configuration value
  get(path, defaultValue = null) {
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

  // Set configuration value
  set(path, value, save = true) {
    const keys = path.split('.');
    let current = this.config;

    for (let i = 0; i < keys.length - 1; i++) {
      const key = keys[i];
      if (!(key in current) || typeof current[key] !== 'object') {
        current[key] = {};
      }
      current = current[key];
    }

    const lastKey = keys[keys.length - 1];
    const oldValue = current[lastKey];
    current[lastKey] = value;

    if (save) {
      this.saveConfig();
    }

    // Notify watchers
    this.notifyWatchers(path, value, oldValue);

    return true;
  }

  // Watch for configuration changes
  watch(path, callback) {
    if (!this.watchers.has(path)) {
      this.watchers.set(path, new Set());
    }
    this.watchers.get(path).add(callback);

    // Return unwatch function
    return () => {
      const pathWatchers = this.watchers.get(path);
      if (pathWatchers) {
        pathWatchers.delete(callback);
        if (pathWatchers.size === 0) {
          this.watchers.delete(path);
        }
      }
    };
  }

  // Notify watchers of changes
  notifyWatchers(path, newValue, oldValue) {
    // Notify exact path watchers
    const pathWatchers = this.watchers.get(path);
    if (pathWatchers) {
      pathWatchers.forEach((callback) => {
        try {
          callback(newValue, oldValue, path);
        } catch (error) {
          console.error('Error in config watcher:', error);
        }
      });
    }

    // Notify parent path watchers
    const pathParts = path.split('.');
    for (let i = pathParts.length - 1; i > 0; i--) {
      const parentPath = pathParts.slice(0, i).join('.');
      const parentWatchers = this.watchers.get(parentPath);
      if (parentWatchers) {
        const parentValue = this.get(parentPath);
        parentWatchers.forEach((callback) => {
          try {
            callback(parentValue, parentValue, parentPath);
          } catch (error) {
            console.error('Error in config watcher:', error);
          }
        });
      }
    }
  }

  // Reset configuration to defaults
  reset(save = true) {
    this.config = { ...this.defaultConfig };
    if (save) {
      this.saveConfig();
    }
    return true;
  }

  // Get all configuration
  getAll() {
    return { ...this.config };
  }

  // Update multiple configuration values
  update(updates, save = true) {
    for (const [path, value] of Object.entries(updates)) {
      this.set(path, value, false);
    }

    if (save) {
      this.saveConfig();
    }

    return true;
  }

  // Export configuration
  export(filePath) {
    try {
      const configData = JSON.stringify(this.config, null, 2);
      fs.writeFileSync(filePath, configData, 'utf8');
      return true;
    } catch (error) {
      console.error('Failed to export config:', error);
      return false;
    }
  }

  // Import configuration
  import(filePath, merge = true) {
    try {
      if (!fs.existsSync(filePath)) {
        throw new Error('Config file does not exist');
      }

      const configData = fs.readFileSync(filePath, 'utf8');
      const importedConfig = JSON.parse(configData);

      if (merge) {
        this.config = this.mergeConfig(this.config, importedConfig);
      } else {
        this.config = { ...importedConfig };
      }

      this.validateConfig();
      this.saveConfig();
      return true;
    } catch (error) {
      console.error('Failed to import config:', error);
      return false;
    }
  }

  // Get configuration schema for validation
  getSchema() {
    return {
      app: {
        name: 'string',
        version: 'string',
        theme: ['light', 'dark'],
        language: ['en', 'id', 'es', 'fr', 'de'],
        autoSave: 'boolean',
        notifications: 'boolean',
      },
      instagram: {
        downloadPath: 'string',
        quality: ['low', 'medium', 'high'],
        downloadVideos: 'boolean',
        downloadImages: 'boolean',
        downloadReels: 'boolean',
        maxConcurrentDownloads: { type: 'number', min: 1, max: 10 },
        retryAttempts: { type: 'number', min: 0, max: 10 },
        timeout: { type: 'number', min: 5000, max: 120000 },
      },
      cloudUploader: {
        uploadPath: 'string',
        maxFileSize: { type: 'number', min: 1024, max: 1024 * 1024 * 1024 },
        allowedExtensions: 'array',
        compressionEnabled: 'boolean',
        compressionQuality: { type: 'number', min: 0.1, max: 1.0 },
        maxConcurrentUploads: { type: 'number', min: 1, max: 5 },
      },
      rewriter: {
        defaultProvider: ['openai', 'anthropic', 'google'],
        maxTokens: { type: 'number', min: 100, max: 8000 },
        temperature: { type: 'number', min: 0, max: 2 },
        retryAttempts: { type: 'number', min: 0, max: 5 },
      },
    };
  }
}

// Create singleton instance
const configManager = new ConfigManager();

module.exports = configManager;
