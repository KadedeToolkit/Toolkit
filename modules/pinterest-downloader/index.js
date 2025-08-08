// Pinterest Downloader Module - Backend Entry Point
const path = require('path');
const fs = require('fs').promises;
const logger = require('../shared/logger');
const PinterestDownloader = require('./pinterest-downloader');

class PinterestDownloaderModule {
    constructor() {
        // Module metadata
        this.name = 'Pinterest Downloader';
        this.version = '1.0.0';
        this.description = 'Download pins, boards, and user content from Pinterest';
        this.author = 'KaDeDe Team';
        this.category = 'downloader';
        this.lastError = null;
        this.initTime = null;
        
        try {
            this.downloader = new PinterestDownloader();
        } catch (error) {
            logger.error('[PINTEREST] Error creating PinterestDownloader instance:', error);
            this.downloader = null;
        }
        this.isDownloading = false;
        this.downloadQueue = [];
        this.currentDownload = null;
        this.isInitialized = false;
    }

    async initialize() {
        logger.info('[PINTEREST] Starting Pinterest Downloader initialization...');
        
        try {
            logger.info('[PINTEREST] Checking downloader instance...');
            if (!this.downloader) {
                logger.warn('[PINTEREST] Downloader instance is null, skipping database initialization');
            } else if (typeof this.downloader.initializeDatabase === 'function') {
                logger.info('[PINTEREST] Initializing database...');
                try {
                    await this.downloader.initializeDatabase();
                    logger.info('[PINTEREST] Database initialized successfully');
                } catch (dbError) {
                    logger.warn('[PINTEREST] Database initialization warning:', dbError?.message || String(dbError));
                }
            } else {
                logger.warn('[PINTEREST] initializeDatabase method not found');
            }
            
            this.isInitialized = true;
            this.initTime = Date.now();
            logger.info('[PINTEREST] Pinterest Downloader module initialized successfully');
            
            return {
                success: true,
                message: 'Pinterest Downloader module initialized successfully'
            };
        } catch (err) {
            logger.info('[PINTEREST] Caught error during initialization');
            const errorMessage = err?.message || 'Unknown initialization error';
            logger.info(`[PINTEREST] Error message: ${errorMessage}`);
            
            this.isInitialized = false;
            return {
                success: false,
                error: errorMessage
            };
        }
    }

    async launch() {
        try {
            logger.info('[PINTEREST] Launching Pinterest Downloader...');
            if (!this.isInitialized) {
                await this.initialize();
            }
            return {
                success: true,
                message: 'Pinterest Downloader launched successfully'
            };
        } catch (error) {
            logger.error('[PINTEREST] Failed to launch Pinterest Downloader:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async handleAction(action, data) {
        try {
            logger.info(`[PINTEREST] Handling action: ${action}`);
            
            switch (action) {
                case 'launch':
                    return await this.launch();
                
                case 'analyze-url':
                case 'analyzeUrl':
                    return await this.analyzeUrl(data);
                
                case 'download':
                case 'startDownload':
                    return await this.startDownload(data);
                
                case 'stop-download':
                    return await this.stopDownload();
                
                case 'get-download-history':
                    return await this.getDownloadHistory();
                
                case 'clear-history':
                    return await this.clearHistory();
                
                case 'export-csv-log':
                    return await this.exportHistory('csv');
                
                case 'export-excel-log':
                    return await this.exportHistory('excel');
                
                case 'filter-history':
                    return await this.filterHistory(data.filters);
                
                case 'delete-history-item':
                    return await this.deleteHistoryItem(data.id);
                
                case 'open-file-location':
                    return await this.openFileLocation(data.filePath);
                
                default:
                    throw new Error(`Unknown action: ${action}`);
            }
        } catch (error) {
            logger.error(`[PINTEREST] Error handling action ${action}:`, error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async analyzeUrl(url) {
        try {
            if (!url || typeof url !== 'string') {
                throw new Error('Invalid URL provided');
            }

            const result = await this.downloader.analyzeUrl(url);
            return {
                success: true,
                data: result
            };
        } catch (error) {
            logger.error('[PINTEREST] Error analyzing URL:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async startDownload(data) {
        try {
            if (this.isDownloading) {
                throw new Error('Download already in progress');
            }

            this.isDownloading = true;
            const result = await this.downloader.downloadContent(data);
            
            return {
                success: true,
                data: result
            };
        } catch (error) {
            logger.error('[PINTEREST] Error starting download:', error);
            return {
                success: false,
                error: error.message
            };
        } finally {
            this.isDownloading = false;
        }
    }

    async stopDownload() {
        try {
            if (!this.isDownloading) {
                return {
                    success: true,
                    message: 'No download in progress'
                };
            }

            await this.downloader.stopDownload();
            this.isDownloading = false;
            
            return {
                success: true,
                message: 'Download stopped successfully'
            };
        } catch (error) {
            logger.error('[PINTEREST] Error stopping download:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async getDownloadHistory() {
        try {
            const history = await this.downloader.getDownloadHistory();
            return {
                success: true,
                data: history
            };
        } catch (error) {
            logger.error('[PINTEREST] Error getting download history:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async clearHistory() {
        const result = await this.downloader.clearHistory();
        if (result.success) {
            return {
                success: true,
                message: 'History cleared successfully'
            };
        } else {
            logger.error('[PINTEREST] Error clearing history:', result.error);
            return {
                success: false,
                error: result.error
            };
        }
    }

    async exportHistory(format) {
        try {
            const result = await this.downloader.exportHistory(format);
            return {
                success: true,
                data: result
            };
        } catch (error) {
            logger.error(`[PINTEREST] Error exporting history as ${format}:`, error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async filterHistory(filters) {
        try {
            const result = await this.downloader.filterHistory(filters);
            return {
                success: true,
                data: result
            };
        } catch (error) {
            logger.error('[PINTEREST] Error filtering history:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async deleteHistoryItem(id) {
        const result = await this.downloader.deleteHistoryItem(id);
        if (result.success) {
            return {
                success: true,
                message: 'History item deleted successfully'
            };
        } else {
            logger.error('[PINTEREST] Error deleting history item:', result.error);
            return {
                success: false,
                error: result.error
            };
        }
    }

    async openFileLocation(filePath) {
        try {
            const result = await this.downloader.openFileLocation(filePath);
            return {
                success: true,
                data: result
            };
        } catch (error) {
            logger.error('[PINTEREST] Error opening file location:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async getUI() {
        try {
            const uiPath = path.join(__dirname, 'ui.html');
            const uiContent = await fs.readFile(uiPath, 'utf8');
            return {
                success: true,
                content: uiContent,
                type: 'html'
            };
        } catch (error) {
            logger.error('[PINTEREST] Error loading UI:', error);
            return {
                success: false,
                error: error.message,
                content: '<div class="error">Failed to load Pinterest Downloader UI</div>',
                type: 'html'
            };
        }
    }

    getMetadata() {
        return {
            name: this.name,
            version: this.version,
            description: this.description,
            author: this.author,
            category: this.category,
            isInitialized: this.isInitialized,
            lastError: this.lastError,
            uptime: this.isInitialized ? Date.now() - this.initTime : 0,
            supportedFormats: ['jpg', 'jpeg', 'png', 'gif', 'mp4', 'webm']
        };
    }
}

module.exports = PinterestDownloaderModule;