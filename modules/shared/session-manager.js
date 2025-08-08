// modules/shared/session-manager.js

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const { Logger } = require('./logger');
const SecurityUtils = require('./security-utils');

class SessionManager extends EventEmitter {
  constructor(options = {}) {
    super();

    this.logger = new Logger('SessionManager');
    this.security = new SecurityUtils();

    this.config = {
      enabled: options.enabled !== false,
      sessionTimeout: options.sessionTimeout || 3600000, // 1 hour
      maxSessions: options.maxSessions || 100,
      cleanupInterval: options.cleanupInterval || 300000, // 5 minutes
      persistSessions: options.persistSessions !== false,
      sessionDir: options.sessionDir || path.join(process.cwd(), 'sessions'),
      encryption: {
        enabled: options.encryption?.enabled !== false,
        algorithm: options.encryption?.algorithm || 'aes-256-gcm',
        key: options.encryption?.key || null,
      },
      security: {
        requireSecureContext: options.security?.requireSecureContext || false,
        ipValidation: options.security?.ipValidation !== false,
        userAgentValidation: options.security?.userAgentValidation !== false,
        maxLoginAttempts: options.security?.maxLoginAttempts || 5,
        lockoutDuration: options.security?.lockoutDuration || 900000, // 15 minutes
        sessionRotation: options.security?.sessionRotation !== false,
        rotationInterval: options.security?.rotationInterval || 1800000, // 30 minutes
      },
      cookies: {
        name: options.cookies?.name || 'kadede_session',
        httpOnly: options.cookies?.httpOnly !== false,
        secure: options.cookies?.secure || false,
        sameSite: options.cookies?.sameSite || 'strict',
        domain: options.cookies?.domain || null,
        path: options.cookies?.path || '/',
      },
      ...options,
    };

    this.sessions = new Map();
    this.loginAttempts = new Map();
    this.lockedAccounts = new Map();
    this.activeUsers = new Map();
    this.sessionStats = {
      created: 0,
      destroyed: 0,
      expired: 0,
      rotated: 0,
      loginAttempts: 0,
      failedLogins: 0,
      successfulLogins: 0,
    };

    this.initializeSessionManager();
  }

  /**
   * Initialize session manager
   * @private
   */
  initializeSessionManager() {
    try {
      // Generate encryption key if not provided
      if (this.config.encryption.enabled && !this.config.encryption.key) {
        this.config.encryption.key = this.generateEncryptionKey();
      }

      // Create session directory if needed
      if (this.config.persistSessions && !fs.existsSync(this.config.sessionDir)) {
        fs.mkdirSync(this.config.sessionDir, { recursive: true });
      }

      // Load persisted sessions
      if (this.config.persistSessions) {
        this.loadPersistedSessions();
      }

      // Setup cleanup interval
      this.setupCleanup();

      // Setup session rotation
      if (this.config.security.sessionRotation) {
        this.setupSessionRotation();
      }

      this.logger.info('Session manager initialized');
    } catch (error) {
      this.logger.error('Failed to initialize session manager:', error);
      throw error;
    }
  }

  /**
   * Load persisted sessions
   * @private
   */
  loadPersistedSessions() {
    try {
      const sessionFiles = fs
        .readdirSync(this.config.sessionDir)
        .filter((file) => file.endsWith('.session'));

      for (const file of sessionFiles) {
        try {
          const sessionPath = path.join(this.config.sessionDir, file);
          const sessionData = this.loadSessionFile(sessionPath);

          // Check if session has expired
          if (sessionData.expiresAt && sessionData.expiresAt < Date.now()) {
            fs.unlinkSync(sessionPath);
            continue;
          }

          this.sessions.set(sessionData.id, sessionData);
          this.activeUsers.set(sessionData.userId, sessionData.id);
        } catch (error) {
          this.logger.warn(`Failed to load session file ${file}:`, error.message);
        }
      }

      this.logger.info(`Loaded ${this.sessions.size} persisted sessions`);
    } catch (error) {
      this.logger.warn('Failed to load persisted sessions:', error.message);
    }
  }

  /**
   * Load session file
   * @private
   */
  loadSessionFile(filePath) {
    let data = fs.readFileSync(filePath);

    if (this.config.encryption.enabled) {
      data = this.decrypt(data);
    }

    return JSON.parse(data.toString());
  }

  /**
   * Setup cleanup interval
   * @private
   */
  setupCleanup() {
    setInterval(() => {
      this.cleanupExpiredSessions();
      this.cleanupLoginAttempts();
      this.cleanupLockedAccounts();
    }, this.config.cleanupInterval);
  }

  /**
   * Setup session rotation
   * @private
   */
  setupSessionRotation() {
    setInterval(() => {
      this.rotateActiveSessions();
    }, this.config.security.rotationInterval);
  }

  /**
   * Create new session
   * @param {string} userId - User ID
   * @param {Object} userData - User data
   * @param {Object} context - Session context (IP, user agent, etc.)
   * @returns {Object} Session data
   */
  createSession(userId, userData = {}, context = {}) {
    try {
      if (!this.config.enabled) {
        throw new Error('Session manager is disabled');
      }

      // Check if user is locked out
      if (this.isAccountLocked(userId)) {
        throw new Error('Account is temporarily locked due to too many failed login attempts');
      }

      // Destroy existing session for user if exists
      const existingSessionId = this.activeUsers.get(userId);
      if (existingSessionId) {
        this.destroySession(existingSessionId);
      }

      // Check session limit
      if (this.sessions.size >= this.config.maxSessions) {
        this.evictOldestSession();
      }

      const sessionId = this.generateSessionId();
      const now = Date.now();

      const session = {
        id: sessionId,
        userId,
        userData,
        createdAt: now,
        lastAccessedAt: now,
        expiresAt: now + this.config.sessionTimeout,
        context: {
          ip: context.ip || null,
          userAgent: context.userAgent || null,
          ...context,
        },
        isActive: true,
        rotationCount: 0,
      };

      this.sessions.set(sessionId, session);
      this.activeUsers.set(userId, sessionId);

      // Persist session if enabled
      if (this.config.persistSessions) {
        this.persistSession(session);
      }

      // Clear failed login attempts
      this.loginAttempts.delete(userId);

      this.sessionStats.created++;
      this.sessionStats.successfulLogins++;

      this.emit('session-created', {
        sessionId,
        userId,
        context,
      });

      this.logger.info(`Session created for user ${userId}: ${sessionId}`);

      return {
        sessionId,
        expiresAt: session.expiresAt,
        cookie: this.generateSessionCookie(sessionId),
      };
    } catch (error) {
      this.logger.error(`Failed to create session for user ${userId}:`, error);
      throw error;
    }
  }

  /**
   * Validate session
   * @param {string} sessionId - Session ID
   * @param {Object} context - Validation context
   * @returns {Object|null} Session data or null if invalid
   */
  validateSession(sessionId, context = {}) {
    try {
      if (!this.config.enabled || !sessionId) {
        return null;
      }

      const session = this.sessions.get(sessionId);
      if (!session) {
        return null;
      }

      // Check if session has expired
      if (session.expiresAt && session.expiresAt < Date.now()) {
        this.destroySession(sessionId);
        this.sessionStats.expired++;
        return null;
      }

      // Validate IP if enabled
      if (this.config.security.ipValidation && context.ip) {
        if (session.context.ip && session.context.ip !== context.ip) {
          this.logger.warn(
            `IP mismatch for session ${sessionId}: ${session.context.ip} vs ${context.ip}`,
          );
          this.destroySession(sessionId);
          return null;
        }
      }

      // Validate user agent if enabled
      if (this.config.security.userAgentValidation && context.userAgent) {
        if (session.context.userAgent && session.context.userAgent !== context.userAgent) {
          this.logger.warn(`User agent mismatch for session ${sessionId}`);
          this.destroySession(sessionId);
          return null;
        }
      }

      // Update last accessed time
      session.lastAccessedAt = Date.now();
      session.expiresAt = Date.now() + this.config.sessionTimeout;

      // Update context if provided
      if (context.ip) session.context.ip = context.ip;
      if (context.userAgent) session.context.userAgent = context.userAgent;

      // Persist updated session
      if (this.config.persistSessions) {
        this.persistSession(session);
      }

      this.emit('session-accessed', {
        sessionId,
        userId: session.userId,
        context,
      });

      return {
        sessionId: session.id,
        userId: session.userId,
        userData: session.userData,
        createdAt: session.createdAt,
        lastAccessedAt: session.lastAccessedAt,
        expiresAt: session.expiresAt,
      };
    } catch (error) {
      this.logger.error(`Session validation error for ${sessionId}:`, error);
      return null;
    }
  }

  /**
   * Destroy session
   * @param {string} sessionId - Session ID
   * @returns {boolean} Success status
   */
  destroySession(sessionId) {
    try {
      const session = this.sessions.get(sessionId);
      if (!session) {
        return false;
      }

      // Remove from active users
      this.activeUsers.delete(session.userId);

      // Remove session
      this.sessions.delete(sessionId);

      // Remove persisted session file
      if (this.config.persistSessions) {
        this.removePersistedSession(sessionId);
      }

      this.sessionStats.destroyed++;

      this.emit('session-destroyed', {
        sessionId,
        userId: session.userId,
      });

      this.logger.info(`Session destroyed: ${sessionId}`);

      return true;
    } catch (error) {
      this.logger.error(`Failed to destroy session ${sessionId}:`, error);
      return false;
    }
  }

  /**
   * Destroy all sessions for user
   * @param {string} userId - User ID
   * @returns {number} Number of sessions destroyed
   */
  destroyUserSessions(userId) {
    let destroyedCount = 0;

    for (const [sessionId, session] of this.sessions.entries()) {
      if (session.userId === userId) {
        if (this.destroySession(sessionId)) {
          destroyedCount++;
        }
      }
    }

    this.logger.info(`Destroyed ${destroyedCount} sessions for user ${userId}`);
    return destroyedCount;
  }

  /**
   * Record failed login attempt
   * @param {string} userId - User ID
   * @param {Object} context - Login context
   */
  recordFailedLogin(userId, context = {}) {
    const attempts = this.loginAttempts.get(userId) || {
      count: 0,
      lastAttempt: 0,
      contexts: [],
    };

    attempts.count++;
    attempts.lastAttempt = Date.now();
    attempts.contexts.push({
      timestamp: Date.now(),
      ip: context.ip,
      userAgent: context.userAgent,
    });

    // Keep only recent contexts
    if (attempts.contexts.length > 10) {
      attempts.contexts = attempts.contexts.slice(-10);
    }

    this.loginAttempts.set(userId, attempts);
    this.sessionStats.failedLogins++;
    this.sessionStats.loginAttempts++;

    // Lock account if too many attempts
    if (attempts.count >= this.config.security.maxLoginAttempts) {
      this.lockAccount(userId);
    }

    this.emit('failed-login', {
      userId,
      attempts: attempts.count,
      context,
    });

    this.logger.warn(
      `Failed login attempt for user ${userId} (${attempts.count}/${this.config.security.maxLoginAttempts})`,
    );
  }

  /**
   * Lock account
   * @private
   */
  lockAccount(userId) {
    const lockUntil = Date.now() + this.config.security.lockoutDuration;
    this.lockedAccounts.set(userId, lockUntil);

    // Destroy all existing sessions for the user
    this.destroyUserSessions(userId);

    this.emit('account-locked', {
      userId,
      lockUntil,
    });

    this.logger.warn(
      `Account locked for user ${userId} until ${new Date(lockUntil).toISOString()}`,
    );
  }

  /**
   * Check if account is locked
   * @param {string} userId - User ID
   * @returns {boolean} Lock status
   */
  isAccountLocked(userId) {
    const lockUntil = this.lockedAccounts.get(userId);

    if (!lockUntil) {
      return false;
    }

    if (lockUntil < Date.now()) {
      this.lockedAccounts.delete(userId);
      return false;
    }

    return true;
  }

  /**
   * Unlock account
   * @param {string} userId - User ID
   */
  unlockAccount(userId) {
    this.lockedAccounts.delete(userId);
    this.loginAttempts.delete(userId);

    this.emit('account-unlocked', { userId });
    this.logger.info(`Account unlocked for user ${userId}`);
  }

  /**
   * Rotate session
   * @param {string} sessionId - Session ID
   * @returns {Object|null} New session data
   */
  rotateSession(sessionId) {
    try {
      const session = this.sessions.get(sessionId);
      if (!session) {
        return null;
      }

      // Create new session ID
      const newSessionId = this.generateSessionId();

      // Update session
      session.id = newSessionId;
      session.rotationCount++;
      session.lastAccessedAt = Date.now();
      session.expiresAt = Date.now() + this.config.sessionTimeout;

      // Remove old session and add new one
      this.sessions.delete(sessionId);
      this.sessions.set(newSessionId, session);

      // Update active users mapping
      this.activeUsers.set(session.userId, newSessionId);

      // Remove old persisted session and persist new one
      if (this.config.persistSessions) {
        this.removePersistedSession(sessionId);
        this.persistSession(session);
      }

      this.sessionStats.rotated++;

      this.emit('session-rotated', {
        oldSessionId: sessionId,
        newSessionId,
        userId: session.userId,
      });

      this.logger.debug(`Session rotated: ${sessionId} -> ${newSessionId}`);

      return {
        sessionId: newSessionId,
        expiresAt: session.expiresAt,
        cookie: this.generateSessionCookie(newSessionId),
      };
    } catch (error) {
      this.logger.error(`Failed to rotate session ${sessionId}:`, error);
      return null;
    }
  }

  /**
   * Rotate active sessions
   * @private
   */
  rotateActiveSessions() {
    const now = Date.now();
    const rotationThreshold = now - this.config.security.rotationInterval;

    for (const [sessionId, session] of this.sessions.entries()) {
      if (session.lastAccessedAt < rotationThreshold) {
        this.rotateSession(sessionId);
      }
    }
  }

  /**
   * Get active sessions
   * @param {string} userId - User ID (optional)
   * @returns {Array} Active sessions
   */
  getActiveSessions(userId = null) {
    const sessions = [];

    for (const [sessionId, session] of this.sessions.entries()) {
      if (!userId || session.userId === userId) {
        sessions.push({
          sessionId: session.id,
          userId: session.userId,
          createdAt: session.createdAt,
          lastAccessedAt: session.lastAccessedAt,
          expiresAt: session.expiresAt,
          context: session.context,
          rotationCount: session.rotationCount,
        });
      }
    }

    return sessions.sort((a, b) => b.lastAccessedAt - a.lastAccessedAt);
  }

  /**
   * Cleanup expired sessions
   * @private
   */
  cleanupExpiredSessions() {
    const now = Date.now();
    const expiredSessions = [];

    for (const [sessionId, session] of this.sessions.entries()) {
      if (session.expiresAt && session.expiresAt < now) {
        expiredSessions.push(sessionId);
      }
    }

    for (const sessionId of expiredSessions) {
      this.destroySession(sessionId);
      this.sessionStats.expired++;
    }

    if (expiredSessions.length > 0) {
      this.logger.debug(`Cleaned up ${expiredSessions.length} expired sessions`);
    }
  }

  /**
   * Cleanup login attempts
   * @private
   */
  cleanupLoginAttempts() {
    const cutoffTime = Date.now() - 24 * 60 * 60 * 1000; // 24 hours

    for (const [userId, attempts] of this.loginAttempts.entries()) {
      if (attempts.lastAttempt < cutoffTime) {
        this.loginAttempts.delete(userId);
      }
    }
  }

  /**
   * Cleanup locked accounts
   * @private
   */
  cleanupLockedAccounts() {
    const now = Date.now();

    for (const [userId, lockUntil] of this.lockedAccounts.entries()) {
      if (lockUntil < now) {
        this.lockedAccounts.delete(userId);
      }
    }
  }

  /**
   * Evict oldest session
   * @private
   */
  evictOldestSession() {
    let oldestSession = null;
    let oldestTime = Date.now();

    for (const [sessionId, session] of this.sessions.entries()) {
      if (session.lastAccessedAt < oldestTime) {
        oldestTime = session.lastAccessedAt;
        oldestSession = sessionId;
      }
    }

    if (oldestSession) {
      this.destroySession(oldestSession);
      this.logger.debug(`Evicted oldest session: ${oldestSession}`);
    }
  }

  /**
   * Generate session ID
   * @private
   */
  generateSessionId() {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Generate session cookie
   * @private
   */
  generateSessionCookie(sessionId) {
    const cookieOptions = [];

    if (this.config.cookies.httpOnly) {
      cookieOptions.push('HttpOnly');
    }

    if (this.config.cookies.secure) {
      cookieOptions.push('Secure');
    }

    if (this.config.cookies.sameSite) {
      cookieOptions.push(`SameSite=${this.config.cookies.sameSite}`);
    }

    if (this.config.cookies.domain) {
      cookieOptions.push(`Domain=${this.config.cookies.domain}`);
    }

    if (this.config.cookies.path) {
      cookieOptions.push(`Path=${this.config.cookies.path}`);
    }

    const session = this.sessions.get(sessionId);
    if (session && session.expiresAt) {
      const expires = new Date(session.expiresAt).toUTCString();
      cookieOptions.push(`Expires=${expires}`);
    }

    return `${this.config.cookies.name}=${sessionId}; ${cookieOptions.join('; ')}`;
  }

  /**
   * Persist session to disk
   * @private
   */
  persistSession(session) {
    try {
      const sessionPath = path.join(this.config.sessionDir, `${session.id}.session`);
      let data = Buffer.from(JSON.stringify(session));

      if (this.config.encryption.enabled) {
        data = this.encrypt(data);
      }

      fs.writeFileSync(sessionPath, data);
    } catch (error) {
      this.logger.warn(`Failed to persist session ${session.id}:`, error.message);
    }
  }

  /**
   * Remove persisted session
   * @private
   */
  removePersistedSession(sessionId) {
    try {
      const sessionPath = path.join(this.config.sessionDir, `${sessionId}.session`);

      if (fs.existsSync(sessionPath)) {
        fs.unlinkSync(sessionPath);
      }
    } catch (error) {
      this.logger.warn(`Failed to remove persisted session ${sessionId}:`, error.message);
    }
  }

  /**
   * Encrypt data
   * @private
   */
  encrypt(data) {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipher(
      this.config.encryption.algorithm,
      this.config.encryption.key,
    );

    let encrypted = cipher.update(data);
    encrypted = Buffer.concat([encrypted, cipher.final()]);

    const authTag = cipher.getAuthTag();

    return Buffer.concat([iv, authTag, encrypted]);
  }

  /**
   * Decrypt data
   * @private
   */
  decrypt(data) {
    const iv = data.slice(0, 16);
    const authTag = data.slice(16, 32);
    const encrypted = data.slice(32);

    const decipher = crypto.createDecipher(
      this.config.encryption.algorithm,
      this.config.encryption.key,
    );
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encrypted);
    decrypted = Buffer.concat([decrypted, decipher.final()]);

    return decrypted;
  }

  /**
   * Generate encryption key
   * @private
   */
  generateEncryptionKey() {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Get session statistics
   * @returns {Object} Session statistics
   */
  getStatistics() {
    return {
      ...this.sessionStats,
      activeSessions: this.sessions.size,
      activeUsers: this.activeUsers.size,
      loginAttempts: this.loginAttempts.size,
      lockedAccounts: this.lockedAccounts.size,
      successRate:
        this.sessionStats.loginAttempts > 0
          ? ((this.sessionStats.successfulLogins / this.sessionStats.loginAttempts) * 100).toFixed(
              2,
            ) + '%'
          : '0%',
    };
  }

  /**
   * Get session manager configuration
   * @returns {Object} Configuration
   */
  getConfig() {
    return { ...this.config };
  }

  /**
   * Update session manager configuration
   * @param {Object} newConfig - New configuration
   */
  updateConfig(newConfig) {
    this.config = { ...this.config, ...newConfig };
    this.emit('config-updated', this.config);
    this.logger.info('Session manager configuration updated');
  }

  /**
   * Clear all sessions
   */
  clearAllSessions() {
    const sessionCount = this.sessions.size;

    // Clear in-memory data
    this.sessions.clear();
    this.activeUsers.clear();
    this.loginAttempts.clear();
    this.lockedAccounts.clear();

    // Clear persisted sessions
    if (this.config.persistSessions) {
      try {
        const sessionFiles = fs
          .readdirSync(this.config.sessionDir)
          .filter((file) => file.endsWith('.session'));

        for (const file of sessionFiles) {
          fs.unlinkSync(path.join(this.config.sessionDir, file));
        }
      } catch (error) {
        this.logger.warn('Failed to clear persisted sessions:', error.message);
      }
    }

    this.emit('all-sessions-cleared', { count: sessionCount });
    this.logger.info(`Cleared all ${sessionCount} sessions`);
  }

  /**
   * Cleanup session manager
   */
  cleanup() {
    this.clearAllSessions();
    this.removeAllListeners();
    this.logger.info('Session manager cleaned up');
  }
}

module.exports = SessionManager;
