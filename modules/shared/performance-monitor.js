// modules/shared/performance-monitor.js

const os = require('os');
const process = require('process');
const { EventEmitter } = require('events');
const { Logger } = require('./logger');
const ConfigManager = require('./config-manager');

class PerformanceMonitor extends EventEmitter {
  constructor() {
    super();
    this.metrics = {
      memory: {
        used: 0,
        total: 0,
        percentage: 0,
        heap: {
          used: 0,
          total: 0,
        },
      },
      cpu: {
        usage: 0,
        loadAverage: [],
      },
      disk: {
        available: 0,
        total: 0,
        percentage: 0,
      },
      network: {
        requests: 0,
        errors: 0,
        responseTime: 0,
      },
      modules: {
        loaded: 0,
        active: 0,
        errors: 0,
      },
      uptime: 0,
      lastUpdate: null,
    };

    this.config = ConfigManager.getPerformanceConfig();
    this.isMonitoring = false;
    this.monitoringInterval = null;
    this.alertThresholds = {
      memory: this.config.memoryThreshold,
      cpu: this.config.cpuThreshold,
      disk: this.config.diskSpaceThreshold,
    };

    this.alertHistory = [];
    this.maxAlertHistory = 100;
  }

  start() {
    if (this.isMonitoring) {
      Logger.warn('Performance monitoring is already running');
      return;
    }

    Logger.info('Starting performance monitoring');
    this.isMonitoring = true;

    // Initial metrics collection
    this.collectMetrics();

    // Set up periodic monitoring
    this.monitoringInterval = setInterval(() => {
      this.collectMetrics();
      this.checkThresholds();
      this.emit('metrics-updated', this.metrics);
    }, this.config.cleanupInterval || 60000); // Default 1 minute

    // Set up cleanup interval
    setInterval(() => {
      this.performCleanup();
    }, this.config.cleanupInterval || 300000); // Default 5 minutes
  }

  stop() {
    if (!this.isMonitoring) {
      return;
    }

    Logger.info('Stopping performance monitoring');
    this.isMonitoring = false;

    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }
  }

  collectMetrics() {
    try {
      this.collectMemoryMetrics();
      this.collectCPUMetrics();
      this.collectDiskMetrics();
      this.collectSystemMetrics();

      this.metrics.lastUpdate = new Date().toISOString();
    } catch (error) {
      Logger.error('Error collecting performance metrics:', error);
    }
  }

  collectMemoryMetrics() {
    const memUsage = process.memoryUsage();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;

    this.metrics.memory = {
      used: usedMem,
      total: totalMem,
      percentage: (usedMem / totalMem) * 100,
      heap: {
        used: memUsage.heapUsed,
        total: memUsage.heapTotal,
      },
      rss: memUsage.rss,
      external: memUsage.external,
      arrayBuffers: memUsage.arrayBuffers,
    };
  }

  collectCPUMetrics() {
    const cpus = os.cpus();
    const loadAvg = os.loadavg();

    // Calculate CPU usage (simplified)
    let totalIdle = 0;
    let totalTick = 0;

    cpus.forEach((cpu) => {
      for (const type in cpu.times) {
        totalTick += cpu.times[type];
      }
      totalIdle += cpu.times.idle;
    });

    const idle = totalIdle / cpus.length;
    const total = totalTick / cpus.length;
    const usage = 100 - ~~((100 * idle) / total);

    this.metrics.cpu = {
      usage: usage,
      loadAverage: loadAvg,
      cores: cpus.length,
      model: cpus[0]?.model || 'Unknown',
    };
  }

  collectDiskMetrics() {
    // Note: This is a simplified disk metrics collection
    // For more accurate disk usage, consider using a library like 'node-disk-info'
    try {
      const stats = require('fs').statSync(process.cwd());
      // This is a placeholder - actual disk usage would require platform-specific code
      this.metrics.disk = {
        available: 0, // Would need platform-specific implementation
        total: 0, // Would need platform-specific implementation
        percentage: 0,
      };
    } catch (error) {
      Logger.debug('Could not collect disk metrics:', error.message);
    }
  }

  collectSystemMetrics() {
    this.metrics.uptime = process.uptime();
    this.metrics.platform = {
      type: os.type(),
      platform: os.platform(),
      arch: os.arch(),
      release: os.release(),
      hostname: os.hostname(),
    };
  }

  checkThresholds() {
    const alerts = [];

    // Memory threshold check
    if (this.metrics.memory.used > this.alertThresholds.memory) {
      alerts.push({
        type: 'memory',
        level: 'warning',
        message: `Memory usage (${this.formatBytes(this.metrics.memory.used)}) exceeds threshold (${this.formatBytes(this.alertThresholds.memory)})`,
        value: this.metrics.memory.used,
        threshold: this.alertThresholds.memory,
      });
    }

    // CPU threshold check
    if (this.metrics.cpu.usage > this.alertThresholds.cpu) {
      alerts.push({
        type: 'cpu',
        level: 'warning',
        message: `CPU usage (${this.metrics.cpu.usage.toFixed(1)}%) exceeds threshold (${this.alertThresholds.cpu}%)`,
        value: this.metrics.cpu.usage,
        threshold: this.alertThresholds.cpu,
      });
    }

    // Process alerts
    alerts.forEach((alert) => {
      this.handleAlert(alert);
    });
  }

  handleAlert(alert) {
    const alertKey = `${alert.type}-${alert.level}`;
    const now = Date.now();

    // Prevent spam alerts (only alert once per 5 minutes for same type)
    const lastAlert = this.alertHistory.find(
      (a) => a.type === alert.type && a.level === alert.level && now - a.timestamp < 300000, // 5 minutes
    );

    if (lastAlert) {
      return; // Skip duplicate alert
    }

    // Add to alert history
    this.alertHistory.push({
      ...alert,
      timestamp: now,
    });

    // Trim alert history
    if (this.alertHistory.length > this.maxAlertHistory) {
      this.alertHistory = this.alertHistory.slice(-this.maxAlertHistory);
    }

    // Log alert
    Logger.warn(`Performance Alert [${alert.type}]:`, alert.message);

    // Emit alert event
    this.emit('performance-alert', alert);

    // Take action based on alert type
    this.handleAlertAction(alert);
  }

  handleAlertAction(alert) {
    switch (alert.type) {
      case 'memory':
        this.performMemoryCleanup();
        break;
      case 'cpu':
        Logger.info('High CPU usage detected, consider reducing background tasks');
        break;
      case 'disk':
        this.performDiskCleanup();
        break;
    }
  }

  performCleanup() {
    Logger.debug('Performing routine cleanup');

    // Force garbage collection if available
    if (global.gc) {
      global.gc();
      Logger.debug('Garbage collection performed');
    }

    // Clear old alert history
    const cutoff = Date.now() - 24 * 60 * 60 * 1000; // 24 hours
    this.alertHistory = this.alertHistory.filter((alert) => alert.timestamp > cutoff);
  }

  performMemoryCleanup() {
    Logger.info('Performing memory cleanup due to high usage');

    // Force garbage collection
    if (global.gc) {
      global.gc();
    }

    // Emit cleanup event for modules to handle
    this.emit('memory-cleanup-requested');
  }

  performDiskCleanup() {
    Logger.info('Performing disk cleanup due to low space');

    // Emit cleanup event for modules to handle
    this.emit('disk-cleanup-requested');
  }

  getMetrics() {
    return { ...this.metrics };
  }

  getHealthStatus() {
    const health = {
      status: 'healthy',
      issues: [],
      score: 100,
    };

    // Check memory health
    if (this.metrics.memory.percentage > 80) {
      health.issues.push('High memory usage');
      health.score -= 20;
    }

    // Check CPU health
    if (this.metrics.cpu.usage > 80) {
      health.issues.push('High CPU usage');
      health.score -= 20;
    }

    // Determine overall status
    if (health.score < 60) {
      health.status = 'critical';
    } else if (health.score < 80) {
      health.status = 'warning';
    }

    return health;
  }

  formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';

    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  // Update module metrics
  updateModuleMetrics(moduleStats) {
    this.metrics.modules = {
      loaded: moduleStats.loaded || 0,
      active: moduleStats.active || 0,
      errors: moduleStats.errors || 0,
    };
  }

  // Update network metrics
  updateNetworkMetrics(networkStats) {
    this.metrics.network = {
      requests: networkStats.requests || 0,
      errors: networkStats.errors || 0,
      responseTime: networkStats.responseTime || 0,
    };
  }

  // Get performance report
  getPerformanceReport() {
    return {
      timestamp: new Date().toISOString(),
      metrics: this.getMetrics(),
      health: this.getHealthStatus(),
      alerts: this.alertHistory.slice(-10), // Last 10 alerts
      uptime: this.metrics.uptime,
      config: this.config,
    };
  }
}

// Export singleton instance
module.exports = new PerformanceMonitor();
