const EventEmitter = require('events');
const path = require('path');
const fs = require('fs').promises;
const Logger = require('../shared/logger');

class FacebookDownloaderModule extends EventEmitter {
  constructor() {
    super();
    this.name = 'Facebook Downloader';
    this.version = '1.0.0';
    this.isInitialized = false;
    this.config = {
      downloadPath: path.join(process.cwd(), 'downloads', 'facebook'),
      maxConcurrentDownloads: 3,
      timeout: 30000,
      retryAttempts: 3,
      defaultSettings: {
        carouselMode: 'all', // 'all' or 'single'
        includeCaption: true,
        namingMode: 'url_id', // 'url_id', 'timestamp', 'custom'
        customPrefix: '',
        usePuppeteer: false
      }
    };
    this.statistics = {
      totalDownloads: 0,
      successfulDownloads: 0,
      failedDownloads: 0,
      totalSize: 0
    };
    this.downloadHistory = [];
    this.downloadLog = [];
  }

  async initialize() {
    try {
      Logger.info('Initializing Facebook Downloader module...');
      
      // Ensure download directory exists
      await this.ensureDownloadDirectory();
      
      // Load statistics
      await this.loadStatistics();
      
      this.isInitialized = true;
      Logger.info('Facebook Downloader module initialized successfully');
      
      return { success: true };
    } catch (error) {
      Logger.error('Failed to initialize Facebook Downloader module:', error);
      return { success: false, error: error.message };
    }
  }

  async ensureDownloadDirectory() {
    try {
      await fs.mkdir(this.config.downloadPath, { recursive: true });
      Logger.info(`Download directory ensured: ${this.config.downloadPath}`);
    } catch (error) {
      Logger.error('Failed to create download directory:', error);
      throw error;
    }
  }

  async loadStatistics() {
    try {
      const statsPath = path.join(__dirname, '.statistics.json');
      const statsData = await fs.readFile(statsPath, 'utf8');
      this.statistics = { ...this.statistics, ...JSON.parse(statsData) };
      Logger.info('Statistics loaded successfully');
    } catch (error) {
      Logger.info('No existing statistics found, using defaults');
    }
  }

  async saveStatistics() {
    try {
      const statsPath = path.join(__dirname, '.statistics.json');
      await fs.writeFile(statsPath, JSON.stringify(this.statistics, null, 2));
      Logger.info('Statistics saved successfully');
    } catch (error) {
      Logger.error('Failed to save statistics:', error);
    }
  }

  async getUI() {
    try {
      const uiPath = path.join(__dirname, 'facebook-downloader.html');
      const uiContent = await fs.readFile(uiPath, 'utf8');
      return { success: true, content: uiContent };
    } catch (error) {
      Logger.error('Failed to load Facebook Downloader UI:', error);
      return { success: false, error: error.message };
    }
  }

  async handleAction(action, data) {
    try {
      Logger.info(`Handling Facebook Downloader action: ${action}`);
      
      switch (action) {
        case 'download':
        case 'downloadContent':
          return await this.downloadContent(data);
        case 'getDownloadPath':
          return await this.getDownloadPath();
        case 'setDownloadPath':
          return await this.setDownloadPath(data);
        case 'exportCsvLog':
          return await this.exportCsvLog();
        case 'exportExcelLog':
          return await this.exportExcelLog();
        case 'clearDownloadHistory':
          return await this.clearDownloadHistory();
        case 'getDownloadHistory':
          return await this.getDownloadHistory();
        case 'getStatistics':
          return { success: true, data: this.statistics };
        case 'clearHistory':
          return await this.clearHistory();
        case 'getDownloadHistory':
          return await this.getDownloadHistory();
        default:
          throw new Error(`Unknown action: ${action}`);
      }
    } catch (error) {
      Logger.error(`Error handling action ${action}:`, error);
      return { success: false, error: error.message };
    }
  }

  async downloadContent(data) {
    try {
      const { urls, options } = data;
      const urlArray = Array.isArray(urls) ? urls : [urls];
      
      Logger.info(`Starting Facebook download for ${urlArray.length} URLs`);
      
      // Initialize Facebook downloader if not already done
      if (!this.facebookDownloader) {
        try {
          const FacebookDownloader = require('./facebook-downloader');
          this.facebookDownloader = new FacebookDownloader({
            downloadPath: options.downloadPath || this.config.downloadPath,
            quality: 'best',
            format: 'mp4',
            usePuppeteer: true // Enable Puppeteer as fallback option
          });
        } catch (requireError) {
          Logger.error('Failed to load Facebook downloader:', requireError);
          throw new Error('Facebook downloader module not available');
        }
        
        // Set up event listeners
        this.facebookDownloader.on('progress', (progressData) => {
          this.emit('progress', progressData);
        });
        
        this.facebookDownloader.on('complete', (completeData) => {
          this.statistics.successfulDownloads++;
          this.emit('complete', completeData);
        });
        
        this.facebookDownloader.on('error', (errorData) => {
          this.statistics.failedDownloads++;
          this.emit('error', errorData);
        });
      }
      
      // Update download path if provided
      if (options.downloadPath) {
        this.facebookDownloader.options.downloadPath = options.downloadPath;
      }
      
      const results = [];
      
      for (const url of urlArray) {
        try {
          // Validate URL
          if (!this.isValidFacebookUrl(url)) {
            throw new Error(`Invalid Facebook URL: ${url}`);
          }
          
          // Update statistics
          this.statistics.totalDownloads++;
          
          Logger.info(`📥 Processing URL: ${url}`);
          
          // Download with automatic Puppeteer fallback
          let result = await this.facebookDownloader.downloadVideo(url, options);
          
          // Log fallback attempt if it was used
          if (result.fallbackAttempted) {
            if (result.success) {
              Logger.info(`✅ Puppeteer fallback successful for ${url}`);
            } else {
              Logger.error(`❌ Both traditional and Puppeteer methods failed for ${url}`);
              if (result.fallbackError) {
                Logger.error(`Fallback error: ${result.fallbackError}`);
              }
            }
          }
          
          if (result.success) {
            // Update download history with detailed information
            this.updateDownloadHistory({
              ...result,
              url: url,
              success: true
            });
            
            results.push({ 
              url, 
              success: true, 
              ...result,
              downloadMethod: result.downloadMethod || 'traditional'
            });
            Logger.info(`✅ Successfully downloaded: ${result.filePath || url} (method: ${result.downloadMethod || 'traditional'})`);
          } else {
            // Update download history for failed downloads too
            this.updateDownloadHistory({
              ...result,
              url: url,
              success: false
            });
            
            results.push({ url, success: false, error: result.error || 'Unknown error' });
            Logger.error(`❌ Failed to download: ${url} - ${result.error}`);
          }
          
        } catch (error) {
          Logger.error(`Failed to download ${url}:`, error);
          
          // Update download history for exceptions
          this.updateDownloadHistory({
            url: url,
            success: false,
            error: error.message
          });
          
          results.push({ url, success: false, error: error.message });
        }
      }
      
      await this.saveStatistics();
      
      const successCount = results.filter(r => r.success).length;
      const failCount = results.filter(r => !r.success).length;
      
      return {
        success: true,
        message: `Download completed: ${successCount} successful, ${failCount} failed`,
        results,
        statistics: {
          total: urlArray.length,
          successful: successCount,
          failed: failCount
        }
      };
      
    } catch (error) {
      Logger.error('Facebook download error:', error);
      throw error;
    }
  }

  isValidFacebookUrl(url) {
    const facebookRegex = /^https?:\/\/(www\.)?(facebook\.com|fb\.watch|m\.facebook\.com)\/.+/i;
    return facebookRegex.test(url);
  }



  async clearHistory() {
    try {
      // Reset statistics
      this.statistics = {
        totalDownloads: 0,
        successfulDownloads: 0,
        failedDownloads: 0,
        totalSize: 0
      };
      
      await this.saveStatistics();
      return { success: true, message: 'History cleared successfully' };
    } catch (error) {
      throw new Error(`Failed to clear history: ${error.message}`);
    }
  }

  async getDownloadHistory() {
    try {
      // Return current statistics as history
      return { success: true, data: this.statistics };
    } catch (error) {
      throw new Error(`Failed to get download history: ${error.message}`);
    }
  }

  getMetadata() {
    return {
      name: this.name,
      version: this.version,
      description: 'Download videos and content from Facebook',
      author: 'KaDeDe Team',
      isInitialized: this.isInitialized,
      statistics: this.statistics
    };
  }

  async getDownloadPath() {
    try {
      return {
        success: true,
        downloadPath: this.config.downloadPath
      };
    } catch (error) {
      Logger.error('Error getting download path:', error);
      return { success: false, error: error.message };
    }
  }
  
  async setDownloadPath(data) {
    try {
      const { downloadPath } = data;
      this.config.downloadPath = downloadPath;
      
      // Update the downloader instance if it exists
      if (this.facebookDownloader) {
        this.facebookDownloader.options.downloadPath = downloadPath;
      }
      
      Logger.info(`Facebook download path updated to: ${downloadPath}`);
      return {
        success: true,
        message: 'Download path updated successfully',
        downloadPath
      };
    } catch (error) {
      Logger.error('Error setting download path:', error);
      return { success: false, error: error.message };
    }
  }

  async cleanup() {
    try {
      Logger.info('Cleaning up Facebook Downloader module...');
      await this.saveStatistics();
      
      if (this.facebookDownloader) {
        this.facebookDownloader.removeAllListeners();
        this.facebookDownloader = null;
      }
      
      this.removeAllListeners();
      this.isInitialized = false;
      Logger.info('Facebook Downloader module cleaned up successfully');
    } catch (error) {
      Logger.error('Error during Facebook Downloader cleanup:', error);
    }
  }

  // Export functions similar to Instagram downloader
  async exportCsvLog() {
    try {
      if (this.downloadHistory.length === 0) {
        return {
          success: false,
          error: 'No download data to export.',
        };
      }

      const csvContent = this.generateCsvLog();
      const filename = `facebook_download_log_${Date.now()}.csv`;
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
      Logger.error('Failed to export CSV log:', error);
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
      const filename = `Facebook_Download_Log_${timestamp}.xlsx`;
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
          mediaCount.toString()
        ]);
      });

      // Create workbook and worksheet
      const workbook = XLSX.utils.book_new();
      const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
      
      // Set column widths
      const colWidths = [
        { wch: 50 }, // URL Download
        { wch: 30 }, // Nama File
        { wch: 40 }, // Judul/Caption
        { wch: 60 }, // Alamat Path Penyimpanan
        { wch: 15 }, // Tanggal Download
        { wch: 15 }, // Waktu Download
        { wch: 15 }, // Ukuran File
        { wch: 15 }, // Tipe Konten
        { wch: 15 }, // Status Download
        { wch: 20 }, // Author/Username
        { wch: 10 }, // Carousel
        { wch: 15 }  // Jumlah Media
      ];
      worksheet['!cols'] = colWidths;
      
      // Add worksheet to workbook
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Facebook Download Log');
      
      // Write file
      XLSX.writeFile(workbook, filepath);
      
      return {
        success: true,
        filepath: filepath,
        filename: filename,
        recordCount: this.downloadHistory.length,
        message: `Excel log exported successfully to: ${filepath}`
      };
    } catch (error) {
      Logger.error('Failed to generate Excel log:', error);
      return {
        success: false,
        error: `Failed to generate Excel: ${error.message}`
      };
    }
  }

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
        id: `fb_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        url: itemResult.url || 'Unknown URL',
        filename: filename,
        status: itemResult.success ? 'completed' : 'failed',
        timestamp: Date.now(),
        type: this.extractContentTypeFromUrl(itemResult.url || ''),
        size: totalSize,
        caption: itemResult.caption || itemResult.contentInfo?.title || 'No caption available',
        author: itemResult.author || itemResult.contentInfo?.author || this.extractUsernameFromUrl(itemResult.url || '') || 'Unknown',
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
    if (url.includes('/photo')) return 'photo';
    if (url.includes('/video') || url.includes('/watch') || url.includes('fb.watch')) return 'video';
    if (url.includes('/reel')) return 'reel';
    return 'unknown';
  }

  extractUsernameFromUrl(url) {
    try {
      const urlObj = new URL(url);
      const pathParts = urlObj.pathname.split('/').filter(part => part);
      if (pathParts.length > 0 && !['photo', 'video', 'watch', 'reel'].includes(pathParts[0])) {
        return pathParts[0];
      }
      return null;
    } catch {
      return null;
    }
  }

  formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  async clearDownloadHistory() {
    try {
      this.downloadHistory = [];
      this.downloadLog = [];
      
      // Reset statistics
      this.statistics = {
        totalDownloads: 0,
        successfulDownloads: 0,
        failedDownloads: 0,
        totalSize: 0
      };
      
      await this.saveStatistics();
      return { success: true, message: 'Download history cleared successfully' };
    } catch (error) {
      throw new Error(`Failed to clear download history: ${error.message}`);
    }
  }
}

module.exports = FacebookDownloaderModule;