// modules/shared/security-utils.js

const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { Logger } = require('./logger');

class SecurityUtils {
  constructor() {
    this.logger = new Logger('SecurityUtils');
    this.encryptionKey = null;
    this.initializeEncryption();
  }

  /**
   * Initialize encryption key
   * @private
   */
  initializeEncryption() {
    try {
      // Generate or load encryption key
      const keyPath = path.join(
        process.env.APPDATA || process.env.HOME,
        '.kadede-toolkit',
        'security.key',
      );

      if (fs.existsSync(keyPath)) {
        this.encryptionKey = fs.readFileSync(keyPath);
      } else {
        // Generate new key
        this.encryptionKey = crypto.randomBytes(32);

        // Ensure directory exists
        const keyDir = path.dirname(keyPath);
        if (!fs.existsSync(keyDir)) {
          fs.mkdirSync(keyDir, { recursive: true });
        }

        // Save key securely
        fs.writeFileSync(keyPath, this.encryptionKey, { mode: 0o600 });
        this.logger.info('Generated new encryption key');
      }
    } catch (error) {
      this.logger.error('Failed to initialize encryption:', error);
      // Fallback to session-only key
      this.encryptionKey = crypto.randomBytes(32);
    }
  }

  /**
   * Encrypt sensitive data
   * @param {string} text - Text to encrypt
   * @returns {string} Encrypted text with IV
   */
  encrypt(text) {
    try {
      if (!text || typeof text !== 'string') {
        throw new Error('Invalid input for encryption');
      }

      const iv = crypto.randomBytes(16);
      const cipher = crypto.createCipher('aes-256-cbc', this.encryptionKey);
      cipher.setAutoPadding(true);

      let encrypted = cipher.update(text, 'utf8', 'hex');
      encrypted += cipher.final('hex');

      // Combine IV and encrypted data
      return iv.toString('hex') + ':' + encrypted;
    } catch (error) {
      this.logger.error('Encryption failed:', error);
      throw new Error('Failed to encrypt data');
    }
  }

  /**
   * Decrypt sensitive data
   * @param {string} encryptedText - Encrypted text with IV
   * @returns {string} Decrypted text
   */
  decrypt(encryptedText) {
    try {
      if (!encryptedText || typeof encryptedText !== 'string') {
        throw new Error('Invalid input for decryption');
      }

      const parts = encryptedText.split(':');
      if (parts.length !== 2) {
        throw new Error('Invalid encrypted data format');
      }

      const iv = Buffer.from(parts[0], 'hex');
      const encrypted = parts[1];

      const decipher = crypto.createDecipher('aes-256-cbc', this.encryptionKey);
      decipher.setAutoPadding(true);

      let decrypted = decipher.update(encrypted, 'hex', 'utf8');
      decrypted += decipher.final('utf8');

      return decrypted;
    } catch (error) {
      this.logger.error('Decryption failed:', error);
      throw new Error('Failed to decrypt data');
    }
  }

  /**
   * Generate secure hash
   * @param {string} data - Data to hash
   * @param {string} algorithm - Hash algorithm (default: sha256)
   * @returns {string} Hash in hex format
   */
  hash(data, algorithm = 'sha256') {
    try {
      if (!data) {
        throw new Error('No data provided for hashing');
      }

      return crypto.createHash(algorithm).update(data).digest('hex');
    } catch (error) {
      this.logger.error('Hashing failed:', error);
      throw new Error('Failed to generate hash');
    }
  }

  /**
   * Generate secure random string
   * @param {number} length - Length of random string
   * @param {string} charset - Character set to use
   * @returns {string} Random string
   */
  generateRandomString(
    length = 32,
    charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
  ) {
    try {
      const randomBytes = crypto.randomBytes(length);
      let result = '';

      for (let i = 0; i < length; i++) {
        result += charset[randomBytes[i] % charset.length];
      }

      return result;
    } catch (error) {
      this.logger.error('Random string generation failed:', error);
      throw new Error('Failed to generate random string');
    }
  }

  /**
   * Validate file path for security
   * @param {string} filePath - File path to validate
   * @param {string} allowedBasePath - Base path that files must be within
   * @returns {boolean} True if path is safe
   */
  validateFilePath(filePath, allowedBasePath) {
    try {
      if (!filePath || !allowedBasePath) {
        return false;
      }

      // Resolve paths to prevent directory traversal
      const resolvedPath = path.resolve(filePath);
      const resolvedBasePath = path.resolve(allowedBasePath);

      // Check if file is within allowed base path
      const isWithinBasePath = resolvedPath.startsWith(resolvedBasePath);

      // Check for suspicious patterns
      const hasSuspiciousPatterns = /\.\.|\\|\//g.test(
        path.relative(resolvedBasePath, resolvedPath),
      );

      return isWithinBasePath && !hasSuspiciousPatterns;
    } catch (error) {
      this.logger.error('File path validation failed:', error);
      return false;
    }
  }

  /**
   * Sanitize user input
   * @param {string} input - User input to sanitize
   * @param {Object} options - Sanitization options
   * @returns {string} Sanitized input
   */
  sanitizeInput(input, options = {}) {
    try {
      if (!input || typeof input !== 'string') {
        return '';
      }

      const { allowHtml = false, maxLength = 1000, allowedChars = null } = options;

      let sanitized = input;

      // Trim whitespace
      sanitized = sanitized.trim();

      // Limit length
      if (sanitized.length > maxLength) {
        sanitized = sanitized.substring(0, maxLength);
      }

      // Remove HTML if not allowed
      if (!allowHtml) {
        sanitized = sanitized.replace(/<[^>]*>/g, '');
      }

      // Filter allowed characters
      if (allowedChars) {
        const regex = new RegExp(`[^${allowedChars.replace(/[\-\]\\]/g, '\\$&')}]`, 'g');
        sanitized = sanitized.replace(regex, '');
      }

      // Remove null bytes and control characters
      sanitized = sanitized.replace(/[\x00-\x1F\x7F]/g, '');

      return sanitized;
    } catch (error) {
      this.logger.error('Input sanitization failed:', error);
      return '';
    }
  }

  /**
   * Validate URL for security
   * @param {string} url - URL to validate
   * @param {Array} allowedProtocols - Allowed protocols
   * @param {Array} allowedDomains - Allowed domains (optional)
   * @returns {boolean} True if URL is safe
   */
  validateUrl(url, allowedProtocols = ['http:', 'https:'], allowedDomains = null) {
    try {
      if (!url || typeof url !== 'string') {
        return false;
      }

      const urlObj = new URL(url);

      // Check protocol
      if (!allowedProtocols.includes(urlObj.protocol)) {
        return false;
      }

      // Check domain if specified
      if (allowedDomains && !allowedDomains.includes(urlObj.hostname)) {
        return false;
      }

      // Check for suspicious patterns
      const suspiciousPatterns = [/javascript:/i, /data:/i, /vbscript:/i, /file:/i];

      return !suspiciousPatterns.some((pattern) => pattern.test(url));
    } catch (error) {
      this.logger.error('URL validation failed:', error);
      return false;
    }
  }

  /**
   * Create secure session token
   * @param {Object} payload - Token payload
   * @param {number} expiresIn - Expiration time in seconds
   * @returns {string} Secure token
   */
  createSecureToken(payload = {}, expiresIn = 3600) {
    try {
      const tokenData = {
        ...payload,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + expiresIn,
        nonce: this.generateRandomString(16),
      };

      const tokenString = JSON.stringify(tokenData);
      const signature = this.hash(tokenString + this.encryptionKey.toString('hex'));

      return Buffer.from(tokenString + '.' + signature).toString('base64');
    } catch (error) {
      this.logger.error('Token creation failed:', error);
      throw new Error('Failed to create secure token');
    }
  }

  /**
   * Verify secure session token
   * @param {string} token - Token to verify
   * @returns {Object|null} Token payload if valid, null otherwise
   */
  verifySecureToken(token) {
    try {
      if (!token || typeof token !== 'string') {
        return null;
      }

      const decoded = Buffer.from(token, 'base64').toString('utf8');
      const parts = decoded.split('.');

      if (parts.length !== 2) {
        return null;
      }

      const [tokenString, signature] = parts;
      const expectedSignature = this.hash(tokenString + this.encryptionKey.toString('hex'));

      // Verify signature
      if (signature !== expectedSignature) {
        return null;
      }

      const tokenData = JSON.parse(tokenString);

      // Check expiration
      if (tokenData.exp && tokenData.exp < Math.floor(Date.now() / 1000)) {
        return null;
      }

      return tokenData;
    } catch (error) {
      this.logger.error('Token verification failed:', error);
      return null;
    }
  }

  /**
   * Secure file operations
   * @param {string} operation - Operation type (read, write, delete)
   * @param {string} filePath - File path
   * @param {*} data - Data for write operations
   * @param {string} allowedBasePath - Base path restriction
   * @returns {*} Operation result
   */
  async secureFileOperation(operation, filePath, data = null, allowedBasePath = null) {
    try {
      // Validate file path
      if (allowedBasePath && !this.validateFilePath(filePath, allowedBasePath)) {
        throw new Error('Invalid file path');
      }

      switch (operation) {
        case 'read':
          if (!fs.existsSync(filePath)) {
            throw new Error('File does not exist');
          }
          return fs.readFileSync(filePath, 'utf8');

        case 'write':
          if (!data) {
            throw new Error('No data provided for write operation');
          }

          // Ensure directory exists
          const dir = path.dirname(filePath);
          if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
          }

          fs.writeFileSync(filePath, data, 'utf8');
          return true;

        case 'delete':
          if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
          }
          return true;

        default:
          throw new Error('Invalid operation');
      }
    } catch (error) {
      this.logger.error(`Secure file operation '${operation}' failed:`, error);
      throw error;
    }
  }

  /**
   * Rate limiting for operations
   * @param {string} key - Rate limit key
   * @param {number} maxRequests - Maximum requests
   * @param {number} windowMs - Time window in milliseconds
   * @returns {boolean} True if operation is allowed
   */
  checkRateLimit(key, maxRequests = 100, windowMs = 60000) {
    try {
      if (!this.rateLimitStore) {
        this.rateLimitStore = new Map();
      }

      const now = Date.now();
      const windowStart = now - windowMs;

      // Get or create rate limit data
      let rateLimitData = this.rateLimitStore.get(key) || { requests: [], blocked: false };

      // Clean old requests
      rateLimitData.requests = rateLimitData.requests.filter(
        (timestamp) => timestamp > windowStart,
      );

      // Check if rate limit exceeded
      if (rateLimitData.requests.length >= maxRequests) {
        rateLimitData.blocked = true;
        this.rateLimitStore.set(key, rateLimitData);
        return false;
      }

      // Add current request
      rateLimitData.requests.push(now);
      rateLimitData.blocked = false;
      this.rateLimitStore.set(key, rateLimitData);

      return true;
    } catch (error) {
      this.logger.error('Rate limit check failed:', error);
      return true; // Allow on error to prevent blocking legitimate requests
    }
  }

  /**
   * Clean up security resources
   */
  cleanup() {
    try {
      if (this.rateLimitStore) {
        this.rateLimitStore.clear();
      }

      // Clear encryption key from memory
      if (this.encryptionKey) {
        this.encryptionKey.fill(0);
        this.encryptionKey = null;
      }

      this.logger.info('Security utils cleaned up');
    } catch (error) {
      this.logger.error('Security cleanup failed:', error);
    }
  }
}

module.exports = SecurityUtils;
