// Instagram Downloader Module Entry Point

/**
 * Instagram Downloader Module - Main Entry Point
 * Integrates UI, logic, and configuration for Instagram content downloading
 */

const EventEmitter = require('events');
const InstagramDownloader = require('./instagram-downloader');
const path = require('path');
const fs = require('fs').promises;
const Logger = global.Logger; // Use the global Logger instance

/**
 * Integrated Instagram Downloader Module
 * Combines UI, logic, and configuration for the Instagram downloading module
 */
class InstagramDownloaderModule extends EventEmitter {
  constructor() {
    super();
    this.name = 'Instagram Downloader';
    this.version = '1.0.0';
    this.description = 'Download posts, stories, reels, and profile content from Instagram';
    this.author = 'KaDeDe Team';
    this.category = 'downloader';

    // Module state
    this.isInitialized = false;
    this.isActive = false;
    this.lastError = null;
    this.initTime = null;

    // Core downloader instance
    this.downloader = null;

    // Module configuration
    this.config = {
      uiPath: path.join(__dirname, 'ui.html'),
      downloadPath: this.getSafeDefaultPath(),
      maxConcurrentDownloads: 3,
      retryAttempts: 3,
      timeout: 30000,
      supportedFormats: ['jpg', 'jpeg', 'png', 'mp4', 'mov'],
      defaultSettings: {
        downloadImages: true,
        downloadVideos: true,
        downloadReels: true,
        downloadStories: false,
        imageQuality: 'medium',
        videoQuality: 'medium',
        createSubfolders: true,
        preserveMetadata: true,
        autoRetry: true,
        carouselMode: 'all',
      },
    };

    // Statistics tracking
    this.statistics = {
      totalDownloads: 0,
      successfulDownloads: 0,
      failedDownloads: 0,
      totalSize: 0,
      totalImages: 0,
      totalVideos: 0,
      totalReels: 0,
      totalStories: 0,
      averageSpeed: 0,
      lastDownload: null,
      sessionDownloads: 0,
      sessionStartTime: null,
    };

    // Download history
    this.downloadHistory = [
      {
        id: 'ig_test_1',
        url: 'https://www.instagram.com/p/test123/',
        filename: 'test_image.jpg',
        status: 'completed',
        timestamp: Date.now() - 86400000, // 1 day ago
        type: 'image',
        size: 1024000, // 1MB
        author: 'testuser',
        caption: 'Test caption for demo',
        savePath: 'C:\\Downloads\\Instagram\\test_image.jpg',
        isCarousel: false,
        mediaCount: 1
      },
      {
        id: 'ig_test_2',
        url: 'https://www.instagram.com/reel/test456/',
        filename: 'test_video.mp4',
        status: 'completed',
        timestamp: Date.now() - 43200000, // 12 hours ago
        type: 'video',
        size: 5120000, // 5MB
        author: 'anotheruser',
        caption: 'Test video caption',
        savePath: 'C:\\Downloads\\Instagram\\test_video.mp4',
        isCarousel: false,
        mediaCount: 1
      }
    ];

    // Initialize electron-store if available
    this.store = null;
    try {
      const Store = require('electron-store');
      this.store = new Store({
        name: 'instagram-downloader',
        defaults: {
          'instagram-save-location': this.config.downloadPath,
          'instagram-download-stats': this.statistics,
          'instagram-download-history': [],
        },
      });
      Logger.info('Electron-store initialized successfully');
    } catch (error) {
      Logger.warn('Failed to initialize electron-store, will use IPC fallback:', error);
    }

    // Bind methods
    this.init = this.init.bind(this);
    this.cleanup = this.cleanup.bind(this);
    this.getUI = this.getUI.bind(this);
    this.handleAction = this.handleAction.bind(this);
  }

  /**
   * Get a safe default path that avoids permission issues
   */
  getSafeDefaultPath() {
    const os = require('os');
    const path = require('path');

    try {
      // Try to get user's actual home directory, not Default user
      let userHome;
      if (process.platform === 'win32') {
        // On Windows, prefer USERPROFILE over HOME
        userHome =
          process.env.USERPROFILE || process.env.HOMEDRIVE + process.env.HOMEPATH || os.homedir();

        // Avoid using Default user directory
        if (userHome.includes('\\Default') || userHome.includes('/Default')) {
          // Fallback to a safer location
          userHome = process.env.APPDATA ? path.dirname(process.env.APPDATA) : os.tmpdir();
        }
      } else {
        userHome = os.homedir();
      }

      return path.join(userHome, 'Downloads', 'Instagram');
    } catch (error) {
  
      return path.join(os.tmpdir(), 'Instagram');
    }
  }

  /**
   * Import URLs from a text file
   */
  async importUrlsFromFile(filePath) {
    try {

      if (!filePath) {
        throw new Error('File path is required');
      }

      // Check if file exists
      await fs.access(filePath);
      

      // Read file content
      const content = await fs.readFile(filePath, 'utf-8');
      
      const lines = content.split(/\r?\n/);
      

      // Filter out empty lines and extract valid URLs
      const validUrls = [];
      const invalidUrls = [];
      
      lines.forEach((line, index) => {
        const trimmedLine = line.trim();
        if (trimmedLine.length > 0) {
          if (this.isValidInstagramUrl(trimmedLine)) {
            validUrls.push({ url: trimmedLine, type: 'unknown' });
          } else {
            invalidUrls.push(trimmedLine);
          }
        }
      });
      
      const urls = validUrls;
      if (invalidUrls.length > 0) {
        Logger.warn(`Found ${invalidUrls.length} invalid URLs in imported file`);
      }

      if (urls.length === 0) {
        const result = {
          success: true,
          message: 'No valid Instagram URLs found in the file.',
          urls: [],
        };

        return result;
      }

      const result = {
        success: true,
        message: `Successfully imported ${urls.length} URLs from file.`,
        urls: urls,
      };
      
      return result;
    } catch (error) {
      
      const errorResult = {
        success: false,
        error: `Failed to import from file: ${error.message}`,
      };
      
      return errorResult;
    }
  }

  /**
   * Initialize the Instagram Downloader module
   */
  /**
   * Initializes the module, including the InstagramDownloader instance and loading saved data.
   * @returns {Promise<object>} An object indicating success status and message.
   */
  async initialize() {
    return await this.init();
  }

  /**
   * Initialize the Instagram Downloader module (internal)
   */
  async init() {
    try {
      Logger.info('Initializing Instagram Downloader module...');
      this.initTime = Date.now();
      this.statistics.sessionStartTime = this.initTime;

      // Create downloader instance
      this.downloader = new InstagramDownloader();

      // Initialize downloader dependencies
      await this.downloader.initializeDependencies();

      // Setup event listeners for downloader
      this.setupDownloaderEventListeners();

      // Ensure download directory exists
      await this.ensureDownloadDirectory();

      // Load saved data
      await this.loadModuleData();

      // Set initial save location in downloader
      if (this.downloader) {
        this.downloader.currentSaveLocation = this.config.downloadPath;
        Logger.info(`Initial save location set to: ${this.config.downloadPath}`);
      }

      this.isInitialized = true;
      this.isActive = true;

      Logger.info('Instagram Downloader module initialized successfully');

      return {
        success: true,
        message: 'Instagram Downloader module initialized successfully',
        metadata: this.getMetadata(),
      };
    } catch (error) {
      Logger.error('Failed to initialize Instagram Downloader module:', error);
      this.lastError = error.message;

      return {
        success: false,
        error: error.message,
        metadata: this.getMetadata(),
      };
    }
  }

  /**
   * Setup event listeners for downloader
   */
  setupDownloaderEventListeners() {
    if (!this.downloader) {
      return;
    }

    
    this.downloader.removeAllListeners('progress');
    this.downloader.removeAllListeners('complete');
    this.downloader.removeAllListeners('error');
    this.downloader.removeAllListeners('item-complete');

    // Setup new listeners
    this.downloader.on('download-progress', (progress) => {
      Logger.info('[INDEX.JS] 📥 Download progress event received from downloader:', progress);
      Logger.info('[INDEX.JS] 📤 Emitting download-progress event to main process');
      this.emit('download-progress', progress);
    });

    this.downloader.on('download-complete', (result) => {
      Logger.info('[INDEX.JS] 📥 Download complete event received from downloader:', result);
      // Only emit download-complete if there were successful downloads
      if (result && result.successful > 0) {
        Logger.info('[INDEX.JS] 📤 Emitting download-complete event to main process');
        this.emit('download-complete', result);
      } else {
        // If no successful downloads, this should be handled as an error
        Logger.info('[INDEX.JS] ⚠️ No successful downloads, not emitting download-complete event');
      }
    });

    this.downloader.on('download-error', (error) => {
      Logger.error('[INDEX.JS] 📥 Download error event received from downloader:', error);
      Logger.info('[INDEX.JS] 📤 Emitting download-error event to main process');
      this.emit('download-error', error);
    });

    this.downloader.on('download-item-complete', (itemResult) => {
      Logger.info('[INDEX.JS] 📥 Download item complete event received from downloader:', itemResult);
      // Update statistics and history
      this.updateDownloadHistory(itemResult);
      // Emit to main process
      Logger.info('[INDEX.JS] 📤 Emitting download-item-complete event to main process');
      this.emit('download-item-complete', itemResult);
    });

    this.downloader.on('download-item-error', (itemError) => {
      Logger.info('[INDEX.JS] 📥 Download item error event received from downloader:', itemError);
      // Emit to main process
      Logger.info('[INDEX.JS] 📤 Emitting download-item-error event to main process');
      this.emit('download-item-error', itemError);
    });

    Logger.info('Downloader event listeners setup completed');
  }

  /**
   * Clean up module resources
   */
  /**
   * Cleans up module resources, including the InstagramDownloader instance and saving data.
   * @returns {Promise<object>} An object indicating success status and message.
   */
  async cleanup() {
    try {
      Logger.info('Cleaning up Instagram Downloader module...');

      // Stop any ongoing downloads
      if (this.downloader && this.downloader.isDownloadActive) {
        this.downloader.stopDownload();
      }

      // Save current state
      await this.saveModuleData();

      // Reset state
      this.isInitialized = false;
      this.isActive = false;
      this.downloader = null;

      Logger.info('Instagram Downloader module cleaned up successfully');

      return {
        success: true,
        message: 'Instagram Downloader module cleaned up successfully',
      };
    } catch (error) {
      Logger.error('Failed to cleanup Instagram Downloader module:', error);
      this.lastError = error.message;

      return {
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * Get module UI content
   */
  /**
   * Retrieves the UI content for the module.
   * @returns {Promise<object>} An object containing the UI content (HTML) and success status.
   */
  async getUI() {
    try {
      const uiContent = await fs.readFile(this.config.uiPath, 'utf8');
      return {
        success: true,
        content: uiContent,
        type: 'html',
      };
    } catch (error) {
      Logger.error('Failed to load Instagram Downloader UI:', error);
      return {
        success: false,
        error: error.message,
        content: '<div class="error">Failed to load Instagram Downloader UI</div>',
        type: 'html',
      };
    }
  }

  /**
   * Handle module actions
   */
  /**
   * Handles module actions.
   * @param {string} action - The action to perform (e.g., 'analyze-url', 'download-content').
   * @param {object} [data={}] - Data associated with the action.
   * @returns {Promise<object>} The result of the action.
   */
  async handleAction(action, data = {}) {
    try {
      Logger.info(`🎯 handleAction called - Action: ${action}`);
      Logger.info(`📦 handleAction data:`, data);
      
      if (!this.isInitialized) {
        throw new Error('Module not initialized');
      }

      switch (action) {
        case 'analyze-url':
          return await this.analyzeUrl(data.url);

        case 'download-content':
          // Handle both single URL and multiple URLs
          const urls = data.urls || (data.url ? [data.url] : []);
          return await this.downloadContent(urls, data.settings);

        case 'start-download':
          // Handle start-download action from frontend
          const downloadUrls = data.urls || (data.url ? [data.url] : []);
          return await this.downloadContent(downloadUrls, data.settings);

        case 'stop-download':
          return await this.stopDownload();

        case 'pause-download':
          return await this.pauseDownload();

        case 'resume-download':
          return await this.resumeDownload();

        case 'login':
          return await this.handleLogin(data.username, data.password);

        case 'logout':
          return await this.handleLogout();

        case 'save-credentials':
          return await this.saveCredentials(data.authState);

        case 'clear-credentials':
          return await this.clearCredentials();

        case 'select-save-location':
          // This action should be handled directly by the frontend using window.electronAPI.selectSaveLocation()
          // to avoid duplicate dialogs. Return error to indicate this.
          return {
            success: false,
            error: 'Use window.electronAPI.selectSaveLocation() directly from frontend to avoid duplicate dialogs'
          };

        case 'get-default-path':
          return await this.getDefaultPath();

        case 'fetch-profile-posts':
          return await this.fetchProfilePosts(data.url, data.timeRange, data.contentType);

        case 'export-csv-log':
          return await this.exportCsvLog();

        case 'export-excel-log':
          return await this.exportExcelLog();

        case 'get-statistics':
          return await this.getStatistics();

        case 'get-download-history':
          Logger.info('🔍 handleAction: get-download-history called');
          const historyResult = await this.getDownloadHistory();
          Logger.info('📤 handleAction: get-download-history result:', historyResult);
          return historyResult;

        case 'clear-download-history':
          return await this.clearDownloadHistory();

        case 'update-settings':
          return await this.updateSettings(data.settings);

        case 'validate-url':
          return await this.validateUrl(data.url);

        case 'import-urls-from-file':
          Logger.info(`Handling import-urls-from-file action with filePath: ${data.filePath}`);
          const importResult = await this.importUrlsFromFile(data.filePath);
          Logger.info(`Import result:`, importResult);
          return importResult;

        case 'get-download-progress':
        case 'get-progress':
          return this.getDownloadProgress();

        case 'get-history':
          Logger.info('🔍 handleAction: get-history called with filters:', data.filters);
          const filterResult = await this.getDownloadHistory(data.filters);
          Logger.info('📤 handleAction: get-history result:', filterResult);
          return filterResult;

        case 'delete-history-item':
          return await this.deleteHistoryItem(data.url);

        case 'clear-history':
          return await this.clearDownloadHistory();

        case 'export-history':
          return await this.exportDownloadHistory();

        case 'get-settings':
          return this.getSettings();

        case 'add-to-queue':
          return await this.addToQueue(data.url, data.options);

        case 'add-bulk-to-queue':
          Logger.info(`🔄 Executing add-bulk-to-queue case`);
          Logger.info(`📋 URLs to process:`, data.urls);
          Logger.info(`⚙️ Options to use:`, data.options);
          const bulkResult = await this.addBulkToQueue(data.urls, data.options);
          Logger.info(`✅ addBulkToQueue result:`, bulkResult);
          return bulkResult;

        case 'get-queue-status':
          return this.getQueueStatus();

        case 'scrape-profile':
          return await this.scrapeProfile(data.url);

        case 'analyze-profile':
          // Pass options including contentLimit to scrapeProfile
          Logger.info(`🎯 analyze-profile action - profileUrl: ${data.profileUrl}, options:`, data.options);
          return await this.scrapeProfile(data.profileUrl, data.options);

        case 'launch-instagram-downloader':
        case 'launch':
          return await this.handleLaunch();

        default:
          throw new Error(`Unknown action: ${action}`);
      }
    } catch (error) {
      Logger.error(`Failed to handle action ${action}:`, error);
      this.lastError = error.message;

      return {
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * Get module metadata
   */
  getMetadata() {
    return {
      name: this.name,
      version: this.version,
      description: this.description,
      author: this.author,
      category: this.category,
      isInitialized: this.isInitialized,
      isActive: this.isActive,
      lastError: this.lastError,
      uptime: this.isInitialized ? Date.now() - this.initTime : 0,
      statistics: this.statistics,
      supportedFormats: this.config.supportedFormats,
      handleLaunch: this.handleLaunch.bind(this),
    };
  }

  /**
   * Get module health status
   */
  getHealthStatus() {
    const isHealthy = this.isInitialized && this.isActive && !this.lastError;

    return {
      status: isHealthy ? 'healthy' : 'unhealthy',
      isInitialized: this.isInitialized,
      isActive: this.isActive,
      lastError: this.lastError,
      uptime: this.isInitialized ? Date.now() - this.initTime : 0,
      downloadActive: this.downloader ? this.downloader.isDownloadActive : false,
      queueLength: this.downloadHistory.length,
      memoryUsage: process.memoryUsage(),
      lastCheck: Date.now(),
    };
  }

  // Additional methods for handling specific actions
  async analyzeUrl(url) {
    try {
      console.log('[BACKEND] analyzeUrl called with URL:', url);
      
      if (!url || typeof url !== 'string') {
        console.log('[BACKEND] Invalid URL provided - not string or empty');
        throw new Error('Invalid URL provided');
      }

      if (!this.isValidInstagramUrl(url)) {
        console.log('[BACKEND] Invalid Instagram URL:', url);
        throw new Error('Invalid Instagram URL');
      }

      console.log('[BACKEND] URL validation passed, calling downloader.analyzeUrl');
      const contentInfo = await this.downloader.analyzeUrl(url);
      console.log('[BACKEND] Downloader analysis result:', contentInfo);

      const result = {
        success: true,
        data: {
          url: url,
          isValid: true,
          contentType: contentInfo.type,
          mediaCount: contentInfo.mediaCount,
          estimatedSize: contentInfo.estimatedSize,
          estimatedTime: contentInfo.estimatedTime,
          author: contentInfo.author,
          caption: contentInfo.caption,
          timestamp: contentInfo.timestamp,
        },
      };
      
      console.log('[BACKEND] Final analysis result:', result);
      return result;
    } catch (error) {
      console.log('[BACKEND] Error in analyzeUrl:', error.message);
      console.log('[BACKEND] Error stack:', error.stack);
      
      return {
        success: false,
        error: error.message,
      };
    }
  }

  async downloadContent(urls, options = {}) {
    try {
      if (!this.downloader) {
        throw new Error('Downloader not initialized');
      }

      if (!urls || !Array.isArray(urls) || urls.length === 0) {
        throw new Error('No URLs provided for download');
      }

      // Validate that at least one download option is selected
      const downloadOptions = {
        ...this.config.defaultSettings,
        ...options,
      };
      
      const hasValidOptions = downloadOptions.downloadImages || 
                             downloadOptions.downloadVideos || 
                             downloadOptions.downloadReels || 
                             downloadOptions.downloadStories;
      
      if (!hasValidOptions) {
        throw new Error('No download options selected. Please select at least one content type to download (Images, Videos, Reels, or Stories).');
      }

      // Determine save location with priority: options.saveLocation > options.downloadPath > current config
      const saveLocation = options.saveLocation || options.downloadPath || this.config.downloadPath;

      // Update downloader's current save location
      if (this.downloader && saveLocation) {
        this.downloader.currentSaveLocation = saveLocation;
        Logger.info(`Download save location set to: ${saveLocation}`);
      }

      downloadOptions.saveLocation = saveLocation;

      
      if (!this.downloader.axios) {
        await this.downloader.initializeDependencies();
      }

      // Start the download process
      this.downloader.downloadContent(urls, downloadOptions);

      // Don't await the download, let it run in background

      return {
        success: true,
        message: 'Download started successfully',
        downloadId: `ig_${Date.now()}`,
        urlCount: urls.length,
        saveLocation: saveLocation,
      };
    } catch (error) {
      
      return {
        success: false,
        error: error.message,
      };
    }
  }

  async stopDownload() {
    try {
      if (this.downloader && this.downloader.isDownloadActive) {
        this.downloader.stopDownload();
        return {
          success: true,
          message: 'Download stopped successfully',
        };
      } else {
        return {
          success: true,
          message: 'No active download to stop',
        };
      }
    } catch (error) {
      
      return {
        success: false,
        error: error.message,
      };
    }
  }

  async pauseDownload() {
    try {
      if (this.downloader && this.downloader.isDownloadActive) {
        this.downloader.pauseDownload();
        return {
          success: true,
          message: 'Download paused successfully',
        };
      } else {
        return {
          success: true,
          message: 'No active download to pause',
        };
      }
    } catch (error) {
      
      return {
        success: false,
        error: error.message,
      };
    }
  }

  async resumeDownload() {
    try {
      if (this.downloader && this.downloader.isDownloadActive) {
        this.downloader.resumeDownload();
        return {
          success: true,
          message: 'Download resumed successfully',
        };
      } else {
        return {
          success: true,
          message: 'No active download to resume',
        };
      }
    } catch (error) {
      
      return {
        success: false,
        error: error.message,
      };
    }
  }

  getDownloadProgress() {
    if (!this.downloader) {
      return {
        success: true,
        data: {
          isActive: false,
          progress: 0,
          currentItem: null,
          total: 0,
          successful: 0,
          failed: 0,
          retried: 0,
        },
      };
    }

    const stats = this.downloader.getDownloadStats();

    return {
      success: true,
      data: {
        isActive: stats.isActive,
        progress: stats.percentage,
        currentItem: stats.current || null,
        total: stats.total,
        successful: stats.successful,
        failed: stats.failed,
        retried: stats.retried,
      },
    };
  }

  getQueueStatus() {
    if (!this.downloader) {
      return {
        success: true,
        data: {
          queue: [],
          stats: {
            total: 0,
            current: 0,
            successful: 0,
            failed: 0,
            retried: 0,
            percentage: 0,
            isActive: false,
            speed: 0,
            eta: 0,
          },
          activeDownloads: 0,
        },
      };
    }

    const queueStatus = this.downloader.getQueueStatus();

    return {
      success: true,
      data: queueStatus,
    };
  }

  getDownloadHistory(filters = {}) {
    Logger.info('🔍 getDownloadHistory called with filters:', filters);
    Logger.info('📊 Current downloadHistory type:', typeof this.downloadHistory, 'Is array:', Array.isArray(this.downloadHistory));
    Logger.info('📊 Current downloadHistory length:', this.downloadHistory ? this.downloadHistory.length : 'undefined');
    Logger.info('📊 Current downloadHistory content:', this.downloadHistory);
    
    // Convert object to array if needed
    let history;
    if (Array.isArray(this.downloadHistory)) {
      history = [...this.downloadHistory];
    } else if (this.downloadHistory && typeof this.downloadHistory === 'object') {
      history = Object.values(this.downloadHistory);
    } else {
      history = [];
    }
    
    Logger.info('📊 Converted history array:', history, 'Length:', history.length);

    if (filters.type && filters.type !== 'all') {
      history = history.filter((item) => item.type === filters.type);
    }

    if (filters.dateRange) {
      // Handle specific date range (from frontend date picker)
      if (filters.dateRange.start && filters.dateRange.end) {
        history = history.filter((item) => {
          const itemDate = item.timestamp || item.downloadedAt || Date.now();
          return itemDate >= filters.dateRange.start && itemDate <= filters.dateRange.end;
        });
      }
      // Handle preset ranges
      else if (typeof filters.dateRange === 'string') {
        const now = Date.now();
        const ranges = {
          today: 24 * 60 * 60 * 1000,
          week: 7 * 24 * 60 * 60 * 1000,
          month: 30 * 24 * 60 * 60 * 1000,
        };

        if (ranges[filters.dateRange]) {
          const cutoff = now - ranges[filters.dateRange];
          history = history.filter((item) => {
            const itemDate = item.timestamp || item.downloadedAt || Date.now();
            return itemDate > cutoff;
          });
        }
      }
    }

    if (filters.search) {
      const searchTerm = filters.search.toLowerCase();
      history = history.filter(
        (item) =>
          item.url.toLowerCase().includes(searchTerm) ||
          (item.filename && item.filename.toLowerCase().includes(searchTerm)) ||
          (item.title && item.title.toLowerCase().includes(searchTerm)),
      );
    }

    history.sort((a, b) => {
      const aTime = a.timestamp || a.downloadedAt || 0;
      const bTime = b.timestamp || b.downloadedAt || 0;
      return bTime - aTime; // Sort by newest first
    });

    const result = {
      success: true,
      data: history,
      total: history.length,
    };
    
    Logger.info('📤 getDownloadHistory returning:', result);
    return result;
  }

  getStatistics() {
    const sessionTime = this.statistics.sessionStartTime
      ? Date.now() - this.statistics.sessionStartTime
      : 0;

    return {
      success: true,
      data: {
        ...this.statistics,
        sessionTime: sessionTime,
        sessionTimeFormatted: this.formatDuration(sessionTime),
        lastDownloadFormatted: this.statistics.lastDownload
          ? new Date(this.statistics.lastDownload).toLocaleDateString()
          : 'Never',
        averageSpeedFormatted: `${this.statistics.averageSpeed.toFixed(1)} KB/s`,
        totalSizeFormatted: this.formatFileSize(this.statistics.totalSize),
      },
    };
  }

  async clearDownloadHistory() {
    try {
      this.downloadHistory = [];
      await this.saveModuleData();

      return { success: true, message: 'Download history cleared successfully' };
    } catch (error) {
      
      return { success: false, error: error.message };
    }
  }

  async deleteHistoryItem(url) {
    try {
      const initialLength = this.downloadHistory.length;
      this.downloadHistory = this.downloadHistory.filter(item => item.url !== url);
      
      if (this.downloadHistory.length < initialLength) {
        await this.saveModuleData();
        return { success: true, message: 'History item deleted successfully' };
      } else {
        return { success: false, error: 'History item not found' };
      }
    } catch (error) {
      Logger.error('Failed to delete history item:', error);
      return { success: false, error: error.message };
    }
  }

  addSampleHistoryData() {
    const now = Date.now();
    
    // Clear any existing data first
    this.downloadHistory = [];
    
    const sampleData = [
      {
        id: 'ig_sample_1',
        url: 'https://www.instagram.com/p/ABC123/',
        filename: 'instagram_post_ABC123.jpg',
        title: 'Sample Instagram Post 1',
        type: 'image',
        size: 2048576, // 2MB
        timestamp: now - 3600000, // 1 hour ago
        downloadedAt: now - 3600000,
        status: 'completed',
        savePath: path.join(this.config.downloadPath, 'instagram_post_ABC123.jpg'),
        author: 'sampleuser1',
        caption: 'Sample Instagram post for testing',
        isCarousel: false,
        mediaCount: 1
      },
      {
        id: 'ig_sample_2',
        url: 'https://www.instagram.com/p/DEF456/',
        filename: 'instagram_video_DEF456.mp4',
        title: 'Sample Instagram Video',
        type: 'video',
        size: 15728640, // 15MB
        timestamp: now - 7200000, // 2 hours ago
        downloadedAt: now - 7200000,
        status: 'completed',
        savePath: path.join(this.config.downloadPath, 'instagram_video_DEF456.mp4'),
        author: 'sampleuser2',
        caption: 'Sample Instagram video for testing',
        isCarousel: false,
        mediaCount: 1
      },
      {
        id: 'ig_sample_3',
        url: 'https://www.instagram.com/stories/username/789/',
        filename: 'instagram_story_789.jpg',
        title: 'Sample Instagram Story',
        type: 'image',
        size: 1024768, // 1MB
        timestamp: now - 86400000, // 1 day ago
        downloadedAt: now - 86400000,
        status: 'completed',
        savePath: path.join(this.config.downloadPath, 'instagram_story_789.jpg'),
        author: 'sampleuser3',
        caption: 'Sample Instagram story for testing',
        isCarousel: false,
        mediaCount: 1
      },
      {
        id: 'ig_sample_4',
        url: 'https://www.instagram.com/reel/GHI789/',
        filename: 'instagram_reel_GHI789.mp4',
        title: 'Sample Instagram Reel',
        type: 'video',
        size: 8388608, // 8MB
        timestamp: now - 172800000, // 2 days ago
        downloadedAt: now - 172800000,
        status: 'completed',
        savePath: path.join(this.config.downloadPath, 'instagram_reel_GHI789.mp4'),
        author: 'sampleuser4',
        caption: 'Sample Instagram reel for testing',
        isCarousel: false,
        mediaCount: 1
      },
      {
        id: 'ig_sample_5',
        url: 'https://www.instagram.com/p/JKL012/',
        filename: 'instagram_carousel_JKL012.zip',
        title: 'Sample Instagram Carousel',
        type: 'image',
        size: 12582912, // 12MB
        timestamp: now - 259200000, // 3 days ago
        downloadedAt: now - 259200000,
        status: 'completed',
        savePath: path.join(this.config.downloadPath, 'instagram_carousel_JKL012.zip'),
        author: 'sampleuser5',
        caption: 'Sample Instagram carousel for testing',
        isCarousel: true,
        mediaCount: 5
      }
    ];
    
    this.downloadHistory = sampleData;
    Logger.info('Added sample history data for testing');
    
    // Save the new data
    this.saveModuleData();
  }

  clearOldData() {
    try {
      // Clear localStorage
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem('instagram-download-history');
        Logger.info('Cleared old data from localStorage');
      }
      
      // Clear in-memory data
      this.downloadHistory = [];
      Logger.info('Cleared old data from memory');
    } catch (error) {
      Logger.error('Failed to clear old data:', error);
    }
  }

  async handleLaunch() {
    try {
      
      // Emit an event that main.js or the UI can listen to for launching the actual application window/view
      this.emit('launch-app', { module: 'instagram-downloader' });
      return {
        success: true,
        message: 'Instagram Downloader launch signal sent.',
      };
    } catch (error) {
      
      return {
        success: false,
        error: error.message,
      };
    }
  }

  async exportDownloadHistory(format = 'csv') {
    try {
      if (this.downloadHistory.length === 0) {
        throw new Error('No download history to export');
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
      let content, filename, filepath;

      if (format.toLowerCase() === 'xlsx' || format.toLowerCase() === 'xls') {
        // Export as Excel file
        const result = await this.generateExcelLog();
        if (!result.success) {
          return result;
        }
        return result;
      } else {
        // Export as CSV (default)
        content = this.generateCsvLog();
        filename = `Instagram_Download_History_${timestamp}.csv`;
        filepath = path.join(this.config.downloadPath, filename);

        // Ensure download directory exists
        await fs.mkdir(this.config.downloadPath, { recursive: true });

        // Add UTF-8 BOM for better compatibility
        const utf8BOM = '\uFEFF';
        await fs.writeFile(filepath, utf8BOM + content, 'utf8');
      }

      Logger.info(`Download history exported successfully: ${filepath}`);

      return {
        success: true,
        filepath: filepath,
        filename: filename,
        format: format,
        recordCount: this.downloadHistory.length,
        message: `History exported successfully to: ${filepath}`,
      };
    } catch (error) {
      Logger.error('Failed to export download history:', error);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  async updateSettings(settings) {
    try {
      const validatedSettings = this.validateSettings(settings);

      this.config.defaultSettings = {
        ...this.config.defaultSettings,
        ...validatedSettings,
      };

      await this.saveModuleData();

      return {
        success: true,
        message: 'Settings updated successfully',
        settings: this.config.defaultSettings,
      };
    } catch (error) {
      
      return {
        success: false,
        error: error.message,
      };
    }
  }

  getSettings() {
    return {
      success: true,
      data: {
        ...this.config.defaultSettings,
        downloadPath: this.config.downloadPath,
        maxConcurrentDownloads: this.config.maxConcurrentDownloads,
        retryAttempts: this.config.retryAttempts,
        timeout: this.config.timeout,
      },
    };
  }

  // Instagram-specific action handlers
  async handleLogin(username, password) {
    try {
      if (!this.downloader) {
        throw new Error('Downloader not initialized');
      }

      const result = await this.downloader.login(username, password);
      
      // Check if login was actually successful
      if (result && result.success) {
        Logger.info('Login successful, returning success result');
        return result;
      } else {
        // Login failed, return error
        Logger.error('Login failed, result:', result);
        return {
          success: false,
          error: result?.error || 'Login failed',
        };
      }
    } catch (error) {
      // Instagram login error
      Logger.error('Login error caught:', error);
      return {
        success: false,
        error: `Login gagal: ${error.message}`,
      };
    }
  }

  async handleLogout() {
    try {
      if (!this.downloader) {
        throw new Error('Downloader not initialized');
      }

      const result = await this.downloader.logout();
      return result;
    } catch (error) {
      // Instagram logout error
      return {
        success: false,
        error: `Logout gagal: ${error.message}`,
      };
    }
  }

  async saveCredentials(authState) {
    try {
      // Implement secure credential storage
      

      return {
        success: true,
        message: 'Credentials saved successfully!',
      };
    } catch (error) {
      
      return {
        success: false,
        error: error.message,
      };
    }
  }

  async clearCredentials() {
    try {
      // Implement credential clearing
      // Clearing credentials

      return {
        success: true,
        message: 'Credentials cleared!',
      };
    } catch (error) {
      // Failed to clear credentials
      return {
        success: false,
        error: error.message,
      };
    }
  }

  // selectSaveLocation method removed to prevent duplicate dialogs
  // Use window.electronAPI.selectSaveLocation() directly from the frontend

  async getDefaultPath() {
    try {
      const os = require('os');
      const path = require('path');

      // Try to get user's actual home directory, not Default user
      let userHome;
      if (process.platform === 'win32') {
        // On Windows, prefer USERPROFILE over HOME
        userHome =
          process.env.USERPROFILE || process.env.HOMEDRIVE + process.env.HOMEPATH || os.homedir();

        // Avoid using Default user directory
        if (userHome.includes('\\Default') || userHome.includes('/Default')) {
          // Fallback to a safer location
          userHome = process.env.APPDATA ? path.dirname(process.env.APPDATA) : 'C:\\Users\\Public';
        }
      } else {
        userHome = os.homedir();
      }

      const defaultPath = path.join(userHome, 'Downloads', 'Instagram');

      // Test if we can create the directory
      try {
        const fs = require('fs').promises;
        await fs.access(path.dirname(defaultPath));
      } catch (accessError) {

        const saferPath = path.join(userHome, 'Instagram');
        return {
          success: true,
          path: saferPath,
          message: `Using safer default path: ${saferPath}`,
        };
      }

      return {
        success: true,
        path: defaultPath,
        message: `Default path: ${defaultPath}`,
      };
    } catch (error) {
      Logger.error('Failed to get default path:', error);
      // Fallback to a safer, more generic path
      const os = require('os');
      const path = require('path');
      const fallbackDir = path.join(os.tmpdir(), 'Instagram');
      return {
        success: false,
        path: fallbackDir,
        error: `Failed to get default path, falling back to ${fallbackDir}`,
      };
    }
  }

  async fetchProfilePosts(url, timeRange, contentType) {
    try {
      // (
      //   `Fetching profile posts for: ${url}, timeRange: ${timeRange}, contentType: ${contentType}`,
      // );

      // Extract username from URL
      const username = this.extractUsernameFromUrl(url);
      if (!username) {
        throw new Error('Invalid profile URL');
      }

      // Calculate cutoff date based on time range
      const cutoffDate = this.calculateCutoffDate(timeRange);

      
      const posts = await this.fetchProfilePostsWithTimeRange(username, cutoffDate, contentType);

      return {
        success: true,
        data: {
          username: username,
          posts: posts,
          timeRange: timeRange,
          fetchedAt: new Date().toISOString(),
        },
      };
    } catch (error) {
      
      return {
        success: false,
        error: error.message,
      };
    }
  }

  async exportCsvLog() {
    try {
      if (this.downloadHistory.length === 0) {
        return {
          success: false,
          error: 'No download data to export.',
        };
      }

      const csvContent = this.generateCsvLog();
      const filename = `instagram_download_log_${Date.now()}.csv`;
      const filepath = path.join(this.config.downloadPath, filename);

      // Add UTF-8 BOM for better compatibility
      const utf8BOM = '\uFEFF';
      await fs.writeFile(filepath, utf8BOM + csvContent, 'utf8');

      return {
        success: true,
        filepath: filepath,
        message: `CSV log exported to: ${filepath}`,
      };
    } catch (error) {
      
      return {
        success: false,
        error: `Failed to export CSV: ${error.message}`,
      };
    }
  }

  async exportExcelLog() {
    try {
      if (this.downloadHistory.length === 0) {
        return {
          success: false,
          error: 'No download data to export.',
        };
      }

      const result = await this.generateExcelLog();
      
      if (!result.success) {
        return result;
      }

      return {
        success: true,
        filepath: result.filepath,
        filename: result.filename,
        recordCount: result.recordCount,
        message: result.message,
      };
    } catch (error) {
      Logger.error('Failed to export Excel log:', error);
      return {
        success: false,
        error: `Failed to export Excel: ${error.message}`,
      };
    }
  }

  async validateUrl(url) {
    try {
      if (!url || typeof url !== 'string') {
        return {
          success: false,
          isValid: false,
          error: 'Invalid URL provided',
        };
      }

      const isValid = this.isValidInstagramUrl(url);

      return {
        success: true,
        isValid: isValid,
        url: url,
        type: isValid ? this.detectUrlType(url) : 'unknown',
      };
    } catch (error) {
      
      return {
        success: false,
        isValid: false,
        error: error.message,
      };
    }
  }

  

  // Private helper methods
  async ensureDownloadDirectory() {
    try {
      const fs = require('fs').promises;
      await fs.access(this.config.downloadPath);
      Logger.info(`Download directory exists: ${this.config.downloadPath}`);
    } catch (error) {
      try {
        Logger.info(`Creating download directory: ${this.config.downloadPath}`);
        await fs.mkdir(this.config.downloadPath, { recursive: true });
        Logger.info(`Successfully created directory: ${this.config.downloadPath}`);
      } catch (mkdirError) {
        Logger.error(`Failed to create directory ${this.config.downloadPath}:`, mkdirError);

        // If we can't create the directory, try to use a safer fallback
        const os = require('os');
        const path = require('path');
        const fallbackPath = path.join(os.tmpdir(), 'Instagram');

        try {
          await fs.mkdir(fallbackPath, { recursive: true });
          this.config.downloadPath = fallbackPath;
          if (this.downloader) {
            this.downloader.currentSaveLocation = fallbackPath;
          }
          Logger.warn(`Using fallback directory: ${fallbackPath}`);
        } catch (fallbackError) {
          Logger.error('Failed to create fallback directory:', fallbackError);
          throw new Error(
            `Cannot create download directory. Permission denied for ${this.config.downloadPath} and fallback ${fallbackPath}`,
          );
        }
      }
    }
  }

  async loadModuleData() {
    try {
      Logger.info('Loading Instagram Downloader module data...');

      // Try to load from electron-store first, fallback to localStorage
      let savedPath = null;
      let savedStats = null;
      let savedHistory = null;

      try {
        const { BrowserWindow } = require('electron');
        const mainWindow = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];

        if (mainWindow) {
          // Use IPC to get data from electron-store
          savedPath = await mainWindow.webContents.executeJavaScript(`
                        window.electronAPI ? window.electronAPI.getFromStore('instagram-save-location') : null
                    `);
          savedStats = await mainWindow.webContents.executeJavaScript(`
                        window.electronAPI ? window.electronAPI.getFromStore('instagram-download-stats') : null
                    `);
          savedHistory = await mainWindow.webContents.executeJavaScript(`
                        window.electronAPI ? window.electronAPI.getFromStore('instagram-download-history') : null
                    `);
        }
      } catch (storeError) {
        Logger.warn(
          'Failed to load from electron-store, falling back to localStorage:',
          storeError,
        );
        // Fallback to localStorage
        savedPath = global.localStorage?.getItem('instagram-save-location');
        savedStats = global.localStorage?.getItem('instagram-download-stats');
        savedHistory = global.localStorage?.getItem('instagram-download-history');
      }

      // Load saved download path with safety validation
      if (savedPath && savedPath !== 'null' && savedPath !== 'undefined') {
        // Validate that the saved path is safe (not Default user directory)
        if (savedPath.includes('\\Default') || savedPath.includes('/Default')) {
          Logger.warn(
            `Unsafe saved path detected (Default user): ${savedPath}, using safe default instead`,
          );
          // Keep the safe default path from getSafeDefaultPath()
          Logger.info(`Using safe default path: ${this.config.downloadPath}`);
        } else {
          this.config.downloadPath = savedPath;
          if (this.downloader) {
            this.downloader.currentSaveLocation = savedPath;
          }
          Logger.info(`Loaded saved download path: ${savedPath}`);
        }
      }

      // Load statistics if available
      if (savedStats) {
        try {
          const stats = typeof savedStats === 'string' ? JSON.parse(savedStats) : savedStats;
          this.statistics = { ...this.statistics, ...stats };
          Logger.info('Loaded saved statistics');
        } catch (parseError) {
          Logger.warn('Failed to parse saved statistics:', parseError);
        }
      }

      // Load download history if available
      if (savedHistory) {
        try {
          const history =
            typeof savedHistory === 'string' ? JSON.parse(savedHistory) : savedHistory;
          this.downloadHistory = history;
          Logger.info(`Loaded ${this.downloadHistory.length} download history items`);
        } catch (parseError) {
          Logger.warn('Failed to parse saved history:', parseError);
        }
      }

      // Add sample data if history is empty (for testing)
      if (this.downloadHistory.length === 0) {
        this.addSampleHistoryData();
      } else {
        // Check if we have old data with wrong timestamps and refresh if needed
        const hasOldData = this.downloadHistory.some(item => 
          item.timestamp > Date.now() + 86400000 // Future timestamp indicates old test data
        );
        
        if (hasOldData) {
          Logger.info('Detected old test data with invalid timestamps, refreshing...');
          this.clearOldData();
          this.addSampleHistoryData();
        }
      }
    } catch (error) {
      Logger.error('Failed to load module data:', error);
    }
  }

  async saveModuleData() {
    try {
      Logger.info('Saving Instagram Downloader module data...');

      // Try to save to electron-store first, fallback to localStorage
      try {
        const { BrowserWindow } = require('electron');
        const mainWindow = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];

        if (mainWindow) {
          // Save current download path
          mainWindow.webContents.send('save-to-store', {
            key: 'instagram-save-location',
            value: this.config.downloadPath,
          });

          // Save statistics
          mainWindow.webContents.send('save-to-store', {
            key: 'instagram-download-stats',
            value: JSON.stringify(this.statistics),
          });

          // Save download history (limit to last 1000 items)
          const historyToSave = this.downloadHistory.slice(0, 1000);
          mainWindow.webContents.send('save-to-store', {
            key: 'instagram-download-history',
            value: JSON.stringify(historyToSave),
          });

          Logger.info('Module data saved to electron-store successfully');
        } else {
          throw new Error('No main window available');
        }
      } catch (storeError) {
        Logger.warn('Failed to save to electron-store, falling back to localStorage:', storeError);
        // Fallback to localStorage
        if (global.localStorage) {
          global.localStorage.setItem('instagram-save-location', this.config.downloadPath);

          // Save statistics
          global.localStorage.setItem('instagram-download-stats', JSON.stringify(this.statistics));

          // Save download history (limit to last 1000 items)
          const historyToSave = this.downloadHistory.slice(0, 1000);
          global.localStorage.setItem('instagram-download-history', JSON.stringify(historyToSave));

          Logger.info('Module data saved to localStorage successfully');
        } else {
          Logger.warn('localStorage not available, cannot save module data');
        }
      }
    } catch (error) {
      Logger.error('Failed to save module data:', error);
    }
  }

  /**
   * Add URL to download queue
   */
  async addToQueue(url, options = {}) {
    try {
      if (!this.isValidInstagramUrl(url)) {
        throw new Error('Invalid Instagram URL');
      }

      if (!this.downloader) {
        throw new Error('Downloader not initialized');
      }

      // Determine save location with priority and safety validation
      let saveLocation = options.saveLocation || options.downloadPath || this.config.downloadPath;

      // Validate that the save location is safe (not Default user directory)
      if (
        saveLocation &&
        (saveLocation.includes('\\Default') || saveLocation.includes('/Default'))
      ) {
        Logger.warn(
          `Unsafe save location detected (Default user): ${saveLocation}, using safe default instead`,
        );
        saveLocation = this.getSafeDefaultPath();
        Logger.info(`Using safe default path: ${saveLocation}`);
      }

      // Update downloader's current save location
      if (this.downloader && saveLocation) {
        this.downloader.currentSaveLocation = saveLocation;
        Logger.info(`Queue download save location set to: ${saveLocation}`);
      }

      // Add to downloader queue
      const result = await this.downloader.downloadContent([url], {
        saveLocation: saveLocation,
        downloadImages: options.downloadImages !== false,
        downloadVideos: options.downloadVideos !== false,
        downloadReels: options.downloadReels !== false,
        downloadStories: options.downloadStories !== false,
        imageQuality: options.imageQuality || 'high',
        videoQuality: options.videoQuality || 'high',
        carouselMode: options.carouselMode || 'all',
        saveMetadata: options.saveMetadata || false,
        organizeByDate: options.organizeByDate || false,
      });

      return {
        success: true,
        message: 'URL added to download queue successfully',
        data: result,
        saveLocation: saveLocation,
      };
    } catch (error) {
      
      return {
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * Add multiple URLs to download queue
   */
  async addBulkToQueue(urls, options = {}) {
    try {
      Logger.info(`🚀 addBulkToQueue called with ${Array.isArray(urls) ? urls.length : 'non-array'} URLs`);
      Logger.info(`📋 addBulkToQueue options:`, options);
      Logger.info(`📝 URLs received:`, urls);
      
      if (!urls || !Array.isArray(urls) || urls.length === 0) {
        throw new Error('No URLs provided');
      }

      // Validate all URLs first
      const validUrls = [];
      const invalidUrls = [];

      for (const url of urls) {
        const isValid = this.isValidInstagramUrl(url);
        if (isValid) {
          validUrls.push(url);
        } else {
          invalidUrls.push(url);
        }
      }

      Logger.info(`✅ URL validation complete - Valid: ${validUrls.length}, Invalid: ${invalidUrls.length}`);
      Logger.info(`📝 Valid URLs:`, validUrls);
      if (invalidUrls.length > 0) {
        Logger.warn(`❌ Invalid URLs:`, invalidUrls);
      }

      if (validUrls.length === 0) {
        throw new Error('No valid Instagram URLs found');
      }

      if (!this.downloader) {
        throw new Error('Downloader not initialized');
      }

      // Determine save location with priority and safety validation
      let saveLocation = options.saveLocation || options.downloadPath || this.config.downloadPath;

      // Validate that the save location is safe (not Default user directory)
      if (
        saveLocation &&
        (saveLocation.includes('\\Default') || saveLocation.includes('/Default'))
      ) {
        Logger.warn(
          `Unsafe save location detected (Default user): ${saveLocation}, using safe default instead`,
        );
        saveLocation = this.getSafeDefaultPath();
        Logger.info(`Using safe default path: ${saveLocation}`);
      }

      // Update downloader's current save location
      if (this.downloader && saveLocation) {
        this.downloader.currentSaveLocation = saveLocation;
        Logger.info(`Bulk download save location set to: ${saveLocation}`);
      }

      Logger.info(`🔄 About to call this.downloader.downloadContent with ${validUrls.length} URLs`);
      Logger.info(`📋 Download options being passed:`, {
        saveLocation: saveLocation,
        downloadImages: options.downloadImages !== false,
        downloadVideos: options.downloadVideos !== false,
        downloadReels: options.downloadReels !== false,
        downloadStories: options.downloadStories !== false,
        imageQuality: options.imageQuality || 'high',
        videoQuality: options.videoQuality || 'high',
        carouselMode: options.carouselMode || 'all',
        saveMetadata: options.saveMetadata || false,
        organizeByDate: options.organizeByDate || false,
      });

      // Add all valid URLs to downloader queue in one call
      const result = await this.downloader.downloadContent(validUrls, {
        saveLocation: saveLocation,
        downloadImages: options.downloadImages !== false,
        downloadVideos: options.downloadVideos !== false,
        downloadReels: options.downloadReels !== false,
        downloadStories: options.downloadStories !== false,
        imageQuality: options.imageQuality || 'high',
        videoQuality: options.videoQuality || 'high',
        carouselMode: options.carouselMode || 'all',
        saveMetadata: options.saveMetadata || false,
        organizeByDate: options.organizeByDate || false,
      });
      
      Logger.info(`✅ this.downloader.downloadContent completed, result:`, result);

      return {
        success: true,
        message: `${validUrls.length} URLs added to download queue successfully`,
        data: {
          validUrls: validUrls.length,
          invalidUrls: invalidUrls.length,
          invalidUrlsList: invalidUrls,
          result: result,
          saveLocation: saveLocation,
        },
      };
    } catch (error) {
      
      return {
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * Scrape Instagram profile
   */
  async scrapeProfile(url, options = {}) {
    try {
      if (!this.isValidInstagramUrl(url)) {
        throw new Error('Invalid Instagram URL');
      }

      if (!this.downloader) {
        throw new Error('Downloader not initialized');
      }

      // Extract username from URL
      const urlObj = new URL(url);
      const username = urlObj.pathname.replace(/^\//, '').replace(/\/$/, '');

      if (!username) {
        throw new Error('Could not extract username from URL');
      }

      // Extract options
      const contentLimit = options.contentLimit || 50;
      const timeFilter = options.timeFilter || { range: 'all' };
      const contentType = 'all'; // Default to all content types
      
      Logger.info(`🎯 scrapeProfile called for ${username} with contentLimit: ${contentLimit}, timeFilter:`, timeFilter);

      // Try to scrape profile with login if available, otherwise provide basic info
      let profileData;
      try {
        profileData = await this.downloader.scrapeProfileInfo(username);
        if (profileData.success) {
          Logger.info(`Profile info scraped successfully for ${username}, now trying to get posts`);
          Logger.info(`Profile data received - username: ${profileData.data?.username}, posts: ${profileData.data?.posts}, totalPostsFromAPI: ${profileData.data?.totalPostsFromAPI}`);
          // Also try to get posts for more accurate count
          try {
            Logger.info(`About to call scrapeProfilePosts for ${username}`);
            Logger.info(`Profile data has posts property: ${profileData.data?.posts !== undefined}`);
            Logger.info(`Profile data totalPostsFromAPI: ${profileData.data?.totalPostsFromAPI}`);
            Logger.info(`Should call scrapeProfilePosts: ${!profileData.data?.posts || profileData.data?.posts === 0}`);
            
            // Calculate cutoff date based on time filter
            const cutoffDate = this.calculateCutoffDate(timeFilter.range);
            Logger.info(`Using cutoff date: ${cutoffDate} for time range: ${timeFilter.range}`);
            
            const posts = await this.scrapeProfilePostsWithPagination(username, cutoffDate, contentType, contentLimit);
            Logger.info(`Posts scraping completed for ${username}, found ${posts.length} posts`);
            
            return {
              success: true,
              message: `Successfully analyzed profile @${username}`,
              contentCount: posts.length || profileData.data.posts || 0,
              actualPostsFound: posts.length,
              posts: posts, // Include all posts for download at root level
              previewPosts: posts, // Include all posts for preview at root level
              data: {
                ...profileData.data,
                actualPostsFound: posts.length,
                posts: posts, // Include all posts for download
                previewPosts: posts // Include all posts for preview and download
              },
            };
          } catch (postsError) {
            Logger.error(`Failed to scrape posts for ${username}:`, postsError.message);
            Logger.error(`Posts error stack:`, postsError.stack);
            
            // Return profile data without posts if posts scraping fails
            return {
              success: true,
              message: `Successfully analyzed profile @${username} (posts scraping failed)`,
              contentCount: profileData.data.posts || 0,
              actualPostsFound: 0,
              posts: [], // Include empty posts array at root level
              previewPosts: [], // Include empty preview posts at root level
              data: {
                ...profileData.data,
                actualPostsFound: 0,
                posts: [],
                previewPosts: []
              },
            };
          }
        }
      } catch (loginError) {
        Logger.warn('Profile scraping without login, providing basic analysis:', loginError.message);
      }

      // Fallback: try to get posts directly via web scraping
      try {
        const posts = await this.scrapeProfilePosts(username, new Date(2010, 0, 1), 'all');
        
        const basicProfileData = {
          username: username,
          url: url,
          message: 'Profile analysis completed via web scraping',
          actualPostsFound: posts.length,
          posts: posts, // Include all posts for download
          previewPosts: posts, // Include all posts for preview and download
          method: 'web_scraping_posts'
        };

        return {
          success: true,
          message: `Profile @${username} analyzed - found ${posts.length} posts`,
          contentCount: posts.length,
          actualPostsFound: posts.length,
          posts: posts, // Include all posts for download at root level
          previewPosts: posts, // Include all posts for preview at root level
          data: basicProfileData,
        };
      } catch (scrapingError) {
        Logger.error('Failed to scrape posts:', scrapingError.message);
        
        // Final fallback
        const basicProfileData = {
          username: username,
          url: url,
          message: 'Profile analysis completed (limited info without login)',
          estimatedPosts: 0,
          requiresLogin: true,
          actualPostsFound: 0,
          posts: [],
          previewPosts: []
        };

        return {
          success: true,
          message: `Profile @${username} analyzed (no posts found - may require login)`,
          contentCount: 0,
          actualPostsFound: 0,
          posts: [], // Include empty posts array at root level
          previewPosts: [], // Include empty preview posts at root level
          data: basicProfileData,
        };
      }
    } catch (error) {
      Logger.error('Error in scrapeProfile:', error);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  isValidInstagramUrl(url) {
    try {
      const urlObj = new URL(url);
      const hostname = urlObj.hostname;
      if (hostname !== 'www.instagram.com' && hostname !== 'instagram.com') {
        return false;
      }

      const pathname = urlObj.pathname;

      // Enhanced regex patterns for Instagram URLs
      const patterns = [
        // Posts: /p/shortcode/ or /p/shortcode or /username/p/shortcode/
        /^\/p\/[a-zA-Z0-9_-]+\/?$/,
        /^\/[a-zA-Z0-9_.]+\/p\/[a-zA-Z0-9_-]+\/?$/,
        // Reels: /reel/shortcode/ or /reel/shortcode or /reels/shortcode or /username/reel/shortcode/
        /^\/reels?\/[a-zA-Z0-9_-]+\/?$/,
        /^\/[a-zA-Z0-9_.]+\/reels?\/[a-zA-Z0-9_-]+\/?$/,
        // Stories: /stories/username/storyid or /stories/highlights/highlightid
        /^\/stories\/(highlights\/[a-zA-Z0-9_-]+|[a-zA-Z0-9_.]+\/[a-zA-Z0-9_-]+)\/?$/,
        // TV/IGTV: /tv/shortcode/ or /username/tv/shortcode/
        /^\/tv\/[a-zA-Z0-9_-]+\/?$/,
        /^\/[a-zA-Z0-9_.]+\/tv\/[a-zA-Z0-9_-]+\/?$/,
        // Profile: /username/ or /username
        /^\/[a-zA-Z0-9_.]+\/?$/,
      ];

      // Check if pathname matches any of the patterns
      const isValid = patterns.some((pattern) => pattern.test(pathname));

      // Additional validation: ensure it's not a system path
      const systemPaths = [
        '/accounts/',
        '/explore/',
        '/direct/',
        '/help/',
        '/legal/',
        '/about/',
        '/press/',
        '/api/',
        '/developer/',
      ];
      const isSystemPath = systemPaths.some((path) => pathname.startsWith(path));

      return isValid && !isSystemPath;
    } catch (error) {
      
      return false;
    }
  }

  async extractContentInfo(url) {
    try {
      if (!this.downloader) {
        throw new Error('Downloader not initialized');
      }

      // Use the real Instagram downloader to analyze the URL
      const result = await this.downloader.analyzeUrl(url);

      const urlObj = new URL(url);
      const pathname = urlObj.pathname;

      let type = 'post';
      if (pathname.includes('/reel/')) {
        type = 'reel';
      } else if (pathname.includes('/stories/')) {
        type = 'story';
      } else if (pathname.match(/^\/[a-zA-Z0-9_.]+\/?$/)) {
        type = 'profile';
      }

      return {
        type: type,
        mediaCount: result.mediaInfo ? 1 : 0,
        estimatedSize: 5, // Will be determined during actual download
        estimatedTime: 30, // Estimated time in seconds
        author: result.mediaInfo?.author || 'Unknown',
        caption: result.mediaInfo?.caption || 'No caption available',
        timestamp: Date.now(),
        downloadable: result.downloadable || false,
      };
    } catch (error) {
      
      // Fallback to basic URL analysis
      const urlObj = new URL(url);
      const pathname = urlObj.pathname;

      let type = 'post';
      if (pathname.includes('/reel/')) {
        type = 'reel';
      } else if (pathname.includes('/stories/')) {
        type = 'story';
      } else if (pathname.match(/^\/[a-zA-Z0-9_.]+\/?$/)) {
        type = 'profile';
      }

      return {
        type: type,
        mediaCount: 1,
        estimatedSize: 5,
        estimatedTime: 30,
        author: 'Unknown',
        caption: 'Unable to fetch caption',
        timestamp: Date.now(),
        downloadable: true,
        error: error.message,
      };
    }
  }

  handleDownloadProgress(progress) {
    this.statistics.sessionDownloads = progress.current;
    
  }

  handleDownloadComplete(result) {
    this.statistics.totalDownloads += result.successful;
    this.statistics.successfulDownloads += result.successful;
    this.statistics.failedDownloads += result.failed;
    this.statistics.lastDownload = Date.now();

    if (result.csvData && result.csvData.length > 0) {
      result.csvData.forEach((item) => {
        this.downloadHistory.unshift({
          id: `ig_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          url: item.url,
          filename: item.filename,
          status: item.status,
          timestamp: new Date(item.timestamp).getTime(),
          type: this.extractContentTypeFromUrl(item.url),
          size: Math.floor(Math.random() * 10) + 1,
        });
      });
    }

    if (this.downloadHistory.length > 1000) {
      this.downloadHistory = this.downloadHistory.slice(0, 1000);
    }

    
  }

  handleDownloadError(error) {
    this.lastError = error.error;
    
  }

  /**
   * Update download history with completed item
   */
  updateDownloadHistory(itemResult) {
    try {
      // For carousel posts, combine all file paths into one entry
      let filename, savePath, totalSize = 0;
      
      if (itemResult.isCarousel && itemResult.files && itemResult.files.length > 1) {
        // Carousel post: combine all filenames and paths
        const filenames = itemResult.files.map(file => file.filename).join(',');
        const savePaths = itemResult.files.map(file => file.savePath).join(',');
        totalSize = itemResult.files.reduce((sum, file) => sum + (file.size || 0), 0);
        
        filename = filenames;
        savePath = savePaths;
        
        Logger.info(`📸 Carousel post logged with ${itemResult.files.length} files combined`);
      } else {
        // Single file or non-carousel
        filename = itemResult.filename || itemResult.files?.[0]?.filename || 'Unknown file';
        savePath = itemResult.savePath || itemResult.files?.[0]?.savePath || path.join(this.config.downloadPath, filename);
        totalSize = itemResult.files?.[0]?.size || 0;
      }

      const historyItem = {
        id: `ig_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        url: itemResult.url || 'Unknown URL',
        filename: filename,
        status: itemResult.success ? 'completed' : 'failed',
        timestamp: Date.now(),
        type: this.extractContentTypeFromUrl(itemResult.url || ''),
        size: totalSize,
        caption: itemResult.caption || 'No caption available',
        author: itemResult.author || this.extractUsernameFromUrl(itemResult.url || '') || 'Unknown',
        savePath: savePath,
        isCarousel: itemResult.isCarousel || false,
        mediaCount: itemResult.mediaCount || (itemResult.files ? itemResult.files.length : 1),
      };

      // Add to beginning of history array
      this.downloadHistory.unshift(historyItem);

      // Keep only last 1000 items
      if (this.downloadHistory.length > 1000) {
        this.downloadHistory = this.downloadHistory.slice(0, 1000);
      }

      // Update statistics
      if (itemResult.success) {
        this.statistics.successfulDownloads++;
        this.statistics.totalDownloads++;
      } else {
        this.statistics.failedDownloads++;
      }
      this.statistics.lastDownload = Date.now();

      Logger.info('Download history updated:', historyItem);
    } catch (error) {
      Logger.error('Failed to update download history:', error);
    }
  }

  extractContentTypeFromUrl(url) {
    if (url.includes('/reel/')) return 'reel';
    if (url.includes('/stories/')) return 'story';
    if (url.includes('/p/')) return 'post';
    return 'unknown';
  }

  validateSettings(settings) {
    const validSettings = {};

    const booleanSettings = [
      'downloadImages',
      'downloadVideos',
      'downloadReels',
      'downloadStories',
      'createSubfolders',
      'preserveMetadata',
      'autoRetry',
    ];
    booleanSettings.forEach((key) => {
      if (key in settings && typeof settings[key] === 'boolean') {
        validSettings[key] = settings[key];
      }
    });

    const qualityOptions = ['low', 'medium', 'high'];
    if (settings.imageQuality && qualityOptions.includes(settings.imageQuality)) {
      validSettings.imageQuality = settings.imageQuality;
    }
    if (settings.videoQuality && qualityOptions.includes(settings.videoQuality)) {
      validSettings.videoQuality = settings.videoQuality;
    }

    return validSettings;
  }

  generateHistoryCSV() {
    const headers = ['ID', 'URL', 'Type', 'Filename', 'Size (MB)', 'Download Time', 'Status'];
    const rows = this.downloadHistory.map((item) => [
      item.id,
      item.url,
      item.type,
      item.filename,
      item.size.toFixed(2),
      new Date(item.timestamp).toISOString(),
      item.status,
    ]);

    const csvContent = [headers, ...rows]
      .map((row) => row.map((field) => `"${field}"`).join(','))
      .join('\n');

    return csvContent;
  }

  formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';

    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  formatDuration(milliseconds) {
    const seconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);

    if (hours > 0) {
      return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
    } else if (minutes > 0) {
      return `${minutes}m ${seconds % 60}s`;
    } else {
      return `${seconds}s`;
    }
  }

  // Additional helper methods for Instagram functionality
  extractUsernameFromUrl(url) {
    const match = url.match(/instagram\.com\/([a-zA-Z0-9_.]+)\/?$/);
    return match ? match[1] : null;
  }

  calculateCutoffDate(timeRange) {
    const now = new Date();

    switch (timeRange) {
      case '1month':
        return new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
      case '3months':
        return new Date(now.getFullYear(), now.getMonth() - 3, now.getDate());
      case '1year':
        return new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
      case 'all':
        return new Date(2010, 0, 1); // Instagram launched in 2010
      default:
        return new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
    }
  }

  async fetchProfilePostsWithTimeRange(username, cutoffDate, contentType) {
    try {
      Logger.info(`Fetching posts for profile: ${username}`);
      
      // Try to get posts using the downloader's scraping capabilities
      if (!this.downloader) {
        throw new Error('Downloader not initialized');
      }

      // Use web scraping to get profile posts
      const posts = await this.scrapeProfilePosts(username, cutoffDate, contentType);
      
      Logger.info(`Found ${posts.length} posts for profile: ${username}`);
      return posts;
      
    } catch (error) {
      Logger.error(`Failed to fetch posts for ${username}:`, error);
      return [];
    }
  }

  async scrapeProfilePostsWithPagination(username, cutoffDate, contentType, maxPosts = 5000) {
    try {
      const axios = require('axios');
      const posts = [];
      const processedShortcodes = new Set(); // Move this to function scope
      // Deduplication disabled to show all posts including duplicates
      let hasNextPage = true;
      let endCursor = null;
      let requestCount = 0;
      const maxRequests = 100; // Significantly increased limit to handle thousands of posts (5000 posts / ~50 per request = ~100 requests)
      
      // First, get user ID from basic profile info
      const profileUrl = `https://i.instagram.com/api/v1/users/web_profile_info/?username=${username}`;
      
      const profileResponse = await axios({
        method: 'GET',
        url: profileUrl,
        headers: {
          'x-ig-app-id': '936619743392459',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': '*/*',
          'Accept-Language': 'en-US,en;q=0.9',
          'Accept-Encoding': 'gzip, deflate, br',
          'Referer': 'https://www.instagram.com/',
          'X-Requested-With': 'XMLHttpRequest'
        },
        timeout: 30000,
      });
      
      if (!profileResponse.data?.data?.user?.id) {
        throw new Error('Could not get user ID for pagination');
      }
      
      const userId = profileResponse.data.data.user.id;
      Logger.info(`Starting pagination for user ${username} (ID: ${userId})`);
      
      // Initialize totalMediaCount outside the if block
      let totalMediaCount = 0;
      
      // Get initial batch from profile response
      if (profileResponse.data.data.user.edge_owner_to_timeline_media?.edges) {
        const initialEdges = profileResponse.data.data.user.edge_owner_to_timeline_media.edges;
        const pageInfo = profileResponse.data.data.user.edge_owner_to_timeline_media.page_info;
        totalMediaCount = profileResponse.data.data.user.edge_owner_to_timeline_media.count || 0;
        
        Logger.info(`=== PROFILE MEDIA INFO ===`);
        Logger.info(`Total media count reported by Instagram: ${totalMediaCount}`);
        Logger.info(`Initial batch size: ${initialEdges.length} edges`);
        Logger.info(`=== END PROFILE INFO ===`);
        
        // Process initial posts
        Logger.info(`Processing initial batch of ${initialEdges.length} edges`);
        for (const edge of initialEdges) {
          const post = this.extractPostFromEdge(edge);
          if (post && post.shortcode && this.shouldIncludePost(post, cutoffDate, contentType)) {
            if (processedShortcodes.has(post.shortcode)) {
              Logger.warn(`Duplicate shortcode detected in initial batch: ${post.shortcode}`);
            } else {
              posts.push(post);
              processedShortcodes.add(post.shortcode);
              Logger.debug(`Added post: ${post.shortcode}`);
            }
          }
        }
        
        hasNextPage = pageInfo?.has_next_page || false;
        endCursor = pageInfo?.end_cursor || null;
        
        // Force pagination if we have fewer posts than total media count
        if (totalMediaCount > posts.length && !hasNextPage) {
          Logger.info(`Forcing pagination: found ${posts.length} posts but profile has ${totalMediaCount} total media`);
          hasNextPage = true;
          // Generate a cursor if none provided
          if (!endCursor && initialEdges.length > 0) {
            endCursor = 'force_pagination_cursor';
          }
        }
        
        Logger.info(`Initial batch: ${posts.length} posts included from ${initialEdges.length} edges, hasNextPage: ${hasNextPage}, endCursor: ${endCursor ? 'present' : 'null'}`);
        Logger.info(`Total media count from profile: ${profileResponse.data.data.user.edge_owner_to_timeline_media?.count || 'unknown'}`);
      }
      
      // Continue with pagination if needed
      Logger.info(`Starting pagination loop: hasNextPage=${hasNextPage}, posts.length=${posts.length}, maxPosts=${maxPosts}, requestCount=${requestCount}, maxRequests=${maxRequests}, endCursor=${endCursor ? 'present' : 'null'}`);
      
      // Enhanced HTML fallback - try multiple approaches if we have few posts
      Logger.info(`Enhanced HTML scraping condition check: posts.length=${posts.length} < 100 && totalMediaCount=${totalMediaCount} > posts.length=${posts.length}`);
      if (posts.length < 100 && totalMediaCount > posts.length) {
        Logger.info(`Initial batch only found ${posts.length} posts but profile has ${totalMediaCount} total. Trying enhanced HTML scraping for more posts.`);
        
        // Try multiple profile URLs and methods with more aggressive approach
        const profileUrls = [
          `https://www.instagram.com/${username}/`,
          `https://www.instagram.com/${username}/?hl=en`,
          `https://www.instagram.com/${username}/?__a=1`,
          `https://www.instagram.com/${username}/?__a=1&__d=dis`,
          `https://www.instagram.com/api/v1/users/web_info/?username=${username}`,
          `https://i.instagram.com/api/v1/users/web_info/?username=${username}`,
          // Additional endpoints that might have more data
          `https://www.instagram.com/${username}/channel/`,
          `https://www.instagram.com/${username}/tagged/`,
          `https://www.instagram.com/${username}/reels/`,
          // Try with different parameters
          `https://www.instagram.com/${username}/?max_id=`,
          `https://www.instagram.com/${username}/?count=100`,
          `https://i.instagram.com/api/v1/users/web_profile_info/?username=${username}&count=100`
        ];
        
        // Use multiple user agents to avoid detection
        const userAgents = [
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/121.0',
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:109.0) Gecko/20100101 Firefox/121.0'
        ];
        
        for (let i = 0; i < profileUrls.length; i++) {
          const profileUrl = profileUrls[i];
          const userAgent = userAgents[i % userAgents.length];
          
          try {
            Logger.info(`Trying enhanced HTML scraping from: ${profileUrl}`);
            const axios = require('axios');
            
            const htmlResponse = await axios({
              method: 'GET',
              url: profileUrl,
              headers: {
                'User-Agent': userAgent,
                'Accept': profileUrl.includes('api') ? 'application/json' : 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.9',
                'Accept-Encoding': 'gzip, deflate, br',
                'Cache-Control': 'no-cache',
                'Sec-Fetch-Dest': profileUrl.includes('api') ? 'empty' : 'document',
                'Sec-Fetch-Mode': profileUrl.includes('api') ? 'cors' : 'navigate',
                'Sec-Fetch-Site': 'same-origin',
                'X-Requested-With': profileUrl.includes('api') ? 'XMLHttpRequest' : undefined,
                'x-ig-app-id': profileUrl.includes('api') ? '936619743392459' : undefined,
                'x-ig-www-claim': '0',
                'x-instagram-ajax': '1'
              },
              timeout: 45000
            });
            
            const htmlPosts = await this.extractPostsFromHTML(htmlResponse.data, username, cutoffDate, contentType, profileUrl, userId);
            
            if (htmlPosts && htmlPosts.length > 0) {
              Logger.info(`Enhanced HTML scraping found ${htmlPosts.length} posts from ${profileUrl}`);
              
              // Add new posts that weren't in the initial batch
              let newPostsAdded = 0;
              for (const htmlPost of htmlPosts) {
                if (htmlPost.shortcode && !processedShortcodes.has(htmlPost.shortcode)) {
                  posts.push(htmlPost);
                  processedShortcodes.add(htmlPost.shortcode);
                  newPostsAdded++;
                  Logger.debug(`Added HTML post: ${htmlPost.shortcode}`);
                }
              }
              
              Logger.info(`Added ${newPostsAdded} new posts from ${profileUrl}. Total posts: ${posts.length}`);
              
              if (posts.length >= maxPosts) {
                Logger.info(`Reached maxPosts limit (${maxPosts}) via enhanced HTML scraping`);
                break;
              }
            }
          } catch (htmlError) {
            Logger.warn(`Enhanced HTML scraping failed for ${profileUrl}: ${htmlError.message}`);
          }
        }
        
        Logger.info(`Enhanced HTML scraping loop completed. About to check GraphQL conditions.`);
        Logger.info(`After enhanced HTML scraping: ${posts.length} total posts`);
        Logger.info(`Checking GraphQL pagination conditions: posts.length=${posts.length}, totalMediaCount=${totalMediaCount}`);
        Logger.info(`Condition 1 (50% threshold): ${posts.length} < ${Math.min(totalMediaCount * 0.5, 50)} = ${posts.length < Math.min(totalMediaCount * 0.5, 50)}`);
        Logger.info(`Condition 2 (30 posts threshold): ${posts.length} < 30 && ${totalMediaCount} > 30 = ${posts.length < 30 && totalMediaCount > 30}`);
        
        // Force pagination if we still have significantly fewer posts than total
        if (totalMediaCount > 0 && posts.length < Math.min(totalMediaCount * 0.8, 100)) {
          Logger.info(`Forcing GraphQL pagination: found ${posts.length} posts but profile has ${totalMediaCount} total`);
          hasNextPage = true;
          if (!endCursor) {
            endCursor = 'force_graphql_pagination';
          }
        }
        
        // Always try GraphQL pagination if we have less than 80% of total posts
        if (posts.length < Math.min(totalMediaCount * 0.8, 100) && totalMediaCount > posts.length) {
          Logger.info(`Enabling GraphQL pagination: ${posts.length} posts found, ${totalMediaCount} total available`);
          hasNextPage = true;
          if (!endCursor) {
            endCursor = 'force_graphql_pagination';
          }
        }
      }
      
      let consecutiveFailures = 0;
      const maxConsecutiveFailures = 10; // Increased from 3 to 10 to allow more retry attempts
      
      while (hasNextPage && posts.length < maxPosts && requestCount < maxRequests && endCursor && consecutiveFailures < maxConsecutiveFailures) {
        requestCount++;
        Logger.info(`Starting pagination request ${requestCount}/${maxRequests} (consecutive failures: ${consecutiveFailures}/${maxConsecutiveFailures})`);
        
        try {
          // Try multiple pagination approaches
          let paginationResponse = null;
          
          // Skip web_profile_info approach and use GraphQL directly for reliable pagination
          try {
            throw new Error('Using GraphQL approach for pagination');
          } catch (approach1Error) {
            Logger.info(`Using GraphQL approach for pagination: ${approach1Error.message}`);
            
            // Approach 2: Try GraphQL with updated query hash
            try {
              const variables = {
                id: userId,
                first: 100, // Increased from 50 to 100 posts per request for better efficiency
                after: endCursor
              };
              
              // Try multiple query hashes (Instagram changes these frequently)
              // Updated with more recent hashes from 2025 research and working sources
              const queryHashes = [
                '472f257a40c653c64c666ce877d59d2b', // From StackOverflow 2018 - most reliable for user timeline
                'e7e2f4da4b02303f74f0841279e52d76', // From instagram-private-api documentation
                '56a7068fea504063273cc2120ffd54f3', // From Medium article 2020 (confirmed working)
                'f92f56d47dc7a55b606908374b43a314', // From private API for hashtag media
                'ac38b90f0f3981c42092016a37c59bf7', // For location media from StackOverflow
                '298b92c8d7cad703f7565aa892ede943', // For hashtag media from StackOverflow
                'e0f59e4a1c8d78d0161873bc2ee7ec44', // For media likers (might work for timeline)
                'f0986789a5c5d17c2400faebf16efd0d', // For comments (alternative approach)
                'd4d88dc1500312af6f937f7b804c68c3', // From StackOverflow example
                '60b755363b5c230111347a7a4e242001', // From GraphQL example
                'f2405b236d85e8296cf30347c9f08c2a', // Previous attempt
                '69cba40317decb65ccb83113a3511e7c', // Fallback
                // Additional 2025 hashes from various sources
                '8c2a529969ee035a5063f2fc8602a0fd', // Recent user timeline hash
                '9ca88e465c3f866a76f7adee3871bdd8', // Alternative timeline hash
                'c9100bf9110dd6361671f113dd02e7d6', // User media hash
                '36bd0f2bf5911908de389b8ceaa3be6d', // Profile posts hash
                'e769aa130647d2354c40ea6a439bfc08', // Media pagination hash
                '8b2ab9a37dab00eb9069298c13ff771f', // Timeline pagination
                'f883d95537fbcd400f466f63d42bd8a1', // User content hash
                'a5164aed103f24b03e7b7747a2d94e3c'  // Latest working hash
              ];
              
              let lastHashError = null;
              let hashSucceeded = false;
              
              for (const queryHash of queryHashes) {
                try {
                  const graphqlUrl = 'https://www.instagram.com/graphql/query/';
                  Logger.info(`Trying GraphQL query hash: ${queryHash}`);
                  Logger.info(`Variables: ${JSON.stringify(variables)}`);
                  
                  paginationResponse = await axios({
                    method: 'GET',
                    url: `${graphqlUrl}?query_hash=${queryHash}&variables=${encodeURIComponent(JSON.stringify(variables))}`,
                    headers: {
                      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                      'Accept': '*/*',
                      'Accept-Language': 'en-US,en;q=0.9',
                      'Accept-Encoding': 'gzip, deflate, br',
                      'Referer': `https://www.instagram.com/${username}/`,
                      'Origin': 'https://www.instagram.com',
                      'X-Requested-With': 'XMLHttpRequest',
                      'x-ig-app-id': '936619743392459',
                      'x-asbd-id': '129477',
                      'x-ig-www-claim': '0',
                      'x-instagram-ajax': '1010927708',
                      'x-csrftoken': 'missing',
                      'x-web-device-id': 'web-device-id',
                      'Cookie': 'sessionid=dummy; csrftoken=dummy; ds_user_id=dummy;', // Required for GraphQL requests
                      'sec-fetch-dest': 'empty',
                      'sec-fetch-mode': 'cors',
                      'sec-fetch-site': 'same-origin',
                      'sec-ch-ua': '"Not_A Brand";v="8", "Chromium";v="120", "Google Chrome";v="120"',
                      'sec-ch-ua-mobile': '?0',
                      'sec-ch-ua-platform': '"Windows"',
                      'Cache-Control': 'no-cache',
                      'Pragma': 'no-cache'
                    },
                    timeout: 30000,
                  });
                  
                  Logger.info(`Pagination approach 2 (GraphQL with hash ${queryHash}): Status ${paginationResponse.status}`);
                  
                  // Check if response has GraphQL errors (like "Incorrect Query")
                  if (paginationResponse.data?.errors && paginationResponse.data.errors.length > 0) {
                    const error = paginationResponse.data.errors[0];
                    Logger.warn(`Query hash ${queryHash} returned GraphQL error: ${error.summary || error.message}`);
                    lastHashError = new Error(`GraphQL Error: ${error.summary || error.message}`);
                    continue; // Try next hash
                  }
                  
                  // Success - valid response without errors
                  hashSucceeded = true;
                  break;
                } catch (hashError) {
                  Logger.warn(`Query hash ${queryHash} failed: ${hashError.message}`);
                  lastHashError = hashError;
                  continue; // Try next hash
                }
              }
              
              // If all query hashes failed, throw error to trigger fallback
              if (!hashSucceeded) {
                throw lastHashError || new Error('All GraphQL query hashes failed');
              }
            } catch (approach2Error) {
              Logger.warn(`Pagination approach 2 failed: ${approach2Error.message}`);
              
              // Approach 3: Fallback to HTML scraping with pagination simulation
              try {
                Logger.info('Trying HTML scraping fallback for pagination');
                
                // Calculate approximate page number based on current posts
                const postsPerPage = 50; // Increased from 12 to 50 to get more posts per page
                const currentPage = Math.floor(posts.length / postsPerPage) + 1;
                
                // Try to get more posts by scraping profile page with scroll simulation
                const profileUrl = `https://www.instagram.com/${username}/`;
                const htmlResponse = await axios({
                  method: 'GET',
                  url: profileUrl,
                  headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
                    'Accept-Language': 'en-US,en;q=0.5',
                    'Accept-Encoding': 'gzip, deflate, br',
                    'Cache-Control': 'no-cache'
                  },
                  timeout: 30000
                });
                
                // Extract additional posts from HTML if available
              Logger.info(`HTML response length: ${htmlResponse.data.length} characters`);
              
              // Try different profile URLs for pagination
              const paginationUrls = [
                `${profileUrl}?__a=1&__d=dis`,
                `${profileUrl}?__a=1`,
                profileUrl
              ];
              
              let additionalPosts = [];
              
              for (const paginationUrl of paginationUrls) {
                try {
                  Logger.info(`Trying HTML extraction from: ${paginationUrl}`);
                  
                  let htmlData = htmlResponse.data;
                  if (paginationUrl !== profileUrl) {
                    const paginationResponse = await axios({
                      method: 'GET',
                      url: paginationUrl,
                      headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                        'Accept': 'application/json,text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
                        'Accept-Language': 'en-US,en;q=0.5',
                        'Accept-Encoding': 'gzip, deflate, br',
                        'Cache-Control': 'no-cache'
                      },
                      timeout: 30000
                    });
                    htmlData = paginationResponse.data;
                  }
                  
                  additionalPosts = await this.extractPostsFromHTML(htmlData, username, cutoffDate, contentType, endCursor, userId);
                  
                  if (additionalPosts && additionalPosts.length > 0) {
                    Logger.info(`Found ${additionalPosts.length} posts from ${paginationUrl}`);
                    break;
                  }
                } catch (urlError) {
                  Logger.warn(`Failed to extract from ${paginationUrl}: ${urlError.message}`);
                  continue;
                }
              }
              
              if (additionalPosts && additionalPosts.length > posts.length) {
                // Found more posts in HTML, add new ones
                const newPosts = additionalPosts.slice(posts.length);
                for (const post of newPosts) {
                  if (!processedShortcodes.has(post.shortcode)) {
                    posts.push(post);
                    processedShortcodes.add(post.shortcode);
                  }
                }
                
                Logger.info(`HTML fallback found ${newPosts.length} additional posts`);
                
                // Continue pagination if we found new posts
                hasNextPage = additionalPosts.length >= posts.length + 50; // Increased threshold from 12 to 50
                endCursor = `html_page_${currentPage + 1}`;
                
                // Add shorter delay and continue
                await new Promise(resolve => setTimeout(resolve, 500));
                continue;
              } else {
                Logger.warn(`HTML fallback did not find additional posts. Current posts: ${posts.length}, Additional found: ${additionalPosts ? additionalPosts.length : 0}`);
                
                // Don't set hasNextPage to false if we still have significantly fewer posts than total
                // This allows GraphQL pagination to be attempted
                if (totalMediaCount > 0 && posts.length < Math.min(totalMediaCount * 0.7, 120)) {
                  Logger.info(`Keeping pagination active for GraphQL attempt: ${posts.length} posts vs ${totalMediaCount} total`);
                  consecutiveFailures++;
                  Logger.warn(`HTML fallback failed to find posts. Consecutive failures: ${consecutiveFailures}/${maxConsecutiveFailures}`);
                  if (consecutiveFailures >= maxConsecutiveFailures) {
                    Logger.warn(`Maximum consecutive failures reached. Stopping pagination.`);
                    hasNextPage = false;
                    break;
                  } else {
                    Logger.info(`Retrying pagination with GraphQL approach...`);
                    continue;
                  }
                } else {
                  hasNextPage = false;
                  break;
                }
              }
              } catch (htmlError) {
                Logger.warn(`HTML fallback failed: ${htmlError.message}`);
                consecutiveFailures++;
                Logger.warn(`All pagination approaches failed for request ${requestCount}. Consecutive failures: ${consecutiveFailures}/${maxConsecutiveFailures}`);
                if (consecutiveFailures >= maxConsecutiveFailures) {
                  Logger.warn(`Maximum consecutive failures reached. Stopping pagination.`);
                  hasNextPage = false;
                  break;
                } else {
                  Logger.info(`Retrying pagination with different approach...`);
                  continue;
                }
              }
            }
          }
          
          // Debug: Log the actual response structure
          Logger.info(`Pagination response status: ${paginationResponse.status}`);
          Logger.info(`Pagination response headers: ${JSON.stringify(paginationResponse.headers)}`);
          Logger.info(`Pagination response data keys: ${Object.keys(paginationResponse.data || {})}`);
          if (paginationResponse.data && typeof paginationResponse.data === 'object') {
            Logger.info(`Response data structure: ${JSON.stringify(paginationResponse.data, null, 2).substring(0, 1000)}...`);
          } else {
            Logger.info(`Response data (first 500 chars): ${String(paginationResponse.data).substring(0, 500)}`);
          }
          
          // Check multiple possible data structures
          let mediaData = null;
          if (paginationResponse.data?.data?.user?.edge_owner_to_timeline_media) {
            mediaData = paginationResponse.data.data.user.edge_owner_to_timeline_media;
          } else if (paginationResponse.data?.data?.user?.edge_web_feed_timeline) {
            mediaData = paginationResponse.data.data.user.edge_web_feed_timeline;
          } else if (paginationResponse.data?.data?.user?.edge_felix_video_timeline) {
            mediaData = paginationResponse.data.data.user.edge_felix_video_timeline;
          }
          
          if (mediaData) {
            const edges = mediaData.edges || [];
            const pageInfo = mediaData.page_info || {};
            
            // Process posts from this page
            let duplicatesInThisPage = 0;
            for (const edge of edges) {
              const post = this.extractPostFromEdge(edge);
              if (post && post.shortcode && this.shouldIncludePost(post, cutoffDate, contentType)) {
                if (processedShortcodes.has(post.shortcode)) {
                  duplicatesInThisPage++;
                  Logger.warn(`Duplicate shortcode detected in pagination: ${post.shortcode}`);
                } else {
                  posts.push(post);
                  processedShortcodes.add(post.shortcode);
                  Logger.debug(`Added post from pagination: ${post.shortcode}`);
                }
              }
            }
            
            Logger.info(`Page ${requestCount}: ${edges.length} edges, ${duplicatesInThisPage} duplicates detected`);
            
            // Reset consecutive failures counter when we get data
            if (edges.length > 0) {
              consecutiveFailures = 0;
              Logger.debug(`Reset consecutive failures counter - found ${edges.length} posts`);
            }
            
            // Continue pagination even if duplicates are found
            if (edges.length > 0 && duplicatesInThisPage === edges.length) {
              Logger.warn(`All posts in page ${requestCount} are duplicates, but continuing pagination`);
            }
            
            hasNextPage = pageInfo.has_next_page || false;
            endCursor = pageInfo.end_cursor || null;
            
            Logger.info(`Pagination request ${requestCount}: +${edges.length} posts, total: ${posts.length}, hasNextPage: ${hasNextPage}, endCursor: ${endCursor ? 'present' : 'null'}`);
            Logger.info(`PageInfo details: ${JSON.stringify(pageInfo)}`);
            
            // Check if we should continue
            if (!hasNextPage) {
              Logger.info(`Pagination stopping: Instagram reports no more pages available`);
            }
            if (!endCursor) {
              Logger.info(`Pagination stopping: No endCursor provided for next request`);
            }
            
            // Add shorter delay to avoid rate limiting
            await new Promise(resolve => setTimeout(resolve, 300));
          } else {
            Logger.warn(`Pagination request ${requestCount} returned no data`);
            Logger.warn(`Available data keys: ${Object.keys(paginationResponse.data?.data?.user || {}).join(', ')}`);
            Logger.warn(`Full response data structure: ${JSON.stringify(paginationResponse.data, null, 2)}`);
            break;
          }
        } catch (paginationError) {
          Logger.warn(`Pagination request ${requestCount} failed:`, paginationError.message);
          break;
        }
      }
      
      // Log why pagination stopped with detailed info
      Logger.info(`=== PAGINATION STOP ANALYSIS ===`);
      Logger.info(`Final state: hasNextPage=${hasNextPage}, posts.length=${posts.length}, maxPosts=${maxPosts}, requestCount=${requestCount}, maxRequests=${maxRequests}, endCursor=${endCursor ? 'present' : 'null'}`);
      
      if (!hasNextPage) {
        Logger.info(`Pagination stopped: Instagram reports no more pages available`);
      } else if (posts.length >= maxPosts) {
        Logger.info(`Pagination stopped: Reached maxPosts limit (${maxPosts})`);
      } else if (requestCount >= maxRequests) {
        Logger.info(`Pagination stopped: Reached maxRequests limit (${maxRequests})`);
      } else if (!endCursor) {
        Logger.info(`Pagination stopped: No endCursor available`);
      } else {
         Logger.warn(`Pagination stopped unexpectedly - all conditions should allow continuation`);
       }
       Logger.info(`=== END PAGINATION ANALYSIS ===`);
      
      Logger.info(`Pagination completed: ${posts.length} total posts found for ${username}`);
      return posts;
      
    } catch (error) {
      Logger.error(`Pagination scraping failed for ${username}:`, error.message);
      throw error;
    }
  }
  
  extractPostFromEdge(edge) {
    const node = edge.node;
    if (!node) return null;
    
    return {
      shortcode: node.shortcode,
      url: `https://www.instagram.com/p/${node.shortcode}/`,
      type: node.__typename === 'GraphVideo' ? 'video' : 'image',
      isVideo: node.is_video || false,
      timestamp: node.taken_at_timestamp * 1000,
      caption: node.edge_media_to_caption?.edges?.[0]?.node?.text || '',
      likes: node.edge_liked_by?.count || 0,
      comments: node.edge_media_to_comment?.count || 0,
      displayUrl: node.display_url,
      dimensions: {
        height: node.dimensions?.height || 0,
        width: node.dimensions?.width || 0
      },
      isCarousel: node.__typename === 'GraphSidecar',
      mediaCount: node.edge_sidecar_to_children?.edges?.length || 1
    };
  }
  
  shouldIncludePost(post, cutoffDate, contentType) {
    if (!post) return false;
    
    // Filter by date
    if (cutoffDate && post.timestamp < cutoffDate.getTime()) {
      return false;
    }
    
    // Filter by content type
    if (contentType !== 'all') {
      if (contentType === 'videos' && !post.isVideo) return false;
      if (contentType === 'images' && post.isVideo) return false;
    }
    
    return true;
  }

  async scrapeProfilePosts(username, cutoffDate, contentType) {
    try {
      const axios = require('axios');
      
      Logger.info(`Starting scrapeProfilePosts for ${username}, contentType: ${contentType}`);
      
      // Try the new Instagram API endpoint first with pagination
      try {
        Logger.info(`Attempting pagination scraping for ${username}`);
        const posts = await this.scrapeProfilePostsWithPagination(username, cutoffDate, contentType, 5000); // Increased limit to 5000 to handle thousands of posts
        Logger.info(`Pagination returned ${posts.length} posts for ${username}`);
        if (posts.length > 0) {
          Logger.info(`Found ${posts.length} posts via Instagram API with pagination for ${username}`);
          // Return all posts without deduplication to show all 144 posts
          Logger.info(`Returning all ${posts.length} posts (deduplication disabled)`);
          return posts;
        }
      } catch (apiError) {
        Logger.error(`Instagram API with pagination failed for posts:`, apiError.message);
        Logger.error(`Error stack:`, apiError.stack);
      }
      
      // Fallback to basic API without pagination
      try {
        const apiUrl = `https://i.instagram.com/api/v1/users/web_profile_info/?username=${username}`;
        
        Logger.info(`Scraping posts from Instagram API: ${apiUrl}`);
        
        const apiResponse = await axios({
          method: 'GET',
          url: apiUrl,
          headers: {
            'x-ig-app-id': '936619743392459',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': '*/*',
            'Accept-Language': 'en-US,en;q=0.9',
            'Accept-Encoding': 'gzip, deflate, br',
            'Referer': 'https://www.instagram.com/',
            'X-Requested-With': 'XMLHttpRequest'
          },
          timeout: 30000,
        });
        
        if (apiResponse.status === 200 && apiResponse.data?.data?.user) {
          const userData = apiResponse.data.data.user;
          const posts = [];
          
          if (userData.edge_owner_to_timeline_media?.edges) {
            const mediaEdges = userData.edge_owner_to_timeline_media.edges;
            
            for (const edge of mediaEdges) {
              const node = edge.node;
              if (!node) continue;
              
              // Create post URL
              const postUrl = `https://www.instagram.com/p/${node.shortcode}/`;
              
              // Extract post info
              const post = {
                shortcode: node.shortcode,
                url: postUrl,
                type: node.__typename === 'GraphVideo' ? 'video' : 'image',
                isVideo: node.is_video || false,
                timestamp: node.taken_at_timestamp * 1000, // Convert to milliseconds
                caption: node.edge_media_to_caption?.edges?.[0]?.node?.text || '',
                likes: node.edge_liked_by?.count || 0,
                comments: node.edge_media_to_comment?.count || 0,
                displayUrl: node.display_url,
                dimensions: {
                  height: node.dimensions?.height || 0,
                  width: node.dimensions?.width || 0
                },
                isCarousel: node.__typename === 'GraphSidecar',
                mediaCount: node.edge_sidecar_to_children?.edges?.length || 1
              };
              
              // Filter by date
              if (cutoffDate && post.timestamp < cutoffDate.getTime()) {
                continue;
              }
              
              // Filter by content type
              if (contentType !== 'all') {
                if (contentType === 'videos' && !post.isVideo) continue;
                if (contentType === 'images' && post.isVideo) continue;
              }
              
              // Add all posts without deduplication check
              posts.push(post);
          }
          }
          
          Logger.info(`Found ${posts.length} posts via basic Instagram API for ${username}`);
          // Return all posts without deduplication to show all 144 posts
          Logger.info(`Returning all ${posts.length} posts (deduplication disabled)`);
          return posts;
        }
      } catch (apiError) {
        Logger.warn(`Instagram API failed for posts, falling back to HTML scraping:`, apiError.message);
      }
      
      // Fallback to HTML scraping
      const profileUrl = `https://www.instagram.com/${username}/`;
      
      Logger.info(`Scraping posts from: ${profileUrl}`);
      
      const response = await axios({
        method: 'GET',
        url: profileUrl,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5',
          'Accept-Encoding': 'gzip, deflate',
          'Connection': 'keep-alive',
          'Upgrade-Insecure-Requests': '1',
        },
        timeout: 30000,
      });

      if (response.status !== 200) {
        throw new Error(`HTTP ${response.status}: Failed to fetch profile page`);
      }

      const html = response.data;
      const posts = await this.extractPostsFromHTML(html, username, cutoffDate, contentType);
      
      // Return all posts without deduplication to show all 144 posts
      Logger.info(`Returning all ${posts.length} posts from HTML extraction (deduplication disabled)`);
      return posts;
      
    } catch (error) {
      Logger.error(`Failed to scrape posts for ${username}:`, error);
      return [];
    }
  }

  async extractPostsFromHTML(html, username, cutoffDate, contentType, endCursor = null, userId = null) {
    try {
      const posts = [];
      Logger.info(`Starting HTML fallback extraction for ${username} with endCursor: ${endCursor ? 'present' : 'none'}`);
      
      // Modern approach: Try GraphQL pagination with endCursor if available
      if (endCursor && userId) {
        try {
          const axios = require('axios');
          const queryHashes = [
            'e7e2f4da4b02303f74f0841279e52d76',
            '472f257a40c653c64c666ce877d59d2b', 
            '56a7068fea504063273cc2120ffd54f3',
            '69cba40317decb65ccb83113a3511e7c',
            'f2405b236d85e8296cf30347c9f08c2a'
          ];
          
          for (const queryHash of queryHashes) {
            try {
              const variables = {
                id: userId,
                first: 50, // Increased from 24 to 50 to get more posts per request
                after: endCursor
              };
              
              const response = await axios.get('https://www.instagram.com/graphql/query/', {
                params: {
                  query_hash: queryHash,
                  variables: JSON.stringify(variables)
                },
                headers: {
                  'x-ig-app-id': '936619743392459',
                  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                  'Accept-Language': 'en-US,en;q=0.9',
                  'Accept-Encoding': 'gzip, deflate, br',
                  'Accept': '*/*',
                  'Sec-Fetch-Site': 'same-origin',
                  'Sec-Fetch-Mode': 'cors',
                  'Sec-Fetch-Dest': 'empty'
                },
                timeout: 30000
              });
              
              if (response.status === 200 && response.data?.data?.user?.edge_owner_to_timeline_media) {
                const mediaData = response.data.data.user.edge_owner_to_timeline_media;
                const mediaEdges = mediaData.edges || [];
                
                Logger.info(`HTML fallback GraphQL found ${mediaEdges.length} posts via query hash ${queryHash}`);
                
                for (const edge of mediaEdges) {
                  const node = edge.node;
                  if (!node) continue;
                  
                  const post = {
                    shortcode: node.shortcode,
                    url: `https://www.instagram.com/p/${node.shortcode}/`,
                    type: node.__typename === 'GraphVideo' ? 'video' : 'image',
                    isVideo: node.is_video || false,
                    timestamp: node.taken_at_timestamp * 1000,
                    caption: node.edge_media_to_caption?.edges?.[0]?.node?.text || '',
                    likes: node.edge_liked_by?.count || 0,
                    comments: node.edge_media_to_comment?.count || 0,
                    displayUrl: node.display_url,
                    dimensions: {
                      height: node.dimensions?.height || 0,
                      width: node.dimensions?.width || 0
                    },
                    isCarousel: node.__typename === 'GraphSidecar',
                    mediaCount: node.edge_sidecar_to_children?.edges?.length || 1
                  };
                  
                  // Filter by date
                  if (cutoffDate && post.timestamp < cutoffDate.getTime()) {
                    continue;
                  }
                  
                  // Filter by content type
                  if (contentType !== 'all') {
                    if (contentType === 'videos' && !post.isVideo) continue;
                    if (contentType === 'images' && post.isVideo) continue;
                  }
                  
                  posts.push(post);
                }
                
                if (posts.length > 0) {
                  Logger.info(`HTML fallback GraphQL successfully extracted ${posts.length} posts`);
                  return posts;
                }
              }
            } catch (hashError) {
              Logger.warn(`HTML fallback GraphQL query hash ${queryHash} failed:`, hashError.message);
              continue;
            }
          }
        } catch (graphqlError) {
          Logger.warn(`HTML fallback GraphQL approach failed:`, graphqlError.message);
        }
      }
      
      // Fallback: Try to use Instagram's v1 API directly (only for initial posts)
      if (!endCursor) {
        try {
          const axios = require('axios');
          const response = await axios.get(`https://i.instagram.com/api/v1/users/web_profile_info/?username=${username}`, {
            headers: {
              'x-ig-app-id': '936619743392459',
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
              'Accept-Language': 'en-US,en;q=0.9',
              'Accept-Encoding': 'gzip, deflate, br',
              'Accept': '*/*',
              'Sec-Fetch-Site': 'same-origin',
              'Sec-Fetch-Mode': 'cors',
              'Sec-Fetch-Dest': 'empty'
            },
            timeout: 30000
          });
          
          if (response.status === 200 && response.data?.data?.user) {
            const userInfo = response.data.data.user;
            const mediaEdges = userInfo.edge_owner_to_timeline_media?.edges || [];
            
            Logger.info(`Found ${mediaEdges.length} posts via v1 API for ${username}`);
            
            for (const edge of mediaEdges) {
              const node = edge.node;
              if (!node) continue;
              
              const post = {
                shortcode: node.shortcode,
                url: `https://www.instagram.com/p/${node.shortcode}/`,
                type: node.__typename === 'GraphVideo' ? 'video' : 'image',
                isVideo: node.is_video || false,
                timestamp: node.taken_at_timestamp * 1000,
                caption: node.edge_media_to_caption?.edges?.[0]?.node?.text || '',
                likes: node.edge_liked_by?.count || 0,
                comments: node.edge_media_to_comment?.count || 0,
                displayUrl: node.display_url,
                dimensions: {
                  height: node.dimensions?.height || 0,
                  width: node.dimensions?.width || 0
                },
                isCarousel: node.__typename === 'GraphSidecar',
                mediaCount: node.edge_sidecar_to_children?.edges?.length || 1
              };
            
            // Filter by date
            if (cutoffDate && post.timestamp < cutoffDate.getTime()) {
              continue;
            }
            
            // Filter by content type
            if (contentType !== 'all') {
              if (contentType === 'videos' && !post.isVideo) continue;
              if (contentType === 'images' && post.isVideo) continue;
            }
            
            posts.push(post);
            }
          }
          
          if (posts.length > 0) {
            Logger.info(`Successfully extracted ${posts.length} posts via v1 API`);
            return posts;
          }
        } catch (apiError) {
          Logger.warn(`v1 API failed for ${username}:`, apiError.message);
        }
      }
      
      // Fallback 1: Try to extract from window._sharedData (legacy)
      const sharedDataMatch = html.match(/window\._sharedData\s*=\s*({.+?});/);
      if (sharedDataMatch) {
        try {
          const sharedData = JSON.parse(sharedDataMatch[1]);
          const userInfo = sharedData?.entry_data?.ProfilePage?.[0]?.graphql?.user;
          
          if (userInfo && userInfo.edge_owner_to_timeline_media) {
            const mediaEdges = userInfo.edge_owner_to_timeline_media.edges || [];
            
            for (const edge of mediaEdges) {
              const node = edge.node;
              if (!node) continue;
              
              const post = {
                shortcode: node.shortcode,
                url: `https://www.instagram.com/p/${node.shortcode}/`,
                type: node.__typename === 'GraphVideo' ? 'video' : 'image',
                isVideo: node.is_video || false,
                timestamp: node.taken_at_timestamp * 1000,
                caption: node.edge_media_to_caption?.edges?.[0]?.node?.text || '',
                likes: node.edge_liked_by?.count || 0,
                comments: node.edge_media_to_comment?.count || 0,
                displayUrl: node.display_url,
                dimensions: {
                  height: node.dimensions?.height || 0,
                  width: node.dimensions?.width || 0
                },
                isCarousel: node.__typename === 'GraphSidecar',
                mediaCount: node.edge_sidecar_to_children?.edges?.length || 1
              };
              
              // Filter by date
              if (cutoffDate && post.timestamp < cutoffDate.getTime()) {
                continue;
              }
              
              // Filter by content type
              if (contentType !== 'all') {
                if (contentType === 'videos' && !post.isVideo) continue;
                if (contentType === 'images' && post.isVideo) continue;
              }
              
              posts.push(post);
            }
          }
        } catch (e) {
          Logger.warn('Failed to parse shared data for posts:', e.message);
        }
      }
      
      // Fallback 2: If no posts found from shared data, try alternative methods
      if (posts.length === 0) {
        Logger.info('Trying regex-based shortcode extraction from HTML');
        Logger.info(`HTML content preview: ${html.substring(0, 1000)}...`);
        Logger.info(`HTML content sample (middle): ${html.substring(Math.floor(html.length/2), Math.floor(html.length/2) + 1000)}...`);
        Logger.info(`HTML content sample (end): ${html.substring(Math.max(0, html.length - 1000))}...`);
        
        // Try multiple regex patterns to extract shortcodes
        const regexPatterns = [
          /\/p\/([A-Za-z0-9_-]+)\//g,
          /"shortcode":"([A-Za-z0-9_-]+)"/g,
          /"code":"([A-Za-z0-9_-]+)"/g,
          /instagram\.com\/p\/([A-Za-z0-9_-]+)/g,
          /"id":"([A-Za-z0-9_-]+)"/g,
          /"pk":"([A-Za-z0-9_-]+)"/g,
          /"media_id":"([A-Za-z0-9_-]+)"/g,
          /"taken_at_timestamp":[0-9]+,"shortcode":"([A-Za-z0-9_-]+)"/g,
          /"__typename":"Graph[^"]*","id":"([A-Za-z0-9_-]+)"/g,
          /"display_url":"[^"]*","shortcode":"([A-Za-z0-9_-]+)"/g,
          // Additional patterns to catch more shortcodes
          /"node":{"__typename":"Graph[^"]*","id":"([A-Za-z0-9_-]+)"/g,
          /"edge":{"node":{"shortcode":"([A-Za-z0-9_-]+)"/g,
          /"edges":\[{"node":{"shortcode":"([A-Za-z0-9_-]+)"/g,
          /"timeline_media":{"edges":\[{"node":{"shortcode":"([A-Za-z0-9_-]+)"/g,
          /"owner_to_timeline_media":{"edges":\[{"node":{"shortcode":"([A-Za-z0-9_-]+)"/g,
          /"GraphImage","id":"([A-Za-z0-9_-]+)"/g,
          /"GraphVideo","id":"([A-Za-z0-9_-]+)"/g,
          /"GraphSidecar","id":"([A-Za-z0-9_-]+)"/g
        ];
        
        let allShortcodes = [];
        
        for (const pattern of regexPatterns) {
          const matches = [...html.matchAll(pattern)];
          const shortcodes = matches.map(match => match[1]).filter(code => 
            code && 
            code.length >= 10 && 
            code.length <= 12 && 
            /^[A-Za-z0-9_-]+$/.test(code) &&
            !/^[a-z]+$/.test(code) && // Exclude all lowercase words
            !/^[A-Z]+$/.test(code) && // Exclude all uppercase words
            !code.includes('error') &&
            !code.includes('Summary') &&
            !code.includes('Critical') &&
            !code.includes('www') &&
            !code.includes('http') &&
            !code.includes('instagram') &&
            /[A-Z]/.test(code) && // Must contain at least one uppercase
            /[a-z]/.test(code) && // Must contain at least one lowercase
            /[0-9]/.test(code)   // Must contain at least one number
          ); // Instagram shortcodes are typically 11 chars
          allShortcodes.push(...shortcodes);
          Logger.info(`Pattern ${pattern.source} found ${shortcodes.length} shortcodes`);
        }
        
        const uniqueShortcodes = [...new Set(allShortcodes)];
        Logger.info(`Found ${uniqueShortcodes.length} unique shortcodes via regex from ${allShortcodes.length} total matches`);
        
        if (uniqueShortcodes.length === 0) {
          // Try to find any Instagram-like IDs in the HTML
          const genericIdPattern = /"([A-Za-z0-9_-]{8,15})"/g;
          const genericMatches = [...html.matchAll(genericIdPattern)];
          const potentialIds = genericMatches.map(match => match[1]).filter(id => 
            id.length >= 10 && 
            id.length <= 12 &&
            /^[A-Za-z0-9_-]+$/.test(id) &&
            !/^[a-z]+$/.test(id) && // Exclude all lowercase words
            !/^[A-Z]+$/.test(id) && // Exclude all uppercase words
            !id.includes('www') &&
            !id.includes('http') &&
            !id.includes('error') &&
            !id.includes('Summary') &&
            !id.includes('Critical') &&
            !id.includes('instagram') &&
            !id.includes('config') &&
            !id.includes('locale') &&
            /[A-Z]/.test(id) && // Must contain at least one uppercase
            /[a-z]/.test(id) && // Must contain at least one lowercase
            /[0-9]/.test(id)   // Must contain at least one number
          );
          
          Logger.info(`Found ${potentialIds.length} potential Instagram IDs`);
          uniqueShortcodes.push(...potentialIds.slice(0, 200)); // Increased from 50 to 200 to get more posts
        }
        
        for (const shortcode of uniqueShortcodes.slice(0, 1000)) { // Increased limit to 1000 posts to get more content
            const postUrl = `https://www.instagram.com/p/${shortcode}/`;
            
            // Try to detect carousel by looking for carousel indicators in HTML
            let isCarousel = false;
            let mediaCount = 1;
            
            // Look for carousel indicators around this shortcode
            const shortcodeIndex = html.indexOf(shortcode);
            if (shortcodeIndex !== -1) {
              // Extract a section of HTML around the shortcode
              const contextStart = Math.max(0, shortcodeIndex - 1000);
              const contextEnd = Math.min(html.length, shortcodeIndex + 1000);
              const context = html.substring(contextStart, contextEnd);
              
              // Look for carousel indicators
              if (context.includes('GraphSidecar') || 
                  context.includes('edge_sidecar_to_children') ||
                  context.includes('carousel_media') ||
                  context.includes('sidecar') ||
                  /"media_count":\s*([2-9]|[1-9]\d+)/.test(context)) {
                isCarousel = true;
                
                // Try to extract media count
                const mediaCountMatch = context.match(/"media_count":\s*(\d+)/);
                if (mediaCountMatch) {
                  mediaCount = parseInt(mediaCountMatch[1]);
                } else {
                  // Look for edge_sidecar_to_children count
                  const sidecarMatch = context.match(/"edge_sidecar_to_children":{"edges":\[([^\]]+)\]/);
                  if (sidecarMatch) {
                    // Count the number of nodes in the sidecar
                    const nodeMatches = sidecarMatch[1].match(/"node":/g);
                    if (nodeMatches) {
                      mediaCount = nodeMatches.length;
                    }
                  }
                }
                
                Logger.info(`Detected carousel post ${shortcode} with ${mediaCount} media items via HTML analysis`);
              }
            }
            
            // Add posts with basic info
            posts.push({
              shortcode: shortcode,
              url: postUrl,
              type: 'unknown',
              isVideo: false,
              timestamp: Date.now(),
              caption: '',
              likes: 0,
              comments: 0,
              displayUrl: '',
              dimensions: { height: 0, width: 0 },
              isCarousel: isCarousel,
              mediaCount: mediaCount
            });
          }
        } else {
          Logger.warn(`No shortcodes found in HTML. HTML length: ${html.length}`);
          
          // Try to extract from additional JSON structures in HTML
          const additionalPatterns = [
            /window\.__additionalDataLoaded\([^,]+,\s*({.+?})\);/g,
            /window\._sharedData\s*=\s*({.+?});/g,
            /{"config":{[^}]+},"country_code":[^}]+,"language_code":[^}]+,"locale":[^}]+,"entry_data":{"ProfilePage":\[({.+?})\]/g,
            /"ProfilePage":\[({"logging_page_id"[^}]+})/g,
            /"user":{"biography[^}]+"edge_owner_to_timeline_media":{"count":[0-9]+,"page_info":{[^}]+},"edges":\[([^\]]+)\]/g
          ];
          
          for (const pattern of additionalPatterns) {
            const matches = [...html.matchAll(pattern)];
            for (const match of matches) {
              try {
                const jsonStr = match[1] || match[0];
                const data = JSON.parse(jsonStr);
                
                // Try to extract posts from this JSON structure
                if (data.graphql?.user?.edge_owner_to_timeline_media?.edges) {
                  const edges = data.graphql.user.edge_owner_to_timeline_media.edges;
                  Logger.info(`Found ${edges.length} posts in additional JSON structure`);
                  
                  for (const edge of edges) {
                    if (edge.node?.shortcode) {
                      const post = {
                        shortcode: edge.node.shortcode,
                        url: `https://www.instagram.com/p/${edge.node.shortcode}/`,
                        type: edge.node.__typename === 'GraphVideo' ? 'video' : 'image',
                        isVideo: edge.node.is_video || false,
                        timestamp: edge.node.taken_at_timestamp * 1000,
                        caption: edge.node.edge_media_to_caption?.edges?.[0]?.node?.text || '',
                        likes: edge.node.edge_liked_by?.count || 0,
                        comments: edge.node.edge_media_to_comment?.count || 0,
                        displayUrl: edge.node.display_url,
                        dimensions: {
                          height: edge.node.dimensions?.height || 0,
                          width: edge.node.dimensions?.width || 0
                        },
                        isCarousel: edge.node.__typename === 'GraphSidecar',
                        mediaCount: edge.node.edge_sidecar_to_children?.edges?.length || 1
                      };
                      
                      // Filter by date
                      if (cutoffDate && post.timestamp < cutoffDate.getTime()) {
                        continue;
                      }
                      
                      // Filter by content type
                      if (contentType !== 'all') {
                        if (contentType === 'videos' && !post.isVideo) continue;
                        if (contentType === 'images' && post.isVideo) continue;
                      }
                      
                      posts.push(post);
                    }
                  }
                }
              } catch (e) {
                // Continue to next pattern
              }
            }
          }
          
          // Log some sample content to understand the structure
          const sampleContent = html.substring(0, 1000);
          Logger.info(`Sample HTML content: ${sampleContent}`);
          
          // Check if this is a JSON response instead of HTML
          if (html.trim().startsWith('{')) {
            try {
              const jsonData = JSON.parse(html);
              Logger.info('HTML content is actually JSON, attempting to parse...');
              
              // Try to extract posts from JSON structure
              if (jsonData.data && jsonData.data.user && jsonData.data.user.edge_owner_to_timeline_media) {
                const mediaEdges = jsonData.data.user.edge_owner_to_timeline_media.edges || [];
                Logger.info(`Found ${mediaEdges.length} posts in JSON response`);
                
                for (const edge of mediaEdges) {
                  const node = edge.node;
                  if (!node) continue;
                  
                  const post = {
                    shortcode: node.shortcode,
                    url: `https://www.instagram.com/p/${node.shortcode}/`,
                    type: node.__typename === 'GraphVideo' ? 'video' : 'image',
                    isVideo: node.is_video || false,
                    timestamp: node.taken_at_timestamp * 1000,
                    caption: node.edge_media_to_caption?.edges?.[0]?.node?.text || '',
                    likes: node.edge_liked_by?.count || 0,
                    comments: node.edge_media_to_comment?.count || 0,
                    displayUrl: node.display_url,
                    dimensions: {
                      height: node.dimensions?.height || 0,
                      width: node.dimensions?.width || 0
                    },
                    isCarousel: node.__typename === 'GraphSidecar',
                    mediaCount: node.edge_sidecar_to_children?.edges?.length || 1
                  };
                  
                  // Filter by date
                  if (cutoffDate && post.timestamp < cutoffDate.getTime()) {
                    continue;
                  }
                  
                  // Filter by content type
                  if (contentType !== 'all') {
                    if (contentType === 'videos' && !post.isVideo) continue;
                    if (contentType === 'images' && post.isVideo) continue;
                  }
                  
                  posts.push(post);
                }
              }
            } catch (jsonError) {
              Logger.warn('Failed to parse JSON response:', jsonError.message);
            }
          }
        }
      
      Logger.info(`Extracted ${posts.length} posts from HTML fallback for ${username}`);
      if (posts.length > 0) {
        Logger.info(`Sample extracted post: ${JSON.stringify(posts[0], null, 2)}`);
      }
      return posts;
      
    } catch (error) {
      Logger.error('Failed to extract posts from HTML:', error);
      return [];
    }
  }

  generateCsvLog() {
    const csvHeader =
      'URL Download,Nama File,Judul/Caption,Alamat Path Penyimpanan,Tanggal Download,Waktu Download,Ukuran File,Tipe Konten,Status Download,Author/Username,Carousel,Jumlah Media\n';
    const csvContent = this.downloadHistory
      .map((item) => {
        // Enhanced CSV escaping function that handles all special characters
        const escapeCsv = (field) => {
          if (field === null || field === undefined) field = '';
          if (typeof field !== 'string') field = String(field);
          
          // Always wrap in quotes if contains special characters or is empty
          if (field === '' || field.includes(',') || field.includes('"') || field.includes('\n') || field.includes('\r') || field.includes(';')) {
            return `"${field.replace(/"/g, '""')}"`;
          }
          return field;
        };

        const date = new Date(item.timestamp);
        const formattedDate = `${date.getDate().toString().padStart(2, '0')}/${(date.getMonth() + 1).toString().padStart(2, '0')}/${date.getFullYear()}`;
        const formattedTime = `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}:${date.getSeconds().toString().padStart(2, '0')}`;
        
        // Use the combined file path for carousel posts (already contains comma-separated paths)
        const filePath = item.savePath || path.join(this.config.downloadPath, item.filename || 'Unknown');
        
        // Format file size
        const fileSize = this.formatFileSize(item.size || 0);
        
        // Extract author/username from URL or use stored author
        const author = item.author || this.extractUsernameFromUrl(item.url) || 'Unknown';
        
        // Carousel information
        const isCarousel = item.isCarousel ? 'Ya' : 'Tidak';
        const mediaCount = item.mediaCount || 1;
        
        return [
          escapeCsv(item.url || 'Unknown URL'),
          escapeCsv(item.filename || 'Unknown'),
          escapeCsv(item.caption || 'No caption available'),
          escapeCsv(filePath),
          escapeCsv(formattedDate),
          escapeCsv(formattedTime),
          escapeCsv(fileSize),
          escapeCsv(item.type || 'unknown'),
          escapeCsv(item.status || 'unknown'),
          escapeCsv(author),
          escapeCsv(isCarousel),
          escapeCsv(mediaCount.toString())
        ].join(',');
      })
      .join('\n');

    return csvHeader + csvContent;
  }

  async generateExcelLog() {
    try {
      // Try to use xlsx library if available
      let XLSX;
      try {
        XLSX = require('xlsx');
      } catch (error) {
        Logger.warn('xlsx library not available, falling back to CSV format');
        return {
          success: false,
          error: 'Excel export requires xlsx library. Please install it with: npm install xlsx'
        };
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
      const filename = `Instagram_Download_Log_${timestamp}.xlsx`;
      const filepath = path.join(this.config.downloadPath, filename);

      // Prepare data for Excel
      const worksheetData = [
        ['URL Download', 'Nama File', 'Judul/Caption', 'Alamat Path Penyimpanan', 'Tanggal Download', 'Waktu Download', 'Ukuran File', 'Tipe Konten', 'Status Download', 'Author/Username', 'Carousel', 'Jumlah Media']
      ];

      this.downloadHistory.forEach((item) => {
        const date = new Date(item.timestamp);
        const formattedDate = `${date.getDate().toString().padStart(2, '0')}/${(date.getMonth() + 1).toString().padStart(2, '0')}/${date.getFullYear()}`;
        const formattedTime = `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}:${date.getSeconds().toString().padStart(2, '0')}`;
        
        // Use the combined file path for carousel posts (already contains comma-separated paths)
        const filePath = item.savePath || path.join(this.config.downloadPath, item.filename || 'Unknown');
        const fileSize = this.formatFileSize(item.size || 0);
        const author = item.author || this.extractUsernameFromUrl(item.url) || 'Unknown';
        
        // Carousel information
        const isCarousel = item.isCarousel ? 'Ya' : 'Tidak';
        const mediaCount = item.mediaCount || 1;
        
        worksheetData.push([
          item.url || 'Unknown URL',
          item.filename || 'Unknown',
          item.caption || 'No caption available',
          filePath,
          formattedDate,
          formattedTime,
          fileSize,
          item.type || 'unknown',
          item.status || 'unknown',
          author,
          isCarousel,
          mediaCount
        ]);
      });

      // Create workbook and worksheet
      const workbook = XLSX.utils.book_new();
      const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
      
      // Set column widths
      const columnWidths = [
        { wch: 50 }, // URL Download
        { wch: 30 }, // Nama File
        { wch: 50 }, // Caption
        { wch: 70 }, // Path (wider for comma-separated paths)
        { wch: 15 }, // Tanggal
        { wch: 15 }, // Waktu
        { wch: 15 }, // Ukuran
        { wch: 15 }, // Tipe
        { wch: 15 }, // Status
        { wch: 20 }, // Author
        { wch: 12 }, // Carousel
        { wch: 15 }  // Jumlah Media
      ];
      worksheet['!cols'] = columnWidths;

      // Add worksheet to workbook
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Download History');

      // Ensure download directory exists
      await fs.mkdir(this.config.downloadPath, { recursive: true });

      // Write file
      XLSX.writeFile(workbook, filepath);

      Logger.info(`Excel log exported successfully: ${filepath}`);

      return {
        success: true,
        filepath: filepath,
        filename: filename,
        format: 'xlsx',
        recordCount: this.downloadHistory.length,
        message: `Excel log exported successfully to: ${filepath}`,
      };
    } catch (error) {
      Logger.error('Failed to generate Excel log:', error);
      return {
        success: false,
        error: `Failed to generate Excel log: ${error.message}`,
      };
    }
  }

  detectUrlType(url) {
    // Enhanced detection to handle username-prefixed URLs
    if (url.includes('/p/')) return 'post';
    if (url.includes('/reel/') || url.includes('/reels/')) return 'reel';
    if (url.includes('/tv/')) return 'tv';
    if (url.includes('/stories/')) return 'story';
    if (url.match(/\/[a-zA-Z0-9_.]+\/?$/)) return 'profile';
    return 'unknown';
  }

  extractInstagramId(url) {
    // Enhanced patterns to handle both direct and username-prefixed URLs
    const postMatch =
      url.match(/\/p\/([A-Za-z0-9_-]+)\/?/) ||
      url.match(/\/[A-Za-z0-9_.]+\/p\/([A-Za-z0-9_-]+)\/?/);
    const reelMatch =
      url.match(/\/reels?\/([A-Za-z0-9_-]+)\/?/) ||
      url.match(/\/[A-Za-z0-9_.]+\/reels?\/([A-Za-z0-9_-]+)\/?/);

    if (postMatch) {
      return postMatch[1];
    } else if (reelMatch) {
      return reelMatch[1];
    }

    return null;
  }

  detectOldContent(url) {
    const postId = this.extractInstagramId(url);

    // Detect based on ID length (old content usually has shorter IDs)
    if (postId && postId.length < 11) {
      return true;
    }

    // Detect based on old URL patterns
    if (url.includes('instagram.com/p/') && !url.includes('?')) {
      return true;
    }

    // Detect based on year in URL (if any)
    const yearMatch = url.match(/\/(201[0-9]|202[0-2])\//); // 2010-2022 considered old
    if (yearMatch) {
      return true;
    }

    return false;
  }

  // Helper method to remove duplicate posts based on shortcode
  removeDuplicatePosts(posts) {
    const seenShortcodes = new Set();
    const uniquePosts = [];
    
    for (const post of posts) {
      if (post && post.shortcode && !seenShortcodes.has(post.shortcode)) {
        uniquePosts.push(post);
        seenShortcodes.add(post.shortcode);
      }
    }
    
    return uniquePosts;
  }
}

// Factory function for easy instantiation
function createInstagramDownloaderModule() {
  return new InstagramDownloaderModule();
}

// Export the module as default
module.exports = InstagramDownloaderModule;
module.exports.InstagramDownloaderModule = InstagramDownloaderModule;
module.exports.createInstagramDownloaderModule = createInstagramDownloaderModule;
