// modules/shared/notification-system.js

const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const { Logger } = require('./logger');

class NotificationSystem extends EventEmitter {
  constructor(options = {}) {
    super();

    this.logger = new Logger('NotificationSystem');

    this.config = {
      enabled: options.enabled !== false,
      channels: options.channels || ['desktop', 'email', 'webhook'],
      desktop: {
        enabled: options.desktop?.enabled !== false,
        timeout: options.desktop?.timeout || 5000,
        sound: options.desktop?.sound !== false,
        icon: options.desktop?.icon || null,
      },
      email: {
        enabled: options.email?.enabled || false,
        smtp: {
          host: options.email?.smtp?.host || 'localhost',
          port: options.email?.smtp?.port || 587,
          secure: options.email?.smtp?.secure || false,
          auth: {
            user: options.email?.smtp?.auth?.user || '',
            pass: options.email?.smtp?.auth?.pass || '',
          },
        },
        from: options.email?.from || 'noreply@kadede-toolkit.com',
        templates: options.email?.templates || {},
      },
      webhook: {
        enabled: options.webhook?.enabled || false,
        urls: options.webhook?.urls || [],
        timeout: options.webhook?.timeout || 10000,
        retries: options.webhook?.retries || 3,
      },
      push: {
        enabled: options.push?.enabled || false,
        service: options.push?.service || 'firebase', // firebase, apns, fcm
        credentials: options.push?.credentials || {},
      },
      storage: {
        enabled: options.storage?.enabled !== false,
        maxNotifications: options.storage?.maxNotifications || 1000,
        retentionDays: options.storage?.retentionDays || 30,
      },
      ...options,
    };

    this.notifications = [];
    this.templates = new Map();
    this.channels = new Map();
    this.subscribers = new Map();
    this.queue = [];
    this.processing = false;

    this.initializeNotificationSystem();
  }

  /**
   * Initialize notification system
   * @private
   */
  initializeNotificationSystem() {
    try {
      // Setup notification channels
      this.setupChannels();

      // Load notification templates
      this.loadTemplates();

      // Setup periodic cleanup
      this.setupCleanup();

      // Start processing queue
      this.startQueueProcessor();

      this.logger.info('Notification system initialized');
    } catch (error) {
      this.logger.error('Failed to initialize notification system:', error);
      throw error;
    }
  }

  /**
   * Setup notification channels
   * @private
   */
  setupChannels() {
    // Desktop notification channel
    this.channels.set('desktop', {
      name: 'Desktop',
      enabled: this.config.desktop.enabled,
      send: this.sendDesktopNotification.bind(this),
    });

    // Email notification channel
    this.channels.set('email', {
      name: 'Email',
      enabled: this.config.email.enabled,
      send: this.sendEmailNotification.bind(this),
    });

    // Webhook notification channel
    this.channels.set('webhook', {
      name: 'Webhook',
      enabled: this.config.webhook.enabled,
      send: this.sendWebhookNotification.bind(this),
    });

    // Push notification channel
    this.channels.set('push', {
      name: 'Push',
      enabled: this.config.push.enabled,
      send: this.sendPushNotification.bind(this),
    });

    // In-app notification channel
    this.channels.set('inapp', {
      name: 'In-App',
      enabled: true,
      send: this.sendInAppNotification.bind(this),
    });
  }

  /**
   * Load notification templates
   * @private
   */
  loadTemplates() {
    // Default templates
    this.templates.set('info', {
      title: 'Information',
      body: '{message}',
      icon: 'info',
      priority: 'normal',
      channels: ['desktop', 'inapp'],
    });

    this.templates.set('warning', {
      title: 'Warning',
      body: '{message}',
      icon: 'warning',
      priority: 'high',
      channels: ['desktop', 'inapp', 'email'],
    });

    this.templates.set('error', {
      title: 'Error',
      body: 'An error occurred: {message}',
      icon: 'error',
      priority: 'urgent',
      channels: ['desktop', 'inapp', 'email', 'webhook'],
    });

    this.templates.set('success', {
      title: 'Success',
      body: '{message}',
      icon: 'success',
      priority: 'normal',
      channels: ['desktop', 'inapp'],
    });

    this.templates.set('system', {
      title: 'System Notification',
      body: '{message}',
      icon: 'system',
      priority: 'high',
      channels: ['desktop', 'inapp', 'email'],
    });

    this.templates.set('security', {
      title: 'Security Alert',
      body: 'Security event: {message}',
      icon: 'security',
      priority: 'urgent',
      channels: ['desktop', 'inapp', 'email', 'webhook', 'push'],
    });

    // Load custom templates from file if exists
    this.loadCustomTemplates();
  }

  /**
   * Load custom templates from file
   * @private
   */
  loadCustomTemplates() {
    try {
      const templatesPath = path.join(process.cwd(), 'config', 'notification-templates.json');

      if (fs.existsSync(templatesPath)) {
        const customTemplates = JSON.parse(fs.readFileSync(templatesPath, 'utf8'));

        for (const [name, template] of Object.entries(customTemplates)) {
          this.templates.set(name, template);
        }

        this.logger.info('Custom notification templates loaded');
      }
    } catch (error) {
      this.logger.warn('Failed to load custom templates:', error.message);
    }
  }

  /**
   * Setup periodic cleanup
   * @private
   */
  setupCleanup() {
    // Cleanup old notifications every hour
    setInterval(() => {
      this.cleanupOldNotifications();
    }, 3600000); // 1 hour
  }

  /**
   * Start queue processor
   * @private
   */
  startQueueProcessor() {
    setInterval(async () => {
      if (!this.processing && this.queue.length > 0) {
        await this.processQueue();
      }
    }, 1000); // Process every second
  }

  /**
   * Send notification
   * @param {Object} notification - Notification data
   * @returns {Promise<Object>} Notification result
   */
  async send(notification) {
    try {
      if (!this.config.enabled) {
        this.logger.debug('Notification system disabled');
        return { success: false, reason: 'disabled' };
      }

      // Normalize notification
      const normalizedNotification = this.normalizeNotification(notification);

      // Validate notification
      this.validateNotification(normalizedNotification);

      // Apply template if specified
      if (normalizedNotification.template) {
        this.applyTemplate(normalizedNotification);
      }

      // Add to queue
      this.queue.push(normalizedNotification);

      this.logger.debug(`Notification queued: ${normalizedNotification.title}`);

      return {
        success: true,
        id: normalizedNotification.id,
        queued: true,
      };
    } catch (error) {
      this.logger.error('Failed to send notification:', error);
      throw error;
    }
  }

  /**
   * Normalize notification data
   * @private
   */
  normalizeNotification(notification) {
    return {
      id: notification.id || this.generateId(),
      title: notification.title || 'Notification',
      body: notification.body || notification.message || '',
      icon: notification.icon || 'default',
      priority: notification.priority || 'normal',
      channels: notification.channels || ['inapp'],
      template: notification.template || null,
      data: notification.data || {},
      recipients: notification.recipients || [],
      scheduledAt: notification.scheduledAt || null,
      expiresAt: notification.expiresAt || null,
      createdAt: Date.now(),
      ...notification,
    };
  }

  /**
   * Validate notification
   * @private
   */
  validateNotification(notification) {
    if (!notification.title && !notification.body) {
      throw new Error('Notification must have title or body');
    }

    if (!Array.isArray(notification.channels)) {
      throw new Error('Notification channels must be an array');
    }

    const validPriorities = ['low', 'normal', 'high', 'urgent'];
    if (!validPriorities.includes(notification.priority)) {
      throw new Error(`Invalid priority: ${notification.priority}`);
    }
  }

  /**
   * Apply template to notification
   * @private
   */
  applyTemplate(notification) {
    const template = this.templates.get(notification.template);
    if (!template) {
      this.logger.warn(`Template not found: ${notification.template}`);
      return;
    }

    // Apply template properties
    notification.title =
      notification.title || this.interpolateTemplate(template.title, notification.data);
    notification.body =
      notification.body || this.interpolateTemplate(template.body, notification.data);
    notification.icon = notification.icon || template.icon;
    notification.priority = notification.priority || template.priority;
    notification.channels =
      notification.channels.length > 0 ? notification.channels : template.channels;
  }

  /**
   * Interpolate template with data
   * @private
   */
  interpolateTemplate(template, data) {
    let result = template;

    for (const [key, value] of Object.entries(data)) {
      const placeholder = `{${key}}`;
      result = result.replace(new RegExp(placeholder, 'g'), value);
    }

    return result;
  }

  /**
   * Process notification queue
   * @private
   */
  async processQueue() {
    if (this.processing || this.queue.length === 0) {
      return;
    }

    this.processing = true;

    try {
      while (this.queue.length > 0) {
        const notification = this.queue.shift();

        // Check if notification is scheduled for later
        if (notification.scheduledAt && notification.scheduledAt > Date.now()) {
          // Put back in queue
          this.queue.push(notification);
          continue;
        }

        // Check if notification has expired
        if (notification.expiresAt && notification.expiresAt < Date.now()) {
          this.logger.debug(`Notification expired: ${notification.id}`);
          continue;
        }

        await this.processNotification(notification);
      }
    } catch (error) {
      this.logger.error('Error processing notification queue:', error);
    } finally {
      this.processing = false;
    }
  }

  /**
   * Process individual notification
   * @private
   */
  async processNotification(notification) {
    try {
      this.logger.debug(`Processing notification: ${notification.id}`);

      const results = [];

      // Send through each channel
      for (const channelName of notification.channels) {
        const channel = this.channels.get(channelName);

        if (!channel) {
          this.logger.warn(`Unknown channel: ${channelName}`);
          continue;
        }

        if (!channel.enabled) {
          this.logger.debug(`Channel disabled: ${channelName}`);
          continue;
        }

        try {
          const result = await channel.send(notification);
          results.push({
            channel: channelName,
            success: true,
            result,
          });
        } catch (error) {
          this.logger.error(`Failed to send via ${channelName}:`, error);
          results.push({
            channel: channelName,
            success: false,
            error: error.message,
          });
        }
      }

      // Store notification if storage is enabled
      if (this.config.storage.enabled) {
        this.storeNotification(notification, results);
      }

      // Emit event
      this.emit('notification-sent', {
        notification,
        results,
      });

      this.logger.debug(`Notification processed: ${notification.id}`);
    } catch (error) {
      this.logger.error(`Failed to process notification ${notification.id}:`, error);
    }
  }

  /**
   * Send desktop notification
   * @private
   */
  async sendDesktopNotification(notification) {
    // In a real implementation, you would use electron's Notification API
    // or a library like node-notifier
    this.logger.info(`Desktop notification: ${notification.title}`);

    return {
      sent: true,
      timestamp: Date.now(),
    };
  }

  /**
   * Send email notification
   * @private
   */
  async sendEmailNotification(notification) {
    // In a real implementation, you would use nodemailer or similar
    this.logger.info(`Email notification: ${notification.title}`);

    if (notification.recipients.length === 0) {
      throw new Error('No email recipients specified');
    }

    return {
      sent: true,
      recipients: notification.recipients,
      timestamp: Date.now(),
    };
  }

  /**
   * Send webhook notification
   * @private
   */
  async sendWebhookNotification(notification) {
    // In a real implementation, you would make HTTP requests to webhook URLs
    this.logger.info(`Webhook notification: ${notification.title}`);

    const results = [];

    for (const url of this.config.webhook.urls) {
      try {
        // Mock webhook call
        results.push({
          url,
          status: 200,
          timestamp: Date.now(),
        });
      } catch (error) {
        results.push({
          url,
          error: error.message,
          timestamp: Date.now(),
        });
      }
    }

    return {
      sent: true,
      results,
      timestamp: Date.now(),
    };
  }

  /**
   * Send push notification
   * @private
   */
  async sendPushNotification(notification) {
    // In a real implementation, you would use Firebase FCM, Apple APNS, etc.
    this.logger.info(`Push notification: ${notification.title}`);

    return {
      sent: true,
      service: this.config.push.service,
      timestamp: Date.now(),
    };
  }

  /**
   * Send in-app notification
   * @private
   */
  async sendInAppNotification(notification) {
    // Emit event for in-app notifications
    this.emit('inapp-notification', notification);

    return {
      sent: true,
      timestamp: Date.now(),
    };
  }

  /**
   * Store notification
   * @private
   */
  storeNotification(notification, results) {
    const storedNotification = {
      ...notification,
      results,
      processedAt: Date.now(),
    };

    this.notifications.push(storedNotification);

    // Limit stored notifications
    if (this.notifications.length > this.config.storage.maxNotifications) {
      this.notifications.shift();
    }
  }

  /**
   * Subscribe to notifications
   * @param {string} type - Notification type
   * @param {Function} callback - Callback function
   * @returns {Function} Unsubscribe function
   */
  subscribe(type, callback) {
    if (!this.subscribers.has(type)) {
      this.subscribers.set(type, new Set());
    }

    this.subscribers.get(type).add(callback);

    this.logger.debug(`Subscribed to notifications: ${type}`);

    // Return unsubscribe function
    return () => {
      this.subscribers.get(type)?.delete(callback);
    };
  }

  /**
   * Notify subscribers
   * @param {string} type - Notification type
   * @param {Object} data - Notification data
   */
  notifySubscribers(type, data) {
    const subscribers = this.subscribers.get(type);

    if (subscribers) {
      for (const callback of subscribers) {
        try {
          callback(data);
        } catch (error) {
          this.logger.error('Subscriber callback error:', error);
        }
      }
    }
  }

  /**
   * Get notifications
   * @param {Object} options - Query options
   * @returns {Array} Notifications
   */
  getNotifications(options = {}) {
    let notifications = [...this.notifications];

    // Filter by type
    if (options.type) {
      notifications = notifications.filter((n) => n.template === options.type);
    }

    // Filter by priority
    if (options.priority) {
      notifications = notifications.filter((n) => n.priority === options.priority);
    }

    // Filter by date range
    if (options.from) {
      notifications = notifications.filter((n) => n.createdAt >= options.from);
    }

    if (options.to) {
      notifications = notifications.filter((n) => n.createdAt <= options.to);
    }

    // Sort by creation date (newest first)
    notifications.sort((a, b) => b.createdAt - a.createdAt);

    // Limit results
    if (options.limit) {
      notifications = notifications.slice(0, options.limit);
    }

    return notifications;
  }

  /**
   * Clear notifications
   * @param {Object} options - Clear options
   */
  clearNotifications(options = {}) {
    if (options.all) {
      this.notifications.length = 0;
    } else if (options.before) {
      this.notifications = this.notifications.filter((n) => n.createdAt >= options.before);
    } else if (options.type) {
      this.notifications = this.notifications.filter((n) => n.template !== options.type);
    }

    this.logger.info('Notifications cleared');
  }

  /**
   * Cleanup old notifications
   * @private
   */
  cleanupOldNotifications() {
    const cutoffTime = Date.now() - this.config.storage.retentionDays * 24 * 60 * 60 * 1000;
    const initialCount = this.notifications.length;

    this.notifications = this.notifications.filter((n) => n.createdAt >= cutoffTime);

    const removedCount = initialCount - this.notifications.length;
    if (removedCount > 0) {
      this.logger.info(`Cleaned up ${removedCount} old notifications`);
    }
  }

  /**
   * Generate unique ID
   * @private
   */
  generateId() {
    return `notif_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Add custom template
   * @param {string} name - Template name
   * @param {Object} template - Template definition
   */
  addTemplate(name, template) {
    this.templates.set(name, template);
    this.logger.info(`Template added: ${name}`);
  }

  /**
   * Remove template
   * @param {string} name - Template name
   */
  removeTemplate(name) {
    this.templates.delete(name);
    this.logger.info(`Template removed: ${name}`);
  }

  /**
   * Get templates
   * @returns {Array} Templates
   */
  getTemplates() {
    return Array.from(this.templates.entries()).map(([name, template]) => ({
      name,
      ...template,
    }));
  }

  /**
   * Enable/disable channel
   * @param {string} channelName - Channel name
   * @param {boolean} enabled - Enable/disable
   */
  setChannelEnabled(channelName, enabled) {
    const channel = this.channels.get(channelName);
    if (channel) {
      channel.enabled = enabled;
      this.logger.info(`Channel ${channelName} ${enabled ? 'enabled' : 'disabled'}`);
    }
  }

  /**
   * Get notification statistics
   * @returns {Object} Statistics
   */
  getStatistics() {
    const stats = {
      total: this.notifications.length,
      queued: this.queue.length,
      channels: {},
      priorities: {},
      templates: {},
    };

    // Channel statistics
    for (const [name, channel] of this.channels) {
      stats.channels[name] = {
        enabled: channel.enabled,
        sent: this.notifications.filter((n) =>
          n.results?.some((r) => r.channel === name && r.success),
        ).length,
      };
    }

    // Priority statistics
    for (const notification of this.notifications) {
      stats.priorities[notification.priority] = (stats.priorities[notification.priority] || 0) + 1;
    }

    // Template statistics
    for (const notification of this.notifications) {
      if (notification.template) {
        stats.templates[notification.template] = (stats.templates[notification.template] || 0) + 1;
      }
    }

    return stats;
  }

  /**
   * Cleanup notification system
   */
  cleanup() {
    this.notifications.length = 0;
    this.queue.length = 0;
    this.templates.clear();
    this.channels.clear();
    this.subscribers.clear();
    this.processing = false;

    this.logger.info('Notification system cleaned up');
  }
}

module.exports = NotificationSystem;
