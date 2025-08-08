// modules/shared/error-handler.js

const { Logger } = require('./logger');
const { dialog } = require('electron');

class ErrorHandler {
  constructor() {
    this.errorCounts = new Map();
    this.maxRetries = 3;
    this.retryDelay = 1000; // 1 second
    this.setupGlobalHandlers();
  }

  setupGlobalHandlers() {
    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      this.handleCriticalError('Uncaught Exception', error);
    });

    // Handle unhandled promise rejections
    process.on('unhandledRejection', (reason, promise) => {
      this.handleCriticalError('Unhandled Promise Rejection', {
        reason,
        promise: promise.toString(),
      });
    });

    // Handle warnings
    process.on('warning', (warning) => {
      Logger.warn('Process Warning:', {
        name: warning.name,
        message: warning.message,
        stack: warning.stack,
      });
    });
  }

  handleCriticalError(type, error) {
    const errorKey = `${type}:${error.message || error.reason}`;
    const count = this.errorCounts.get(errorKey) || 0;
    this.errorCounts.set(errorKey, count + 1);

    Logger.error(`${type}:`, {
      error: error.message || error.reason,
      stack: error.stack,
      count: count + 1,
      timestamp: new Date().toISOString(),
    });

    // Show user-friendly error dialog for critical errors
    if (count < 3) {
      // Don't spam the user with dialogs
      this.showErrorDialog(type, error);
    }

    // Consider graceful shutdown for repeated critical errors
    if (count >= 5) {
      Logger.error('Too many critical errors, initiating graceful shutdown');
      this.gracefulShutdown();
    }
  }

  async handleModuleError(moduleName, operation, error, options = {}) {
    const { retry = false, showDialog = false, critical = false } = options;

    const errorContext = {
      module: moduleName,
      operation,
      error: error.message,
      stack: error.stack,
      timestamp: new Date().toISOString(),
    };

    Logger.error(`Module Error [${moduleName}]:`, errorContext);

    if (retry && this.shouldRetry(moduleName, operation)) {
      return await this.retryOperation(moduleName, operation, options.retryFunction);
    }

    if (showDialog) {
      this.showErrorDialog(`Module Error: ${moduleName}`, error);
    }

    if (critical) {
      this.handleCriticalError(`Critical Module Error: ${moduleName}`, error);
    }

    return { success: false, error: error.message };
  }

  shouldRetry(moduleName, operation) {
    const key = `${moduleName}:${operation}`;
    const count = this.errorCounts.get(key) || 0;
    return count < this.maxRetries;
  }

  async retryOperation(moduleName, operation, retryFunction) {
    const key = `${moduleName}:${operation}`;
    const count = this.errorCounts.get(key) || 0;
    this.errorCounts.set(key, count + 1);

    Logger.info(`Retrying operation [${moduleName}:${operation}] - Attempt ${count + 1}`);

    await this.delay(this.retryDelay * (count + 1)); // Exponential backoff

    try {
      if (typeof retryFunction === 'function') {
        return await retryFunction();
      }
      return { success: false, error: 'No retry function provided' };
    } catch (error) {
      if (count + 1 >= this.maxRetries) {
        Logger.error(`Max retries exceeded for [${moduleName}:${operation}]`);
        return { success: false, error: 'Max retries exceeded' };
      }
      return await this.retryOperation(moduleName, operation, retryFunction);
    }
  }

  showErrorDialog(title, error) {
    try {
      dialog.showErrorBox(
        title,
        `${error.message || error.reason || error}\n\nPlease check the logs for more details.`,
      );
    } catch (dialogError) {
      Logger.error('Failed to show error dialog:', dialogError);
    }
  }

  async gracefulShutdown() {
    Logger.info('Initiating graceful shutdown...');

    try {
      // Give modules time to cleanup
      await this.delay(2000);

      // Force exit if graceful shutdown takes too long
      setTimeout(() => {
        Logger.error('Graceful shutdown timeout, forcing exit');
        process.exit(1);
      }, 10000);

      process.exit(0);
    } catch (error) {
      Logger.error('Error during graceful shutdown:', error);
      process.exit(1);
    }
  }

  delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  // Wrapper for async operations with error handling
  async safeExecute(operation, context = {}) {
    try {
      return await operation();
    } catch (error) {
      return this.handleModuleError(
        context.module || 'Unknown',
        context.operation || 'Unknown',
        error,
        context.options || {},
      );
    }
  }

  // Clear error counts (useful for testing or reset)
  clearErrorCounts() {
    this.errorCounts.clear();
    Logger.info('Error counts cleared');
  }

  // Get error statistics
  getErrorStats() {
    const stats = {};
    for (const [key, count] of this.errorCounts.entries()) {
      stats[key] = count;
    }
    return stats;
  }
}

// Export singleton instance
module.exports = new ErrorHandler();
