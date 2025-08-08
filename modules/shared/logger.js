// Shared Logger for KaDeDe Toolkit
// Centralized logging system for all modules

const fs = require('fs');
const path = require('path');
const util = require('util');

class Logger {
  constructor(options = {}) {
    this.options = {
      level: options.level || 'info',
      logToFile: options.logToFile !== false,
      logToConsole: options.logToConsole !== false,
      logPath: options.logPath || path.join(process.cwd(), 'logs'),
      maxFileSize: options.maxFileSize || 10 * 1024 * 1024, // 10MB
      maxFiles: options.maxFiles || 5,
      dateFormat: options.dateFormat || 'YYYY-MM-DD HH:mm:ss',
      includeStackTrace: options.includeStackTrace !== false,
    };

    this.levels = {
      debug: 0,
      info: 1,
      warn: 2,
      error: 3,
    };

    this.colors = {
      debug: '\x1b[36m', // Cyan
      info: '\x1b[32m', // Green
      warn: '\x1b[33m', // Yellow
      error: '\x1b[31m', // Red
      reset: '\x1b[0m',
    };

    this.currentLogFile = null;
    this.logStream = null;

    this.init();
  }

  // Initialize logger
  init() {
    // Ensure console logging is enabled if specified
    if (this.options.logToConsole) {
      this.enableConsoleLogging();
    }

    try {
      if (this.options.logToFile) {
        this.ensureLogDirectory();
        this.initializeLogFile();
      }
    } catch (error) {
      console.error('Failed to initialize logger:', error);
    }
  }

  // Ensure log directory exists
  ensureLogDirectory() {
    if (!fs.existsSync(this.options.logPath)) {
      fs.mkdirSync(this.options.logPath, { recursive: true });
    }
  }

  // Initialize log file
  initializeLogFile() {
    const today = new Date().toISOString().split('T')[0];
    this.currentLogFile = path.join(this.options.logPath, `app-${today}.log`);

    // Check if we need to rotate logs
    this.checkLogRotation();

    // Create write stream
    this.logStream = fs.createWriteStream(this.currentLogFile, { flags: 'a' });

    // Handle stream errors
    this.logStream.on('error', (error) => {
      console.error('Log stream error:', error);
    });
  }

  // Check if log rotation is needed
  checkLogRotation() {
    try {
      if (fs.existsSync(this.currentLogFile)) {
        const stats = fs.statSync(this.currentLogFile);
        if (stats.size >= this.options.maxFileSize) {
          this.rotateLogFile();
        }
      }

      // Clean up old log files
      this.cleanupOldLogs();
    } catch (error) {
      console.error('Error during log rotation check:', error);
    }
  }

  // Rotate log file
  rotateLogFile() {
    try {
      if (this.logStream) {
        this.logStream.end();
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const rotatedFile = this.currentLogFile.replace('.log', `-${timestamp}.log`);

      fs.renameSync(this.currentLogFile, rotatedFile);

      // Create new log stream
      this.logStream = fs.createWriteStream(this.currentLogFile, { flags: 'a' });
    } catch (error) {
      console.error('Error rotating log file:', error);
    }
  }

  // Clean up old log files
  cleanupOldLogs() {
    try {
      const files = fs
        .readdirSync(this.options.logPath)
        .filter((file) => file.startsWith('app-') && file.endsWith('.log'))
        .map((file) => ({
          name: file,
          path: path.join(this.options.logPath, file),
          mtime: fs.statSync(path.join(this.options.logPath, file)).mtime,
        }))
        .sort((a, b) => b.mtime - a.mtime);

      // Remove excess files
      if (files.length > this.options.maxFiles) {
        const filesToDelete = files.slice(this.options.maxFiles);
        filesToDelete.forEach((file) => {
          try {
            fs.unlinkSync(file.path);
          } catch (error) {
            console.error(`Error deleting old log file ${file.name}:`, error);
          }
        });
      }
    } catch (error) {
      console.error('Error cleaning up old logs:', error);
    }
  }

  // Format timestamp
  formatTimestamp() {
    const now = new Date();
    return now.toISOString().replace('T', ' ').substring(0, 19);
  }

  // Format log message
  formatMessage(level, message, meta = {}) {
    const timestamp = this.formatTimestamp();
    const levelUpper = level.toUpperCase().padEnd(5);

    let formattedMessage = `[${timestamp}] [${levelUpper}]`;

    // Add module/component info if provided
    if (meta.module) {
      formattedMessage += ` [${meta.module}]`;
    }

    formattedMessage += ` ${message}`;

    // Add additional metadata
    if (Object.keys(meta).length > 0) {
      const metaCopy = { ...meta };
      delete metaCopy.module;
      if (Object.keys(metaCopy).length > 0) {
        formattedMessage += ` ${JSON.stringify(metaCopy)}`;
      }
    }

    return formattedMessage;
  }

  // Check if level should be logged
  shouldLog(level) {
    return this.levels[level] >= this.levels[this.options.level];
  }

  // Core logging method
  log(level, message, meta = {}) {
    if (!this.shouldLog(level)) {
      return;
    }

    const formattedMessage = this.formatMessage(level, message, meta);

    // Log to console
    if (this.options.logToConsole) {
      const coloredMessage = `${this.colors[level]}${formattedMessage}${this.colors.reset}`;
      console.log(coloredMessage);
    }

    // Log to file
    if (this.options.logToFile && this.logStream) {
      this.logStream.write(formattedMessage + '\n');
    }
  }

  // Debug level logging
  debug(message, meta = {}) {
    this.log('debug', message, meta);
  }

  // Info level logging
  info(message, meta = {}) {
    this.log('info', message, meta);
  }

  // Warning level logging
  warn(message, meta = {}) {
    this.log('warn', message, meta);
  }

  // Error level logging
  /**
   * Logs a message at the 'error' level. Includes stack trace if configured.
   * @param {string} message - The message to log.
   * @param {Error|null} [error=null] - The error object to log (optional).
   * @param {object} [meta={}] - Optional metadata.
   */
  error(message, error = null, meta = {}) {
    let errorMessage = message;

    if (error) {
      if (error instanceof Error) {
        errorMessage += `: ${error.message}`;
        if (this.options.includeStackTrace && error.stack) {
          errorMessage += `\nStack trace: ${error.stack}`;
        }
      } else {
        errorMessage += `: ${util.inspect(error)}`;
      }
    }

    this.log('error', errorMessage, meta);
  }

  // Log with custom level
  custom(level, message, meta = {}) {
    this.log(level, message, meta);
  }

  // Create child logger with default metadata
  child(defaultMeta = {}) {
    return {
      debug: (message, meta = {}) => this.debug(message, { ...defaultMeta, ...meta }),
      info: (message, meta = {}) => this.info(message, { ...defaultMeta, ...meta }),
      warn: (message, meta = {}) => this.warn(message, { ...defaultMeta, ...meta }),
      error: (message, error = null, meta = {}) =>
        this.error(message, error, { ...defaultMeta, ...meta }),
      custom: (level, message, meta = {}) =>
        this.custom(level, message, { ...defaultMeta, ...meta }),
    };
  }

  // Performance logging
  time(label) {
    const startTime = process.hrtime.bigint();
    return {
      end: (message = '', meta = {}) => {
        const endTime = process.hrtime.bigint();
        const duration = Number(endTime - startTime) / 1000000; // Convert to milliseconds
        this.info(`${label} ${message}`, { ...meta, duration: `${duration.toFixed(2)}ms` });
        return duration;
      },
    };
  }

  // Log HTTP requests
  logRequest(req, res, responseTime) {
    const message = `${req.method} ${req.url} ${res.statusCode}`;
    const meta = {
      method: req.method,
      url: req.url,
      statusCode: res.statusCode,
      responseTime: `${responseTime}ms`,
      userAgent: req.headers['user-agent'],
      ip: req.ip || req.connection.remoteAddress,
    };

    if (res.statusCode >= 400) {
      this.warn(message, meta);
    } else {
      this.info(message, meta);
    }
  }

  // Log system information
  logSystemInfo() {
    const os = require('os');
    const systemInfo = {
      platform: os.platform(),
      arch: os.arch(),
      nodeVersion: process.version,
      totalMemory: `${Math.round(os.totalmem() / 1024 / 1024)}MB`,
      freeMemory: `${Math.round(os.freemem() / 1024 / 1024)}MB`,
      cpus: os.cpus().length,
      uptime: `${Math.round(os.uptime())}s`,
    };

    this.info('System information', systemInfo);
  }

  // Get log statistics
  getStats() {
    try {
      const stats = {
        currentLogFile: this.currentLogFile,
        logPath: this.options.logPath,
        level: this.options.level,
        logToFile: this.options.logToFile,
        logToConsole: this.options.logToConsole,
      };

      if (this.currentLogFile && fs.existsSync(this.currentLogFile)) {
        const fileStats = fs.statSync(this.currentLogFile);
        stats.currentFileSize = fileStats.size;
        stats.currentFileCreated = fileStats.birthtime;
        stats.currentFileModified = fileStats.mtime;
      }

      // Get all log files
      if (fs.existsSync(this.options.logPath)) {
        const logFiles = fs
          .readdirSync(this.options.logPath)
          .filter((file) => file.startsWith('app-') && file.endsWith('.log'));
        stats.totalLogFiles = logFiles.length;
      }

      return stats;
    } catch (error) {
      this.error('Error getting log statistics', error);
      return null;
    }
  }

  // Read log file contents
  readLogs(options = {}) {
    const { lines = 100, level = null, startDate = null, endDate = null, search = null } = options;

    try {
      if (!this.currentLogFile || !fs.existsSync(this.currentLogFile)) {
        return [];
      }

      const content = fs.readFileSync(this.currentLogFile, 'utf8');
      let logLines = content.split('\n').filter((line) => line.trim());

      // Filter by level
      if (level) {
        logLines = logLines.filter((line) => line.includes(`[${level.toUpperCase()}]`));
      }

      // Filter by date range
      if (startDate || endDate) {
        logLines = logLines.filter((line) => {
          const match = line.match(/\[(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\]/);
          if (!match) return false;

          const logDate = new Date(match[1]);
          if (startDate && logDate < new Date(startDate)) return false;
          if (endDate && logDate > new Date(endDate)) return false;

          return true;
        });
      }

      // Filter by search term
      if (search) {
        logLines = logLines.filter((line) => line.toLowerCase().includes(search.toLowerCase()));
      }

      // Return last N lines
      return logLines.slice(-lines);
    } catch (error) {
      this.error('Error reading logs', error);
      return [];
    }
  }

  // Clear all logs
  clearLogs() {
    try {
      if (this.logStream) {
        this.logStream.end();
      }

      if (fs.existsSync(this.options.logPath)) {
        const logFiles = fs
          .readdirSync(this.options.logPath)
          .filter((file) => file.startsWith('app-') && file.endsWith('.log'));

        logFiles.forEach((file) => {
          fs.unlinkSync(path.join(this.options.logPath, file));
        });
      }

      // Reinitialize log file
      this.initializeLogFile();
      this.info('Log files cleared');
      return true;
    } catch (error) {
      this.error('Error clearing logs', error);
      return false;
    }
  }

  // Close logger
  close() {
    if (this.logStream) {
      this.logStream.end();
      this.logStream = null;
    }
  }

  // Set log level
  setLevel(level) {
    if (this.levels.hasOwnProperty(level)) {
      this.options.level = level;
      this.info(`Log level changed to ${level}`);
    } else {
      this.warn(`Invalid log level: ${level}`);
    }
  }

  // Get available log levels
  getLevels() {
    return Object.keys(this.levels);
  }

  setLevel(level) {
    if (this.levels[level] !== undefined) {
      this.options.level = level;
      this.log('INFO', `Log level changed to ${level}`);
    } else {
      this.log('WARN', `Invalid log level: ${level}`);
    }
  }

  setLogToConsole(enable) {
    this.options.logToConsole = enable;
    if (enable) {
      this.enableConsoleLogging();
    } else {
      this.disableConsoleLogging();
    }
  }

  enableConsoleLogging() {
    // This is a placeholder. Actual console logging is handled by the `log` method.
    // No specific action needed here beyond setting the option.
  }

  disableConsoleLogging() {
    // This is a placeholder. Actual console logging is handled by the `log` method.
    // No specific action needed here beyond setting the option.
  }
}

// Create singleton instance
const logger = new Logger();

module.exports = logger;
