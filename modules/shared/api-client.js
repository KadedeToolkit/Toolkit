// modules/shared/api-client.js

const https = require('https');
const http = require('http');
const { URL } = require('url');
const { EventEmitter } = require('events');
const { Logger } = require('./logger');

class APIClient extends EventEmitter {
  constructor(options = {}) {
    super();

    this.logger = new Logger('APIClient');

    this.config = {
      baseURL: options.baseURL || '',
      timeout: options.timeout || 30000,
      retries: options.retries || 3,
      retryDelay: options.retryDelay || 1000,
      maxRetryDelay: options.maxRetryDelay || 10000,
      headers: options.headers || {},
      auth: options.auth || null,
      proxy: options.proxy || null,
      validateStatus: options.validateStatus || ((status) => status >= 200 && status < 300),
      followRedirects: options.followRedirects !== false,
      maxRedirects: options.maxRedirects || 5,
      ...options,
    };

    this.interceptors = {
      request: [],
      response: [],
    };

    this.rateLimiter = new Map();
    this.cache = new Map();
    this.pendingRequests = new Map();

    this.initializeAPIClient();
  }

  /**
   * Initialize API client
   * @private
   */
  initializeAPIClient() {
    try {
      // Setup default headers
      this.config.headers = {
        'User-Agent': 'KaDeDe-Toolkit/1.0.0',
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...this.config.headers,
      };

      // Setup default request interceptor
      this.interceptors.request.push((config) => {
        this.logger.debug(`Making request: ${config.method.toUpperCase()} ${config.url}`);
        return config;
      });

      // Setup default response interceptor
      this.interceptors.response.push((response) => {
        this.logger.debug(`Response received: ${response.status} ${response.statusText}`);
        return response;
      });

      this.logger.info('API client initialized');
    } catch (error) {
      this.logger.error('Failed to initialize API client:', error);
      throw error;
    }
  }

  /**
   * Make HTTP request
   * @param {Object} config - Request configuration
   * @returns {Promise<Object>} Response data
   */
  async request(config) {
    try {
      // Normalize config
      const requestConfig = this.normalizeConfig(config);

      // Apply request interceptors
      const processedConfig = await this.applyRequestInterceptors(requestConfig);

      // Check cache
      if (processedConfig.cache && processedConfig.method === 'GET') {
        const cached = this.getFromCache(processedConfig);
        if (cached) {
          this.logger.debug('Returning cached response');
          return cached;
        }
      }

      // Check rate limiting
      await this.checkRateLimit(processedConfig);

      
      const requestKey = this.getRequestKey(processedConfig);
      if (this.pendingRequests.has(requestKey)) {
        this.logger.debug('Returning pending request');
        return await this.pendingRequests.get(requestKey);
      }

      // Make request with retries
      const requestPromise = this.makeRequestWithRetries(processedConfig);
      this.pendingRequests.set(requestKey, requestPromise);

      try {
        const response = await requestPromise;

        // Apply response interceptors
        const processedResponse = await this.applyResponseInterceptors(response);

        // Cache response if applicable
        if (processedConfig.cache && processedConfig.method === 'GET') {
          this.setCache(processedConfig, processedResponse);
        }

        return processedResponse;
      } finally {
        this.pendingRequests.delete(requestKey);
      }
    } catch (error) {
      this.logger.error(`Request failed for ${config.url}:`, error.message, error.code || '');
      this.emit('request-error', error);
      throw error;
    }
  }

  /**
   * Normalize request configuration
   * @private
   */
  normalizeConfig(config) {
    const url = new URL(config.url, this.config.baseURL);

    return {
      method: (config.method || 'GET').toUpperCase(),
      url: url.href,
      headers: { ...this.config.headers, ...config.headers },
      data: config.data,
      params: config.params,
      timeout: config.timeout || this.config.timeout,
      retries: config.retries !== undefined ? config.retries : this.config.retries,
      retryDelay: config.retryDelay || this.config.retryDelay,
      cache: config.cache || false,
      cacheTime: config.cacheTime || 300000, // 5 minutes
      validateStatus: config.validateStatus || this.config.validateStatus,
      ...config,
    };
  }

  /**
   * Apply request interceptors
   * @private
   */
  async applyRequestInterceptors(config) {
    let processedConfig = config;

    for (const interceptor of this.interceptors.request) {
      processedConfig = await interceptor(processedConfig);
    }

    return processedConfig;
  }

  /**
   * Apply response interceptors
   * @private
   */
  async applyResponseInterceptors(response) {
    let processedResponse = response;

    for (const interceptor of this.interceptors.response) {
      processedResponse = await interceptor(processedResponse);
    }

    return processedResponse;
  }

  /**
   * Make request with retries
   * @private
   */
  async makeRequestWithRetries(config) {
    let lastError;
    let delay = config.retryDelay;

    for (let attempt = 0; attempt <= config.retries; attempt++) {
      try {
        if (attempt > 0) {
          this.logger.debug(`Retry attempt ${attempt} for ${config.url}`);
          await this.sleep(delay);
          delay = Math.min(delay * 2, this.config.maxRetryDelay);
        }

        const response = await this.makeRequest(config);

        if (config.validateStatus(response.status)) {
          return response;
        } else {
          throw new Error(`Request failed with status ${response.status}`);
        }
      } catch (error) {
        lastError = error;

        // Don't retry on certain errors
        if (this.shouldNotRetry(error, attempt, config.retries)) {
          break;
        }
      }
    }

    throw lastError;
  }

  /**
   * Make actual HTTP request
   * @private
   */
  async makeRequest(config) {
    return new Promise((resolve, reject) => {
      const url = new URL(config.url);
      const isHttps = url.protocol === 'https:';
      const httpModule = isHttps ? https : http;

      // Add query parameters
      if (config.params) {
        for (const [key, value] of Object.entries(config.params)) {
          url.searchParams.append(key, value);
        }
      }

      // Prepare request data
      let requestData = '';
      if (config.data) {
        if (typeof config.data === 'object') {
          requestData = JSON.stringify(config.data);
        } else {
          requestData = config.data;
        }
      }

      // Update content length
      if (requestData) {
        config.headers['Content-Length'] = Buffer.byteLength(requestData);
      }

      const requestOptions = {
        hostname: url.hostname,
        port: url.port || (isHttps ? 443 : 80),
        path: url.pathname + url.search,
        method: config.method,
        headers: config.headers,
        timeout: config.timeout,
      };

      // Add authentication
      if (this.config.auth) {
        if (this.config.auth.username && this.config.auth.password) {
          const auth = Buffer.from(
            `${this.config.auth.username}:${this.config.auth.password}`,
          ).toString('base64');
          requestOptions.headers['Authorization'] = `Basic ${auth}`;
        } else if (this.config.auth.token) {
          requestOptions.headers['Authorization'] = `Bearer ${this.config.auth.token}`;
        }
      }

      const req = httpModule.request(requestOptions, (res) => {
        let responseData = '';

        res.on('data', (chunk) => {
          responseData += chunk;
        });

        res.on('end', () => {
          try {
            let data = responseData;

            // Try to parse JSON
            if (res.headers['content-type']?.includes('application/json')) {
              try {
                data = JSON.parse(responseData);
              } catch (parseError) {
                this.logger.warn('Failed to parse JSON response:', parseError.message);
              }
            }

            const response = {
              status: res.statusCode,
              statusText: res.statusMessage,
              headers: res.headers,
              data,
              config,
            };

            resolve(response);
          } catch (error) {
            reject(error);
          }
        });
      });

      req.on('error', (error) => {
        reject(error);
      });

      req.on('timeout', () => {
        req.destroy();
        reject(new Error(`Request timeout after ${config.timeout}ms`));
      });

      // Send request data
      if (requestData) {
        req.write(requestData);
      }

      req.end();
    });
  }

  /**
   * Check if should not retry
   * @private
   */
  shouldNotRetry(error, attempt, maxRetries) {
    // Don't retry if max retries reached
    if (attempt >= maxRetries) {
      return true;
    }

    // Don't retry on client errors (4xx)
    if (error.response && error.response.status >= 400 && error.response.status < 500) {
      return true;
    }

    // Don't retry on certain error types
    const nonRetryableErrors = ['ENOTFOUND', 'ECONNREFUSED', 'ETIMEDOUT'];
    if (nonRetryableErrors.includes(error.code)) {
      return true;
    }

    return false;
  }

  /**
   * Check rate limiting
   * @private
   */
  async checkRateLimit(config) {
    const url = new URL(config.url);
    const host = url.hostname;

    const now = Date.now();
    const rateLimitInfo = this.rateLimiter.get(host) || {
      requests: [],
      limit: 100, // requests per minute
      window: 60000, // 1 minute
    };

    rateLimitInfo.requests = rateLimitInfo.requests.filter(
      (timestamp) => now - timestamp < rateLimitInfo.window,
    );

    // Check if limit exceeded
    if (rateLimitInfo.requests.length >= rateLimitInfo.limit) {
      const oldestRequest = Math.min(...rateLimitInfo.requests);
      const waitTime = rateLimitInfo.window - (now - oldestRequest);

      this.logger.warn(`Rate limit exceeded for ${host}, waiting ${waitTime}ms`);
      await this.sleep(waitTime);
    }

    // Add current request
    rateLimitInfo.requests.push(now);
    this.rateLimiter.set(host, rateLimitInfo);
  }

  /**
   * Get request cache key
   * @private
   */
  getRequestKey(config) {
    const key = {
      method: config.method,
      url: config.url,
      data: config.data,
      params: config.params,
    };

    return JSON.stringify(key);
  }

  /**
   * Get response from cache
   * @private
   */
  getFromCache(config) {
    const key = this.getRequestKey(config);
    const cached = this.cache.get(key);

    if (cached && Date.now() - cached.timestamp < config.cacheTime) {
      return cached.response;
    }

    return null;
  }

  /**
   * Set response in cache
   * @private
   */
  setCache(config, response) {
    const key = this.getRequestKey(config);

    this.cache.set(key, {
      response,
      timestamp: Date.now(),
    });

    
    this.cleanupCache();
  }

  /**
   * Cleanup old cache entries
   * @private
   */
  cleanupCache() {
    const now = Date.now();
    const maxAge = 3600000; // 1 hour

    for (const [key, cached] of this.cache.entries()) {
      if (now - cached.timestamp > maxAge) {
        this.cache.delete(key);
      }
    }
  }

  /**
   * Sleep for specified duration
   * @private
   */
  sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * GET request
   * @param {string} url - Request URL
   * @param {Object} config - Request configuration
   * @returns {Promise<Object>} Response data
   */
  async get(url, config = {}) {
    return this.request({
      method: 'GET',
      url,
      ...config,
    });
  }

  /**
   * POST request
   * @param {string} url - Request URL
   * @param {*} data - Request data
   * @param {Object} config - Request configuration
   * @returns {Promise<Object>} Response data
   */
  async post(url, data, config = {}) {
    return this.request({
      method: 'POST',
      url,
      data,
      ...config,
    });
  }

  /**
   * PUT request
   * @param {string} url - Request URL
   * @param {*} data - Request data
   * @param {Object} config - Request configuration
   * @returns {Promise<Object>} Response data
   */
  async put(url, data, config = {}) {
    return this.request({
      method: 'PUT',
      url,
      data,
      ...config,
    });
  }

  /**
   * PATCH request
   * @param {string} url - Request URL
   * @param {*} data - Request data
   * @param {Object} config - Request configuration
   * @returns {Promise<Object>} Response data
   */
  async patch(url, data, config = {}) {
    return this.request({
      method: 'PATCH',
      url,
      data,
      ...config,
    });
  }

  /**
   * DELETE request
   * @param {string} url - Request URL
   * @param {Object} config - Request configuration
   * @returns {Promise<Object>} Response data
   */
  async delete(url, config = {}) {
    return this.request({
      method: 'DELETE',
      url,
      ...config,
    });
  }

  /**
   * HEAD request
   * @param {string} url - Request URL
   * @param {Object} config - Request configuration
   * @returns {Promise<Object>} Response data
   */
  async head(url, config = {}) {
    return this.request({
      method: 'HEAD',
      url,
      ...config,
    });
  }

  /**
   * OPTIONS request
   * @param {string} url - Request URL
   * @param {Object} config - Request configuration
   * @returns {Promise<Object>} Response data
   */
  async options(url, config = {}) {
    return this.request({
      method: 'OPTIONS',
      url,
      ...config,
    });
  }

  /**
   * Add request interceptor
   * @param {Function} interceptor - Interceptor function
   */
  addRequestInterceptor(interceptor) {
    this.interceptors.request.push(interceptor);
  }

  /**
   * Add response interceptor
   * @param {Function} interceptor - Interceptor function
   */
  addResponseInterceptor(interceptor) {
    this.interceptors.response.push(interceptor);
  }

  /**
   * Set authentication
   * @param {Object} auth - Authentication configuration
   */
  setAuth(auth) {
    this.config.auth = auth;
  }

  /**
   * Set default headers
   * @param {Object} headers - Headers to set
   */
  setHeaders(headers) {
    this.config.headers = { ...this.config.headers, ...headers };
  }

  /**
   * Set base URL
   * @param {string} baseURL - Base URL
   */
  setBaseURL(baseURL) {
    this.config.baseURL = baseURL;
  }

  /**
   * Clear cache
   */
  clearCache() {
    this.cache.clear();
    this.logger.info('Cache cleared');
  }

  /**
   * Get cache statistics
   * @returns {Object} Cache statistics
   */
  getCacheStats() {
    return {
      size: this.cache.size,
      entries: Array.from(this.cache.keys()),
    };
  }

  /**
   * Get rate limit statistics
   * @returns {Object} Rate limit statistics
   */
  getRateLimitStats() {
    const stats = {};

    for (const [host, info] of this.rateLimiter.entries()) {
      stats[host] = {
        requests: info.requests.length,
        limit: info.limit,
        window: info.window,
      };
    }

    return stats;
  }

  /**
   * Cleanup API client
   */
  cleanup() {
    this.cache.clear();
    this.rateLimiter.clear();
    this.pendingRequests.clear();
    this.interceptors.request.length = 0;
    this.interceptors.response.length = 0;

    this.logger.info('API client cleaned up');
  }
}

module.exports = APIClient;
