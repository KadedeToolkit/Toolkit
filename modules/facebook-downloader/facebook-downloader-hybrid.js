const FacebookDownloaderEnhanced = require('./facebook-downloader-enhanced');
const { EventEmitter } = require('events');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

/**
 * Hybrid Facebook Downloader yang menggabungkan implementasi original dengan enhanced version
 * Menggunakan original method sebagai primary, enhanced sebagai fallback
 */
class FacebookDownloaderHybrid extends EventEmitter {
    constructor() {
        super();
        this.enhancedDownloader = new FacebookDownloaderEnhanced();
        this.userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36';
        
        // Forward events from enhanced downloader
        this.setupEventForwarding();
    }

    setupEventForwarding() {
        // Forward events from enhanced downloader
        this.enhancedDownloader.on('start', (data) => {
            this.emit('start', { ...data, method: 'enhanced' });
        });
        
        this.enhancedDownloader.on('progress', (data) => {
            this.emit('progress', { ...data, method: 'enhanced' });
        });
        
        this.enhancedDownloader.on('complete', (data) => {
            this.emit('complete', { ...data, method: 'enhanced' });
        });
        
        this.enhancedDownloader.on('error', (error) => {
            this.emit('method_error', { error, method: 'enhanced' });
        });
    }

    /**
     * Main download method dengan hybrid approach
     * @param {string} url - Facebook URL
     * @param {string} outputPath - Output directory path
     * @param {Object} options - Download options
     * @returns {Promise<Object>} Download result
     */
    async downloadContent(url, outputPath = './downloads', options = {}) {
        const { 
            preferredMethod = 'hybrid', // 'original', 'enhanced', 'hybrid'
            fallbackEnabled = true,
            accessToken = null,
            timeout = 30000
        } = options;

        console.log(`🚀 Starting hybrid download for: ${url}`);
        console.log(`📋 Method: ${preferredMethod}, Fallback: ${fallbackEnabled}`);
        
        this.emit('download_start', { url, method: preferredMethod, fallbackEnabled });

        // Validate URL first
        if (!this.isValidFacebookUrl(url)) {
            const error = new Error('Invalid Facebook URL');
            this.emit('error', error);
            throw error;
        }

        const errors = [];
        let result = null;

        // Method selection strategy
        const methods = this.getMethodSequence(preferredMethod, url);
        
        for (const method of methods) {
            try {
                console.log(`🔄 Trying method: ${method.name}`);
                this.emit('method_attempt', { method: method.name, url });
                
                result = await this.executeMethod(method, url, outputPath, { accessToken, timeout });
                
                if (result && result.success !== false) {
                    console.log(`✅ Success with method: ${method.name}`);
                    this.emit('method_success', { method: method.name, result });
                    break;
                }
            } catch (error) {
                console.log(`❌ Method ${method.name} failed: ${error.message}`);
                errors.push({ method: method.name, error: error.message });
                this.emit('method_error', { method: method.name, error });
                
                if (!fallbackEnabled) {
                    throw error;
                }
            }
        }

        if (!result || result.success === false) {
            const finalError = new Error(`All download methods failed. Errors: ${JSON.stringify(errors)}`);
            this.emit('error', finalError);
            throw finalError;
        }

        this.emit('download_complete', { url, result, errors });
        return result;
    }

    /**
     * Get method execution sequence based on preference and URL type
     */
    getMethodSequence(preferredMethod, url) {
        const isPhoto = this.enhancedDownloader.isPhotoUrl(url);
        const isVideo = this.enhancedDownloader.isVideoUrl(url);
        
        const methods = {
            enhanced_html: {
                name: 'enhanced_html',
                executor: (url, outputPath, options) => this.enhancedDownloader.downloadContent(url, outputPath, { preferredMethod: 'html' })
            },
            enhanced_bochil: {
                name: 'enhanced_bochil',
                executor: (url, outputPath, options) => this.enhancedDownloader.downloadContent(url, outputPath, { preferredMethod: 'bochil' })
            },
            enhanced_graph: {
                name: 'enhanced_graph',
                executor: (url, outputPath, options) => this.enhancedDownloader.downloadContent(url, outputPath, { 
                    preferredMethod: 'graph', 
                    accessToken: options.accessToken 
                })
            },
            enhanced_auto: {
                name: 'enhanced_auto',
                executor: (url, outputPath, options) => this.enhancedDownloader.downloadContent(url, outputPath, { 
                    preferredMethod: 'auto',
                    accessToken: options.accessToken
                })
            }
        };

        // Define method sequences based on preference
        switch (preferredMethod) {
            case 'enhanced':
                return [methods.enhanced_auto];
                
            case 'hybrid':
            default:
                if (isPhoto) {
                    return [
                        methods.enhanced_html,
                        methods.enhanced_bochil,
                        methods.enhanced_auto
                    ];
                } else if (isVideo) {
                    return [
                        methods.enhanced_bochil,
                        methods.enhanced_auto
                    ];
                } else {
                    return [
                        methods.enhanced_auto
                    ];
                }
        }
    }

    /**
     * Execute a specific method with timeout and error handling
     */
    async executeMethod(method, url, outputPath, options) {
        const { timeout = 30000 } = options;
        
        return new Promise(async (resolve, reject) => {
            const timeoutId = setTimeout(() => {
                reject(new Error(`Method ${method.name} timed out after ${timeout}ms`));
            }, timeout);

            try {
                const result = await method.executor(url, outputPath, options);
                clearTimeout(timeoutId);
                resolve(result);
            } catch (error) {
                clearTimeout(timeoutId);
                reject(error);
            }
        });
    }

    /**
     * Download photo with hybrid approach
     */
    async downloadPhoto(url, outputPath = './downloads', options = {}) {
        return this.downloadContent(url, outputPath, {
            ...options,
            preferredMethod: options.preferredMethod || 'hybrid'
        });
    }

    /**
     * Download video with hybrid approach
     */
    async downloadVideo(url, outputPath = './downloads', options = {}) {
        return this.downloadContent(url, outputPath, {
            ...options,
            preferredMethod: options.preferredMethod || 'hybrid'
        });
    }

    /**
     * Auto-detect and download content
     */
    async downloadAuto(url, outputPath = './downloads', options = {}) {
        return this.downloadContent(url, outputPath, {
            ...options,
            preferredMethod: 'hybrid'
        });
    }

    /**
     * Get content information without downloading
     */
    async getContentInfo(url, options = {}) {
        const { accessToken } = options;
        
        // Try enhanced methods for info extraction
        try {
            // Try HTML scraping first (fastest)
            const htmlResult = await this.enhancedDownloader.tryEnhancedHtmlScraping(url);
            if (htmlResult && htmlResult.success) {
                return {
                    ...htmlResult,
                    contentType: this.getContentType(url),
                    photoId: this.enhancedDownloader.extractPhotoId(url)
                };
            }
        } catch (error) {
            console.log('HTML info extraction failed:', error.message);
        }

        // Try Bochil scraper
        try {
            const bochilResult = await this.enhancedDownloader.tryBochilScraper(url);
            if (bochilResult && bochilResult.success) {
                return {
                    ...bochilResult,
                    contentType: this.getContentType(url),
                    photoId: this.enhancedDownloader.extractPhotoId(url)
                };
            }
        } catch (error) {
            console.log('Bochil info extraction failed:', error.message);
        }

        // Try Graph API if token provided
        if (accessToken) {
            try {
                const graphResult = await this.enhancedDownloader.tryGraphApi(url, accessToken);
                if (graphResult && graphResult.success) {
                    return {
                        ...graphResult,
                        contentType: this.getContentType(url),
                        photoId: this.enhancedDownloader.extractPhotoId(url)
                    };
                }
            } catch (error) {
                console.log('Graph API info extraction failed:', error.message);
            }
        }

        throw new Error('Could not extract content information');
    }

    /**
     * Utility methods (delegated to enhanced downloader)
     */
    isValidFacebookUrl(url) {
        return this.enhancedDownloader.isValidFacebookUrl(url);
    }

    isPhotoUrl(url) {
        return this.enhancedDownloader.isPhotoUrl(url);
    }

    isVideoUrl(url) {
        return this.enhancedDownloader.isVideoUrl(url);
    }

    getContentType(url) {
        return this.enhancedDownloader.getContentType(url);
    }

    getSupportedMethods() {
        return {
            enhanced: this.enhancedDownloader.getSupportedMethods(),
            hybrid: ['photo', 'video', 'auto', 'content_info']
        };
    }

    /**
     * Get download statistics
     */
    getStats() {
        return {
            supportedMethods: this.getSupportedMethods(),
            availableScrapers: {
                enhanced: true,
                bochil: this.enhancedDownloader.getSupportedMethods().includes('bochil')
            }
        };
    }
}

module.exports = FacebookDownloaderHybrid;