// Shared Utilities Index for KaDeDe Toolkit
// Central export point for all shared utilities

const SharedUtils = require('./utils');
const UIComponents = require('./ui-components');
const ConfigManager = require('./config');
const Logger = require('./logger');

// Export all shared utilities
module.exports = {
  // Utility classes
  SharedUtils,
  UIComponents,
  ConfigManager,
  Logger,

  // Convenience exports for direct access
  utils: SharedUtils,
  ui: UIComponents,
  config: ConfigManager,
  logger: Logger,

  // Factory functions for easy instantiation
  createUtils: () => new SharedUtils(),
  createLogger: (options) => new Logger(options),

  // Common utility functions (direct access)
  validateFile: SharedUtils.validateFile,
  formatFileSize: SharedUtils.formatFileSize,
  validateUrl: SharedUtils.validateUrl,
  validateInstagramUrl: SharedUtils.validateInstagramUrl,
  calculateProgress: SharedUtils.calculateProgress,
  formatDuration: SharedUtils.formatDuration,
  formatDate: SharedUtils.formatDate,
  arrayToCSV: SharedUtils.arrayToCSV,
  downloadFile: SharedUtils.downloadFile,
  debounce: SharedUtils.debounce,
  throttle: SharedUtils.throttle,
  deepClone: SharedUtils.deepClone,
  handleError: SharedUtils.handleError,
  retry: SharedUtils.retry,

  // UI component factory functions
  createProgressBar: UIComponents.createProgressBar,
  showNotification: UIComponents.showNotification,
  createModal: UIComponents.createModal,
  createDropZone: UIComponents.createDropZone,
  createLoadingSpinner: UIComponents.createLoadingSpinner,
  createDataTable: UIComponents.createDataTable,

  // Configuration shortcuts
  getConfig: (path, defaultValue) => ConfigManager.get(path, defaultValue),
  setConfig: (path, value, save) => ConfigManager.set(path, value, save),
  watchConfig: (path, callback) => ConfigManager.watch(path, callback),

  // Logging shortcuts
  log: {
    debug: (message, meta) => Logger.debug(message, meta),
    info: (message, meta) => Logger.info(message, meta),
    warn: (message, meta) => Logger.warn(message, meta),
    error: (message, error, meta) => Logger.error(message, error, meta),
    time: (label) => Logger.time(label),
  },

  // Module information
  getSharedInfo: () => ({
    name: 'KaDeDe Toolkit Shared Utilities',
    version: '1.0.0',
    description: 'Shared utilities, components, and services for KaDeDe Toolkit modules',
    components: {
      utils: 'General utility functions and helpers',
      uiComponents: 'Reusable UI components and widgets',
      config: 'Centralized configuration management',
      logger: 'Application logging system',
    },
    features: [
      'File validation and manipulation',
      'URL validation and processing',
      'Progress calculation and formatting',
      'Date and time utilities',
      'CSV export functionality',
      'Download utilities',
      'Debounce and throttle functions',
      'Deep cloning and object manipulation',
      'Error handling utilities',
      'Retry mechanisms',
      'Progress bars and status indicators',
      'Notification system',
      'Modal dialogs',
      'File drop zones',
      'Loading spinners',
      'Data tables with sorting and pagination',
      'Configuration management with watchers',
      'Multi-level logging with file rotation',
      'Performance timing utilities',
    ],
  }),

  // Initialize all shared services
  initializeShared: async (options = {}) => {
    try {
      // Initialize logger with custom options
      if (options.logger) {
        const customLogger = new Logger(options.logger);
        customLogger.info('Custom logger initialized');
      }

      // Load configuration
      ConfigManager.loadConfig();
      Logger.info('Configuration loaded');

      // Log system information
      Logger.logSystemInfo();

      // Set up global error handlers
      process.on('uncaughtException', (error) => {
        Logger.error('Uncaught exception', error);
        process.exit(1);
      });

      process.on('unhandledRejection', (reason, promise) => {
        Logger.error('Unhandled promise rejection', reason);
      });

      Logger.info('Shared utilities initialized successfully');
      return true;
    } catch (error) {
      console.error('Failed to initialize shared utilities:', error);
      return false;
    }
  },

  // Cleanup shared resources
  cleanup: () => {
    try {
      Logger.info('Cleaning up shared resources');
      Logger.close();
      return true;
    } catch (error) {
      console.error('Error during cleanup:', error);
      return false;
    }
  },

  // Health check for shared services
  healthCheck: () => {
    const health = {
      timestamp: new Date().toISOString(),
      status: 'healthy',
      services: {},
    };

    try {
      // Check configuration
      health.services.config = {
        status: ConfigManager.getAll() ? 'healthy' : 'unhealthy',
        configFile: ConfigManager.configFile,
      };

      // Check logger
      const logStats = Logger.getStats();
      health.services.logger = {
        status: logStats ? 'healthy' : 'unhealthy',
        currentFile: logStats?.currentLogFile,
        level: Logger.options.level,
      };

      // Check utilities
      health.services.utils = {
        status: 'healthy',
        available: true,
      };

      // Check UI components
      health.services.uiComponents = {
        status: 'healthy',
        available: true,
      };

      // Overall status
      const allHealthy = Object.values(health.services).every(
        (service) => service.status === 'healthy',
      );
      health.status = allHealthy ? 'healthy' : 'degraded';
    } catch (error) {
      health.status = 'unhealthy';
      health.error = error.message;
    }

    return health;
  },

  // Get usage statistics
  getStats: () => {
    return {
      config: {
        totalSettings: Object.keys(ConfigManager.getAll()).length,
        watchers: ConfigManager.watchers.size,
      },
      logger: Logger.getStats(),
      memory: {
        used: process.memoryUsage().heapUsed,
        total: process.memoryUsage().heapTotal,
        external: process.memoryUsage().external,
      },
      uptime: process.uptime(),
    };
  },
};
