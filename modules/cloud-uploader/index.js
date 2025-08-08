// Cloud Uploader Module Entry Point

const CloudUploader = require('./cloud-uploader');
const path = require('path');
const fs = require('fs');
const Shared = require('../shared');
const Logger = Shared.Logger;

/**
 * Integrated Cloud Uploader Module
 * Combines UI, logic, and configuration for the cloud upload module
 */
class CloudUploaderModule {
  constructor() {
    this.moduleId = 'cloud-uploader';
    this.isInitialized = false;
    this.uploader = null;

    // Module configuration
    this.config = {
      uiPath: path.join(__dirname, 'ui.html'),
      name: 'Cloud Uploader',
      version: '1.0.0',
      description: 'Upload files to cloud storage with Firebase integration',
      icon: 'fas fa-cloud-upload-alt',

      // Default settings
      defaultSettings: {
        bucketName: '',
        projectId: '',
        keyFilePath: '',
        generatePublicUrls: true,
        overwriteExisting: false,
        maxFileSize: 100 * 1024 * 1024, // 100MB
        allowedExtensions: [],
        uploadPath: 'uploads/',
        accessLevel: 'public',
        enableEncryption: false,
        compressionEnabled: false,
        maxConcurrentUploads: 3,
      },
    };

    // Module statistics
    this.statistics = {
      totalUploads: 0,
      successfulUploads: 0,
      failedUploads: 0,
      totalSize: 0,
      averageUploadTime: 0,
      totalUploadTime: 0,
      averageSpeed: 0,
    };

    // Upload queue and history
    this.uploadQueue = [];
    this.uploadHistory = [];
    this.activeUploads = new Map();
    this.maxHistoryItems = 500;
  }

  /**
   * Initialize the module
   */
  async initialize() {
    try {
      if (this.isInitialized) {
        return { success: true, message: 'Module already initialized' };
      }

      // Initialize the uploader instance
      this.uploader = new CloudUploader();
      await this.uploader.initialize();

      // Load saved data
      this.loadStatistics();
      this.loadHistory();

      this.isInitialized = true;

      Logger.info('Cloud Uploader module initialized successfully');
      return {
        success: true,
        message: 'Cloud Uploader module initialized successfully',
        config: this.config,
      };
    } catch (error) {
      Logger.error('Failed to initialize Cloud Uploader module:', error);
      return {
        success: false,
        message: `Initialization failed: ${error.message}`,
      };
    }
  }

  /**
   * Cleanup module resources
   */
  async cleanup() {
    try {
      // Cancel all active uploads
      for (const [uploadId, upload] of this.activeUploads) {
        try {
          await this.cancelUpload(uploadId);
        } catch (error) {
          Logger.error(`Error canceling upload ${uploadId}:`, error);
        }
      }

      if (this.uploader) {
        await this.uploader.cleanup();
        this.uploader = null;
      }

      this.saveStatistics();
      this.saveHistory();

      this.isInitialized = false;

      Logger.info('Module cleaned up successfully');
      return { success: true, message: 'Module cleaned up successfully' };
    } catch (error) {
      Logger.error('Error during module cleanup:', error);
      return { success: false, message: `Cleanup failed: ${error.message}` };
    }
  }

  /**
   * Get module UI content
   */
  async getUI() {
    try {
      if (!fs.existsSync(this.config.uiPath)) {
        throw new Error(`UI file not found: ${this.config.uiPath}`);
      }

      const uiContent = fs.readFileSync(this.config.uiPath, 'utf8');
      return {
        success: true,
        content: uiContent,
        contentType: 'text/html',
      };
    } catch (error) {
      Logger.error('Error loading UI:', error);
      return {
        success: false,
        message: `Failed to load UI: ${error.message}`,
        content: '<div class="error">Failed to load Cloud Uploader UI</div>',
      };
    }
  }

  /**
   * Handle module actions
   */
  async handleAction(action, data = {}) {
    try {
      Logger.info(`[CLOUD-UPLOADER] Handling action: ${action}`);
      
      switch (action) {
        case 'launch':
          return await this.launch();
        
        case 'add-files':
          return await this.handleAddFiles(data);
        
        case 'start-upload':
          return await this.handleStartUpload(data);
        
        case 'pause-upload':
          return await this.handlePauseUpload(data);
        
        case 'cancel-upload':
          return await this.handleCancelUpload(data);
        
        case 'get-queue':
          return await this.handleGetQueue();
        
        case 'clear-queue':
          return await this.handleClearQueue();
        
        case 'get-history':
          return await this.handleGetHistory(data);
        
        case 'clear-history':
          return await this.handleClearHistory();
        
        case 'export-history':
          return await this.handleExportHistory();
        
        case 'get-statistics':
          return await this.handleGetStatistics();
        
        case 'update-settings':
          return await this.handleUpdateSettings(data);
        
        case 'get-settings':
          return await this.handleGetSettings();
        
        default:
          Logger.warn(`[CLOUD-UPLOADER] Unknown action: ${action}`);
          return {
            success: false,
            error: `Unknown action: ${action}`
          };
      }
    } catch (error) {
      Logger.error(`[CLOUD-UPLOADER] Error handling action '${action}':`, error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Launch the module
   */
  async launch() {
    try {
      Logger.info('[CLOUD-UPLOADER] Launching Cloud Uploader...');
      if (!this.isInitialized) {
        await this.initialize();
      }
      return {
        success: true,
        message: 'Cloud Uploader launched successfully'
      };
    } catch (error) {
      Logger.error('[CLOUD-UPLOADER] Failed to launch Cloud Uploader:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Handle add files to queue action
   */
  async handleAddFiles(data) {
    try {
      const { files, settings } = data;

      if (!files || !Array.isArray(files) || files.length === 0) {
        throw new Error('No files provided');
      }

      const validatedSettings = this.validateSettings(settings);
      const addedFiles = [];

      for (const file of files) {
        // Validate file
        const validation = this.validateFile(file, validatedSettings);
        if (!validation.isValid) {
          Logger.warn(`File validation failed for ${file.name}: ${validation.error}`);
          continue;
        }

        const queueItem = {
          id: Date.now() + Math.random(),
          file: file,
          settings: validatedSettings,
          status: 'queued',
          progress: 0,
          uploadedBytes: 0,
          totalBytes: file.size,
          speed: 0,
          timeRemaining: 0,
          error: null,
          addedAt: new Date().toISOString(),
        };

        this.uploadQueue.push(queueItem);
        addedFiles.push(queueItem);
      }

      Logger.info(`${addedFiles.length} files added to queue`);
      return {
        success: true,
        message: `${addedFiles.length} files added to queue`,
        data: {
          addedFiles: addedFiles,
          queueLength: this.uploadQueue.length,
        },
      };
    } catch (error) {
      Logger.error('Error adding files to queue:', error);
      return {
        success: false,
        message: error.message,
      };
    }
  }

  /**
   * Handle start upload action
   */
  async handleStartUpload(data = {}) {
    try {
      const { uploadId } = data;

      if (uploadId) {
        // Start specific upload
        return await this.startSingleUpload(uploadId);
      } else {
        // Start all queued uploads
        return await this.startAllUploads();
      }
    } catch (error) {
      Logger.error('Error starting upload:', error);
      return {
        success: false,
        message: error.message,
        error: error,
      };
    }
  }

  /**
   * Handle pause upload action
   */
  async handlePauseUpload(data) {
    try {
      const { uploadId } = data;

      if (!uploadId) {
        throw new Error('Upload ID is required');
      }

      const queueItem = this.uploadQueue.find((item) => item.id === uploadId);
      if (!queueItem) {
        throw new Error('Upload not found in queue');
      }

      if (queueItem.status === 'uploading') {
        queueItem.status = 'paused';

        // Cancel the active upload if it exists
        if (this.activeUploads.has(uploadId)) {
          const activeUpload = this.activeUploads.get(uploadId);
          if (activeUpload.cancel) {
            activeUpload.cancel();
          }
          this.activeUploads.delete(uploadId);
        }
      }

      return {
        success: true,
        message: 'Upload paused successfully',
        data: { uploadId: uploadId, status: queueItem.status },
      };
    } catch (error) {
      Logger.error('Error pausing upload:', error);
      return {
        success: false,
        message: error.message,
        error: error,
      };
    }
  }

  /**
   * Handle cancel upload action
   */
  async handleCancelUpload(data) {
    try {
      const { uploadId } = data;

      if (!uploadId) {
        throw new Error('Upload ID is required');
      }

      return await this.cancelUpload(uploadId);
    } catch (error) {
      Logger.error('Error canceling upload:', error);
      return {
        success: false,
        message: error.message,
        error: error,
      };
    }
  }

  /**
   * Handle get queue action
   */
  async handleGetQueue() {
    try {
      return {
        success: true,
        data: {
          queue: this.uploadQueue,
          activeUploads: Array.from(this.activeUploads.keys()),
          queueLength: this.uploadQueue.length,
        },
      };
    } catch (error) {
      Logger.error('Error getting queue:', error);
      return {
        success: false,
        message: error.message,
        error: error,
      };
    }
  }

  /**
   * Handle clear queue action
   */
  async handleClearQueue() {
    try {
      // Cancel all active uploads first
      for (const uploadId of this.activeUploads.keys()) {
        await this.cancelUpload(uploadId);
      }

      this.uploadQueue = [];

      return {
        success: true,
        message: 'Queue cleared successfully',
      };
    } catch (error) {
      Logger.error('Error clearing queue:', error);
      return {
        success: false,
        message: error.message,
        error: error,
      };
    }
  }

  /**
   * Handle get history action
   */
  async handleGetHistory(data = {}) {
    try {
      const { filter, search, limit = 50 } = data;

      let filteredHistory = [...this.uploadHistory];

      // Apply date filter
      if (filter && filter !== 'all') {
        const now = new Date();
        const cutoff = new Date();

        switch (filter) {
          case 'today':
            cutoff.setHours(0, 0, 0, 0);
            break;
          case 'week':
            cutoff.setDate(now.getDate() - 7);
            break;
          case 'month':
            cutoff.setMonth(now.getMonth() - 1);
            break;
        }

        filteredHistory = filteredHistory.filter((item) => new Date(item.timestamp) >= cutoff);
      }

      // Apply search filter
      if (search && search.trim()) {
        const searchTerm = search.toLowerCase();
        filteredHistory = filteredHistory.filter(
          (item) =>
            item.fileName.toLowerCase().includes(searchTerm) ||
            item.status.toLowerCase().includes(searchTerm),
        );
      }

      // Apply limit
      filteredHistory = filteredHistory.slice(0, limit);

      return {
        success: true,
        data: {
          history: filteredHistory,
          total: this.uploadHistory.length,
          filtered: filteredHistory.length,
        },
      };
    } catch (error) {
      Logger.error('Error getting history:', error);
      return {
        success: false,
        message: `Failed to get history: ${error.message}`,
      };
    }
  }

  /**
   * Handle clear history action
   */
  async handleClearHistory() {
    try {
      this.uploadHistory = [];
      this.saveHistory();

      return {
        success: true,
        message: 'History cleared successfully',
      };
    } catch (error) {
      Logger.error('Error clearing history:', error);
      return {
        success: false,
        message: `Failed to clear history: ${error.message}`,
      };
    }
  }

  /**
   * Handle export history action
   */
  async handleExportHistory() {
    try {
      const csvContent = this.createHistoryCSV();
      return {
        success: true,
        message: 'History exported successfully',
        data: {
          csv: csvContent,
          fileName: `upload_history_${Date.now()}.csv`,
        },
      };
    } catch (error) {
      Logger.error('Error exporting history:', error);
      return {
        success: false,
        message: `Failed to export history: ${error.message}`,
      };
    }
  }

  /**
   * Handle get statistics action
   */
  async handleGetStatistics() {
    try {
      return {
        success: true,
        data: {
          statistics: this.statistics,
          formattedTotalSize: this.formatFileSize(this.statistics.totalSize),
        },
      };
    } catch (error) {
      Logger.error('Error getting statistics:', error);
      return {
        success: false,
        message: `Failed to get statistics: ${error.message}`,
      };
    }
  }

  /**
   * Handle update settings action
   */
  async handleUpdateSettings(data) {
    try {
      const newSettings = data.settings;
      if (!newSettings) {
        throw new Error('No settings provided');
      }

      const validation = this.validateSettings(newSettings);
      if (!validation.isValid) {
        throw new Error(`Invalid settings: ${validation.error}`);
      }

      this.config.defaultSettings = { ...this.config.defaultSettings, ...newSettings };

      // Re-initialize uploader with new settings if necessary
      if (this.uploader) {
        await this.uploader.updateSettings(this.config.defaultSettings);
      }

      return {
        success: true,
        message: 'Settings updated successfully',
        data: {
          settings: this.config.defaultSettings,
        },
      };
    } catch (error) {
      Logger.error('Error updating settings:', error);
      return {
        success: false,
        message: `Failed to update settings: ${error.message}`,
      };
    }
  }

  /**
   * Handle get settings action
   */
  async handleGetSettings() {
    try {
      return {
        success: true,
        data: {
          settings: this.config.defaultSettings,
        },
      };
    } catch (error) {
      Logger.error('Error getting settings:', error);
      return {
        success: false,
        message: `Failed to get settings: ${error.message}`,
      };
    }
  }

  /**
   * Get module metadata
   */
  async getMetadata() {
    try {
      return {
        success: true,
        data: {
          moduleId: this.moduleId,
          name: this.config.name,
          version: this.config.version,
          description: this.config.description,
          icon: this.config.icon,
          settings: this.config.defaultSettings,
          statistics: this.statistics,
        },
      };
    } catch (error) {
      Logger.error('Error getting metadata:', error);
      return {
        success: false,
        message: `Failed to get metadata: ${error.message}`,
      };
    }
  }

  /**
   * Get module health status
   */
  async getHealthStatus() {
    try {
      const uploaderStatus = await this.uploader.getHealthStatus();
      return {
        success: true,
        data: {
          isInitialized: this.isInitialized,
          uploaderStatus: uploaderStatus,
        },
      };
    } catch (error) {
      Logger.error('Error getting health status:', error);
      return {
        success: false,
        message: `Failed to get health status: ${error.message}`,
      };
    }
  }

  validateSettings(settings) {
    const errors = [];
    if (
      settings.maxFileSize &&
      (typeof settings.maxFileSize !== 'number' || settings.maxFileSize <= 0)
    ) {
      errors.push('maxFileSize must be a positive number');
    }
    if (settings.allowedExtensions && !Array.isArray(settings.allowedExtensions)) {
      errors.push('allowedExtensions must be an array');
    }
    if (
      settings.maxConcurrentUploads &&
      (typeof settings.maxConcurrentUploads !== 'number' || settings.maxConcurrentUploads <= 0)
    ) {
      errors.push('maxConcurrentUploads must be a positive number');
    }
    // Add more validation rules as needed

    return {
      isValid: errors.length === 0,
      error: errors.join(', '),
    };
  }

  validateFile(file, settings) {
    const errors = [];
    if (!file.name) {
      errors.push('File name is missing');
    }
    if (typeof file.size !== 'number' || file.size < 0) {
      errors.push('File size is invalid');
    }
    if (settings.maxFileSize && file.size > settings.maxFileSize) {
      errors.push(
        `File size exceeds maximum allowed (${this.formatFileSize(settings.maxFileSize)})`,
      );
    }
    if (settings.allowedExtensions && settings.allowedExtensions.length > 0) {
      const fileExtension = path.extname(file.name).toLowerCase();
      if (!settings.allowedExtensions.includes(fileExtension)) {
        errors.push(`File type (${fileExtension}) is not allowed`);
      }
    }
    // Add more file-specific validation rules as needed

    return {
      isValid: errors.length === 0,
      error: errors.join(', '),
    };
  }

  async cancelUpload(uploadId) {
    const queueItem = this.uploadQueue.find((item) => item.id === uploadId);
    if (!queueItem) {
      throw new Error('Upload not found in queue');
    }

    // Cancel active upload if it exists
    if (this.activeUploads.has(uploadId)) {
      const activeUpload = this.activeUploads.get(uploadId);
      if (activeUpload.cancel) {
        activeUpload.cancel();
      }
      this.activeUploads.delete(uploadId);
    }

    // Remove from queue
    const index = this.uploadQueue.findIndex((item) => item.id === uploadId);
    if (index !== -1) {
      this.uploadQueue.splice(index, 1);
    }

    return {
      success: true,
      message: 'Upload canceled successfully',
      data: { uploadId: uploadId },
    };
  }

  moveToHistory(queueItem) {
    const historyItem = {
      id: queueItem.id,
      fileName: queueItem.file.name,
      fileSize: queueItem.file.size,
      status: queueItem.status,
      progress: queueItem.progress,
      uploadedBytes: queueItem.uploadedBytes,
      downloadUrl: queueItem.downloadUrl,
      publicUrl: queueItem.publicUrl,
      error: queueItem.error,
      timestamp: queueItem.completedAt || new Date().toISOString(),
      uploadTime: queueItem.startTime
        ? new Date(queueItem.completedAt || Date.now()).getTime() - queueItem.startTime
        : 0,
    };

    this.uploadHistory.unshift(historyItem);

    // Keep only the most recent items
    if (this.uploadHistory.length > this.maxHistoryItems) {
      this.uploadHistory = this.uploadHistory.slice(0, this.maxHistoryItems);
    }

    // Remove from queue
    const index = this.uploadQueue.findIndex((item) => item.id === queueItem.id);
    if (index !== -1) {
      this.uploadQueue.splice(index, 1);
    }

    this.saveHistory();
  }

  updateStatistics(fileSize, uploadTime, success) {
    this.statistics.totalUploads++;
    this.statistics.totalUploadTime += uploadTime;

    if (success) {
      this.statistics.successfulUploads++;
      this.statistics.totalSize += fileSize;
    } else {
      this.statistics.failedUploads++;
    }

    // Calculate derived statistics
    this.statistics.averageUploadTime =
      this.statistics.totalUploads > 0
        ? Math.round(this.statistics.totalUploadTime / this.statistics.totalUploads)
        : 0;

    this.statistics.averageSpeed =
      this.statistics.totalUploadTime > 0
        ? Math.round(this.statistics.totalSize / (this.statistics.totalUploadTime / 1000))
        : 0;

    this.saveStatistics();
  }

  createHistoryCSV() {
    const headers = [
      'Timestamp',
      'File Name',
      'File Size',
      'Status',
      'Upload Time (ms)',
      'Download URL',
      'Error',
    ];
    const rows = [headers.join(',')];

    this.uploadHistory.forEach((item) => {
      const row = [
        item.timestamp,
        `"${item.fileName.replace(/"/g, '""')}"`,
        item.fileSize,
        item.status,
        item.uploadTime,
        item.downloadUrl || '',
        item.error ? `"${item.error.replace(/"/g, '""')}"` : '',
      ];
      rows.push(row.join(','));
    });

    return rows.join('\n');
  }

  formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  saveStatistics() {
    try {
      const statsPath = path.join(__dirname, '.statistics.json');
      fs.writeFileSync(statsPath, JSON.stringify(this.statistics, null, 2));
    } catch (error) {
      Logger.error('Error saving statistics:', error);
    }
  }

  loadStatistics() {
    try {
      const statsPath = path.join(__dirname, '.statistics.json');
      if (fs.existsSync(statsPath)) {
        const data = fs.readFileSync(statsPath, 'utf8');
        this.statistics = { ...this.statistics, ...JSON.parse(data) };
      }
    } catch (error) {
      Logger.error('Error loading statistics:', error);
    }
  }

  saveHistory() {
    try {
      const historyPath = path.join(__dirname, '.history.json');
      fs.writeFileSync(
        historyPath,
        JSON.stringify(this.uploadHistory.slice(0, this.maxHistoryItems), null, 2),
      );
    } catch (error) {
      Logger.error('Error saving history:', error);
    }
  }

  loadHistory() {
    try {
      const historyPath = path.join(__dirname, '.history.json');
      if (fs.existsSync(historyPath)) {
        const data = fs.readFileSync(historyPath, 'utf8');
        this.uploadHistory = JSON.parse(data);
      }
    } catch (error) {
      Logger.error('Error loading history:', error);
    }
  }
}

module.exports = CloudUploaderModule;
