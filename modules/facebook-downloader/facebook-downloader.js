const EventEmitter = require('events');
const path = require('path');
const fs = require('fs').promises;
const https = require('https');
const http = require('http');
const { URL } = require('url');
const youtubedl = require('youtube-dl-exec');
const Logger = require('../shared/logger');

// Import enhanced and hybrid downloaders
let FacebookDownloaderEnhanced = null;
let FacebookDownloaderHybrid = null;
let FacebookPuppeteerDownloader = null;

try {
    FacebookDownloaderEnhanced = require('./facebook-downloader-enhanced');
    FacebookDownloaderHybrid = require('./facebook-downloader-hybrid');
    FacebookPuppeteerDownloader = require('./facebook-downloader-puppeteer');
} catch (error) {
    console.log('Enhanced/Hybrid/Puppeteer downloaders not available:', error.message);
}

class FacebookDownloader extends EventEmitter {
  constructor(options = {}) {
    super();
    this.options = {
      downloadPath: options.downloadPath || path.join(process.cwd(), 'downloads', 'facebook'),
      userAgent: options.userAgent || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
      timeout: options.timeout || 30000,
      maxRetries: options.maxRetries || 3,
      ...options
    };
    this.downloadQueue = [];
    this.isProcessing = false;
    
    // Initialize hybrid downloader if available
    this.hybridDownloader = null;
    if (FacebookDownloaderHybrid && options.useHybrid !== false) {
      try {
        this.hybridDownloader = new FacebookDownloaderHybrid();
        this.setupHybridEventForwarding();
        console.log('✅ Hybrid Facebook Downloader initialized');
      } catch (error) {
        console.log('❌ Failed to initialize hybrid downloader:', error.message);
      }
    }
    
    // Initialize puppeteer downloader if available (always available as fallback)
    this.puppeteerDownloader = null;
    this.usePuppeteer = options.usePuppeteer || false;
    if (FacebookPuppeteerDownloader) {
      try {
        this.puppeteerDownloader = new FacebookPuppeteerDownloader();
        console.log('✅ Puppeteer Facebook Downloader available as fallback');
      } catch (error) {
        console.log('❌ Failed to initialize puppeteer downloader:', error.message);
      }
    } else {
      console.log('⚠️ Puppeteer dependencies not found - fallback unavailable');
    }
    
    this.fallbackEnabled = options.fallbackEnabled !== false;
  }

  // Setup event forwarding from hybrid downloader
  setupHybridEventForwarding() {
    if (!this.hybridDownloader) return;
    
    this.hybridDownloader.on('start', (data) => {
      this.emit('start', { ...data, source: 'hybrid' });
    });
    
    this.hybridDownloader.on('progress', (data) => {
      this.emit('progress', { ...data, source: 'hybrid' });
    });
    
    this.hybridDownloader.on('complete', (data) => {
      this.emit('complete', { ...data, source: 'hybrid' });
    });
    
    this.hybridDownloader.on('error', (error) => {
      this.emit('hybrid_error', error);
    });
  }

  async downloadVideo(url, options = {}) {
    try {
      Logger.info(`Starting Facebook content download: ${url}`);
      
      // Validate Facebook URL
      if (!this.isValidFacebookUrl(url)) {
        throw new Error('Invalid Facebook URL provided');
      }

      // Extract content information (video or photo)
      const contentInfo = await this.extractVideoInfo(url);
      
      if (!contentInfo) {
        throw new Error('Could not extract content information from URL');
      }

      // Check if this is a carousel post (for future implementation)
      const isCarousel = this.detectCarousel(url, contentInfo);
      const mediaCount = isCarousel ? this.getCarouselMediaCount(url, contentInfo) : 1;

      // Generate filename
      const filename = this.generateFilename(contentInfo, options.filename);
      const outputPath = path.join(this.options.downloadPath, filename);

      // Ensure download directory exists
      await this.ensureDirectoryExists(path.dirname(outputPath));

      // Download the content file
      if (contentInfo.downloadUrl) {
        // Download actual file from URL
        const downloadResult = await this.downloadFile(contentInfo.downloadUrl, outputPath, {
          onProgress: (progress) => {
            this.emit('progress', {
              url,
              filename,
              progress,
              type: contentInfo.type || 'video'
            });
          }
        });
        
        Logger.info(`Facebook ${contentInfo.type || 'video'} download completed: ${outputPath}`);
        
        const result = {
           success: true,
           url,
           filename,
           filePath: outputPath,
           savePath: outputPath,
           size: downloadResult.fileSize || 0,
           caption: contentInfo.caption || contentInfo.description || '',
           author: contentInfo.uploader || 'Unknown',
           contentInfo,
           isCarousel,
           mediaCount,
           files: [{
             filename,
             savePath: outputPath,
             size: downloadResult.fileSize || 0
           }]
         };
         
         this.emit('complete', result);
        
        return result;
      } else {
        throw new Error('No download URL found in content information');
      }
      
    } catch (error) {
      Logger.error(`Facebook content download failed: ${error.message}`);
      
      // Try Puppeteer fallback if available and not already used
      if (this.puppeteerDownloader && this.fallbackEnabled && !options.puppeteerAttempted) {
        Logger.info(`🎭 Attempting Puppeteer fallback for: ${url}`);
        try {
          return await this.downloadWithPuppeteer(url, { ...options, puppeteerAttempted: true });
        } catch (puppeteerError) {
          Logger.error(`❌ Puppeteer fallback also failed: ${puppeteerError.message}`);
          // Return original error, not puppeteer error
          return {
            success: false,
            error: error.message,
            fallbackAttempted: true,
            fallbackError: puppeteerError.message
          };
        }
      }
      
      // No fallback available or fallback also failed
      return {
        success: false,
        error: error.message,
        fallbackAttempted: false
      };
    }
  }

  async downloadPhoto(url, options = {}) {
    try {
      Logger.info(`Starting Facebook photo download: ${url}`);
      
      // Validate Facebook URL
      if (!this.isValidFacebookUrl(url)) {
        throw new Error('Invalid Facebook URL provided');
      }

      // Check if this is actually a photo URL
      if (!this.isPhotoUrl(url)) {
        throw new Error('URL does not appear to be a Facebook photo URL');
      }

      // Try hybrid downloader first if available
      if (this.hybridDownloader && options.useHybrid !== false) {
        try {
          console.log('🚀 Using hybrid photo downloader for:', url);
          const result = await this.hybridDownloader.downloadPhoto(url, this.options.downloadPath, {
            preferredMethod: 'hybrid',
            fallbackEnabled: this.fallbackEnabled,
            ...options
          });
          console.log('✅ Hybrid photo download successful');
          return result;
        } catch (error) {
          console.log('❌ Hybrid photo download failed:', error.message);
          if (!this.fallbackEnabled) {
            throw error;
          }
          console.log('🔄 Falling back to original photo method...');
        }
      }

      // Fallback to original method
      // Extract photo information
      const photoInfo = await this.extractPhotoInfo(url);
      
      if (!photoInfo || !photoInfo.downloadUrl) {
        throw new Error('Could not extract photo information from URL');
      }

      // Check if this is a carousel post (for future implementation)
      const isCarousel = this.detectCarousel(url, photoInfo);
      const mediaCount = isCarousel ? this.getCarouselMediaCount(url, photoInfo) : 1;

      // Generate filename
      const filename = this.generateFilename(photoInfo, options.filename);
      const outputPath = path.join(this.options.downloadPath, filename);

      // Ensure download directory exists
      await this.ensureDirectoryExists(path.dirname(outputPath));

      // Download the photo file
      const downloadResult = await this.downloadFile(photoInfo.downloadUrl, outputPath, {
        onProgress: (progress) => {
          this.emit('progress', {
            url,
            filename,
            progress,
            type: 'photo'
          });
        }
      });
      
      Logger.info(`Facebook photo download completed: ${outputPath}`);
      
      const result = {
         success: true,
         url,
         filename,
         filePath: outputPath,
         savePath: outputPath,
         size: downloadResult.fileSize || 0,
         caption: photoInfo.caption || photoInfo.description || '',
         author: photoInfo.uploader || 'Unknown',
         contentInfo: photoInfo,
         isCarousel,
         mediaCount,
         files: [{
           filename,
           savePath: outputPath,
           size: downloadResult.fileSize || 0
         }]
       };
       
       this.emit('complete', result);
       return result;
      
    } catch (error) {
      Logger.error(`Facebook photo download failed: ${error.message}`);
      throw error;
    }
  }

  // Legacy method - keeping for backward compatibility
  async downloadContent(url, options = {}) {
    try {
      console.log('🚀 Starting Facebook download with options:', { url, ...options });
      
      // Try Puppeteer first if enabled or if traditional methods fail
      if (this.usePuppeteer || options.usePuppeteer) {
        try {
          console.log('🎭 Using Puppeteer method...');
          const puppeteerResult = await this.downloadWithPuppeteer(url, options);
          if (puppeteerResult.success) {
            console.log('✅ Puppeteer download successful');
            return puppeteerResult;
          }
        } catch (puppeteerError) {
          console.log('⚠️ Puppeteer failed, falling back to traditional methods:', puppeteerError.message);
        }
      }
      
      // Use traditional method
      const result = await this.downloadVideo(url, options);
      
      // If traditional methods fail and Puppeteer wasn't tried yet, try Puppeteer as fallback
      if (!result.success && !this.usePuppeteer && !options.usePuppeteer && this.puppeteerDownloader) {
        console.log('🎭 Traditional methods failed, trying Puppeteer as fallback...');
        try {
          const puppeteerResult = await this.downloadWithPuppeteer(url, options);
          if (puppeteerResult.success) {
            console.log('✅ Puppeteer fallback successful');
            return puppeteerResult;
          }
        } catch (puppeteerError) {
          console.log('❌ Puppeteer fallback also failed:', puppeteerError.message);
        }
      }
      
      return result;
      
    } catch (error) {
      console.error('❌ Facebook download failed:', error.message);
      throw error;
    }
  }

  // Method to detect content type and download accordingly with hybrid support
  async downloadAuto(url, options = {}) {
    try {
      // Try hybrid downloader first if available
      if (this.hybridDownloader && options.useHybrid !== false) {
        try {
          console.log('🚀 Using hybrid downloader for:', url);
          const result = await this.hybridDownloader.downloadContent(url, this.options.downloadPath, {
            preferredMethod: 'hybrid',
            fallbackEnabled: this.fallbackEnabled,
            ...options
          });
          console.log('✅ Hybrid download successful');
          return result;
        } catch (error) {
          console.log('❌ Hybrid download failed:', error.message);
          if (!this.fallbackEnabled) {
            throw error;
          }
          console.log('🔄 Falling back to original method...');
        }
      }

      // Fallback to original method
      if (this.isPhotoUrl(url)) {
        return await this.downloadPhoto(url, options);
      } else {
        return await this.downloadVideo(url, options);
      }
    } catch (error) {
      Logger.error(`Auto download failed: ${error.message}`);
      throw error;
    }
  }

  // Method to get content info without downloading
  async getContentInfo(url) {
    try {
      if (!this.isValidFacebookUrl(url)) {
        throw new Error('Invalid Facebook URL provided');
      }
      
      return await this.extractVideoInfo(url);
    } catch (error) {
      Logger.error(`Failed to get content info: ${error.message}`);
      throw error;
    }
  }

  // Helper method to check if URL is supported
  isSupported(url) {
    return this.isValidFacebookUrl(url);
  }

  // Helper method to get supported content types
  getSupportedTypes() {
    return ['video', 'photo'];
  }

  // Method to validate and get content type
  getContentType(url) {
    if (!this.isValidFacebookUrl(url)) {
      return null;
    }
    
    if (this.isPhotoUrl(url)) {
      return 'photo';
    }
    
    // Default to video for other Facebook URLs
    return 'video';
  }

  async extractVideoInfo(url) {
    try {
      Logger.info(`Extracting content info from: ${url}`);
      
      // Check if this is a photo URL
      if (this.isPhotoUrl(url)) {
        Logger.info('Detected photo URL, extracting photo info...');
        return await this.extractPhotoInfo(url);
      }
      
      // Use youtube-dl-exec to get video information
      const videoInfo = await youtubedl(url, {
        dumpSingleJson: true,
        noCheckCertificates: true,
        noWarnings: true,
        preferFreeFormats: true,
        addHeader: [
          'User-Agent:Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
        ]
      });
      
      if (!videoInfo || !videoInfo.url) {
        throw new Error('Could not extract video information from Facebook URL');
      }
      
      const extractedInfo = {
        id: videoInfo.id || this.extractVideoId(url) || 'facebook_video',
        title: videoInfo.title || videoInfo.fulltitle || `Facebook Video ${Date.now()}`,
        description: videoInfo.description || videoInfo.alt_title || 'Downloaded from Facebook',
        caption: videoInfo.description || videoInfo.alt_title || '',
        downloadUrl: videoInfo.url,
        quality: videoInfo.height ? `${videoInfo.height}p` : 'unknown',
        fileSize: videoInfo.filesize || 0,
        duration: videoInfo.duration || 0,
        uploader: videoInfo.uploader || videoInfo.channel || 'Facebook User',
        type: 'video'
      };
      
      Logger.info(`Successfully extracted video info: ${extractedInfo.title} (${extractedInfo.quality})`);
      return extractedInfo;
      
    } catch (error) {
      Logger.error(`Error extracting content info with yt-dlp: ${error.message}`);
      
      // Check if this is a photo URL before trying video fallback
      if (this.isPhotoUrl(url)) {
        Logger.info('Detected photo URL, attempting photo extraction...');
        try {
          return await this.extractPhotoInfo(url);
        } catch (photoError) {
          Logger.error(`Photo extraction failed: ${photoError.message}`);
          throw new Error(`Photo extraction failed: ${photoError.message}`);
        }
      }
      
      // Fallback to original scraping method if yt-dlp fails
      Logger.info('Attempting fallback to HTML scraping method...');
      try {
        const videoId = this.extractVideoId(url);
        if (!videoId) {
          throw new Error('Could not extract video ID from URL');
        }
        
        const videoInfo = await this.scrapeVideoInfo(url, videoId);
        return videoInfo;
      } catch (fallbackError) {
        Logger.error(`Fallback method also failed: ${fallbackError.message}`);
        throw new Error(`Both yt-dlp and fallback methods failed. Original error: ${error.message}. Fallback error: ${fallbackError.message}`);
      }
    }
  }

  isPhotoUrl(url) {
    if (this.hybridDownloader) {
      return this.hybridDownloader.isPhotoUrl(url);
    }
    
    try {
      const urlObj = new URL(url);
      const pathname = urlObj.pathname;
      const search = urlObj.search;
      
      // Check for photo URL patterns
      const photoPatterns = [
        /\/photo\//,
        /\/photos\//,
        /\/photo\.php/,
        /fbid=/,
        /\/photo\?/
      ];
      
      return photoPatterns.some(pattern => 
        pattern.test(pathname) || pattern.test(search)
      );
    } catch (error) {
      return false;
    }
  }

  async extractPhotoInfo(url) {
    try {
      Logger.info(`Extracting photo info from: ${url}`);
      
      const photoId = this.extractPhotoId(url);
      const photoInfo = await this.scrapePhotoInfo(url, photoId);
      
      return {
        id: photoId || `facebook_photo_${Date.now()}`,
        title: photoInfo.title || `Facebook Photo ${photoId || Date.now()}`,
        description: photoInfo.description || photoInfo.caption || 'Downloaded from Facebook',
        caption: photoInfo.caption || photoInfo.description || '',
        downloadUrl: photoInfo.downloadUrl,
        quality: photoInfo.quality || 'original',
        fileSize: 0,
        duration: 0,
        uploader: photoInfo.uploader || 'Facebook User',
        type: 'photo'
      };
    } catch (error) {
      Logger.error(`Error extracting photo info: ${error.message}`);
      throw error;
    }
  }

  extractPhotoId(url) {
    try {
      const urlObj = new URL(url);
      
      // Extract photo ID from various Facebook photo URL formats
      const patterns = [
        /fbid=(\d+)/,
        /\/photos\/[^\/]+\/(\d+)/,
        /\/photo\/\?fbid=(\d+)/,
        /\/photo\.php\?fbid=(\d+)/
      ];

      for (const pattern of patterns) {
        const match = url.match(pattern);
        if (match) {
          return match[1];
        }
      }
      
      // Check URL parameters
      if (urlObj.searchParams.has('fbid')) {
        return urlObj.searchParams.get('fbid');
      }
      
      return null;
    } catch (error) {
      Logger.error(`Error extracting photo ID: ${error.message}`);
      return null;
    }
  }

  async scrapePhotoInfo(url, photoId) {
    return new Promise((resolve, reject) => {
      const urlObj = new URL(url);
      const options = {
        hostname: urlObj.hostname,
        port: urlObj.port || (urlObj.protocol === 'https:' ? 443 : 80),
        path: urlObj.pathname + urlObj.search,
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5',
          'Accept-Encoding': 'gzip, deflate',
          'Connection': 'keep-alive',
          'Upgrade-Insecure-Requests': '1'
        }
      };

      const protocol = urlObj.protocol === 'https:' ? https : http;
      const req = protocol.request(options, (res) => {
        let data = '';
        
        res.on('data', (chunk) => {
          data += chunk;
        });
        
        res.on('end', () => {
          try {
            Logger.info(`Facebook photo page response received (${data.length} bytes)`);
            
            // Check if we're being redirected to login
            if (data.includes('login') || data.includes('Log In') || data.includes('Sign Up')) {
              reject(new Error('Facebook requires authentication. Please log in to Facebook in your browser first, or try with a public photo.'));
              return;
            }
            
            const photoUrls = this.extractPhotoUrlsFromHtml(data);
            const metadata = this.extractMetadataFromHtml(data);
            
            if (photoUrls.length > 0) {
              const photoInfo = {
                downloadUrl: photoUrls[0], // Use the first (usually highest quality) URL
                quality: photoUrls.length > 1 ? 'high' : 'standard',
                title: metadata.title || '',
                description: metadata.description || '',
                caption: metadata.caption || metadata.description || '',
                uploader: metadata.uploader || ''
              };
              Logger.info(`Successfully extracted ${photoUrls.length} photo URL(s) with metadata`);
              resolve(photoInfo);
            } else {
              reject(new Error('Facebook photo extraction failed. This may be due to:\n1. Photo is private or restricted\n2. Facebook has changed their page structure\n3. Photo requires authentication\n\nTry using a public Facebook photo.'));
            }
          } catch (parseError) {
            reject(new Error(`Failed to parse photo URLs: ${parseError.message}`));
          }
        });
      });
      
      req.on('error', (error) => {
        reject(new Error(`HTTP request failed: ${error.message}`));
      });
      
      req.setTimeout(30000, () => {
        req.abort();
        reject(new Error('Request timeout'));
      });
      
      req.end();
    });
  }

  extractMetadataFromHtml(html) {
    const metadata = {
      title: '',
      description: '',
      caption: '',
      uploader: ''
    };
    
    try {
      // Extract title from various sources
      const titlePatterns = [
        /<title[^>]*>([^<]+)<\/title>/i,
        /property="og:title"\s+content="([^"]+)"/i,
        /name="twitter:title"\s+content="([^"]+)"/i,
        /"title":"([^"]+)"/i
      ];
      
      for (const pattern of titlePatterns) {
        const match = html.match(pattern);
        if (match && match[1] && !match[1].includes('Facebook')) {
          metadata.title = this.decodeHtmlEntities(match[1].trim());
          break;
        }
      }
      
      // Extract description/caption from various sources
      const descriptionPatterns = [
        /property="og:description"\s+content="([^"]+)"/i,
        /name="twitter:description"\s+content="([^"]+)"/i,
        /name="description"\s+content="([^"]+)"/i,
        /"description":"([^"]+)"/i,
        /"text":"([^"]+)"/i
      ];
      
      for (const pattern of descriptionPatterns) {
        const match = html.match(pattern);
        if (match && match[1] && match[1].length > 10) {
          metadata.description = this.decodeHtmlEntities(match[1].trim());
          metadata.caption = metadata.description;
          break;
        }
      }
      
      // Extract uploader/author
      const uploaderPatterns = [
        /"author":"([^"]+)"/i,
        /"uploader":"([^"]+)"/i,
        /"channel":"([^"]+)"/i,
        /property="og:site_name"\s+content="([^"]+)"/i
      ];
      
      for (const pattern of uploaderPatterns) {
        const match = html.match(pattern);
        if (match && match[1] && !match[1].includes('Facebook')) {
          metadata.uploader = this.decodeHtmlEntities(match[1].trim());
          break;
        }
      }
      
    } catch (error) {
      Logger.warn(`Error extracting metadata: ${error.message}`);
    }
    
    return metadata;
  }
  
  decodeHtmlEntities(text) {
    return text
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&nbsp;/g, ' ')
      .replace(/\\u([0-9a-fA-F]{4})/g, (match, code) => String.fromCharCode(parseInt(code, 16)))
      .replace(/\\n/g, ' ')
      .replace(/\\r/g, '')
      .replace(/\\t/g, ' ')
      .trim();
  }

  extractPhotoUrlsFromHtml(html) {
    const photoUrls = [];
    
    // Patterns for Facebook photo URLs
    const patterns = [
      // High resolution image patterns
      /"image":{"uri":"([^"]+)"/g,
      /"src":"(https:\/\/[^"]*scontent[^"]*\.jpg[^"]*)"/g,
      /"url":"(https:\/\/[^"]*scontent[^"]*\.jpg[^"]*)"/g,
      /"photo_image_full_size_url":"([^"]+)"/g,
      /"photo_image_large_url":"([^"]+)"/g,
      /"hires_image":"([^"]+)"/g,
      /"full_width_image":"([^"]+)"/g,
      
      // Additional Facebook image patterns
      /"photoImage":{"uri":"([^"]+)"/g,
      /"image_src":"([^"]+)"/g,
      /"large_image_url":"([^"]+)"/g,
      /"full_image_url":"([^"]+)"/g,
      /"original_image_url":"([^"]+)"/g,
      /"high_res_image":"([^"]+)"/g,
      
      // Meta property patterns
      /property="og:image"\s+content="([^"]+)"/g,
      /name="twitter:image"\s+content="([^"]+)"/g,
      
      // Generic image patterns
      /(https:\/\/[^\s"'<>]*scontent[^\s"'<>]*\.jpg[^\s"'<>]*)/g,
      /(https:\/\/[^\s"'<>]*fbcdn[^\s"'<>]*\.jpg[^\s"'<>]*)/g,
      /(https:\/\/[^\s"'<>]*facebook[^\s"'<>]*\.jpg[^\s"'<>]*)/g,
      /(https:\/\/[^\s"'<>]*scontent[^\s"'<>]*\.png[^\s"'<>]*)/g,
      /(https:\/\/[^\s"'<>]*fbcdn[^\s"'<>]*\.png[^\s"'<>]*)/g
    ];
    
    Logger.info(`Analyzing HTML content (${html.length} characters) for photo URLs...`);
    
    patterns.forEach((pattern, index) => {
      let match;
      let patternMatches = 0;
      while ((match = pattern.exec(html)) !== null) {
        let photoUrl = match[1];
        // Decode escaped characters
        photoUrl = photoUrl.replace(/\\u0025/g, '%')
                         .replace(/\\u0026/g, '&')
                         .replace(/\\u002F/g, '/')
                         .replace(/\\\\/g, '/')
                         .replace(/\\u003D/g, '=')
                         .replace(/\\u003F/g, '?')
                         .replace(/\\u003A/g, ':')
                         .replace(/\\n/g, '')
                         .replace(/\\r/g, '')
                         .replace(/\\t/g, '')
                         .replace(/\\"/g, '');
        
        if (photoUrl && photoUrl.startsWith('http') && (photoUrl.includes('.jpg') || photoUrl.includes('.png') || photoUrl.includes('.jpeg')) && !photoUrls.includes(photoUrl)) {
          photoUrls.push(photoUrl);
          patternMatches++;
        }
      }
      if (patternMatches > 0) {
        Logger.info(`Pattern ${index + 1} found ${patternMatches} photo URL(s)`);
      }
    });
    
    Logger.info(`Total unique photo URLs extracted: ${photoUrls.length}`);
    return photoUrls;
  }

  async scrapeVideoInfo(url, videoId) {
    return new Promise((resolve, reject) => {
      const urlObj = new URL(url);
      const options = {
        hostname: urlObj.hostname,
        port: urlObj.port || (urlObj.protocol === 'https:' ? 443 : 80),
        path: urlObj.pathname + urlObj.search,
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5',
          'Accept-Encoding': 'gzip, deflate',
          'Connection': 'keep-alive',
          'Upgrade-Insecure-Requests': '1'
        }
      };

      const protocol = urlObj.protocol === 'https:' ? https : http;
      const req = protocol.request(options, (res) => {
        let data = '';
        
        res.on('data', (chunk) => {
          data += chunk;
        });
        
        res.on('end', () => {
          try {
            Logger.info(`Facebook page response received (${data.length} bytes)`);
            
            // Check if we're being redirected to login
            if (data.includes('login') || data.includes('Log In') || data.includes('Sign Up')) {
              reject(new Error('Facebook requires authentication. Please log in to Facebook in your browser first, or try with a public video.'));
              return;
            }
            
            // Check if page contains video content indicators
            const hasVideoContent = data.includes('video') || data.includes('playable') || data.includes('VideoPlayerRelay');
            if (!hasVideoContent) {
              reject(new Error('No video content detected on this page. The URL may be invalid or the video may be private.'));
              return;
            }
            
            const videoUrls = this.extractVideoUrlsFromHtml(data);
            if (videoUrls.length > 0) {
              const videoInfo = {
                id: videoId,
                title: `Facebook Video ${videoId}`,
                description: 'Downloaded from Facebook',
                downloadUrl: videoUrls[0], // Use the first (usually highest quality) URL
                quality: videoUrls.length > 1 ? 'high' : 'standard',
                fileSize: 0
              };
              Logger.info(`Successfully extracted ${videoUrls.length} video URL(s)`);
              resolve(videoInfo);
            } else {
              reject(new Error('Facebook video extraction failed. This may be due to:\n1. Video is private or restricted\n2. Facebook has changed their page structure\n3. Video requires authentication\n\nTry using a public Facebook video or consider using browser extensions for private content.'));
            }
          } catch (parseError) {
            reject(new Error(`Failed to parse video URLs: ${parseError.message}`));
          }
        });
      });
      
      req.on('error', (error) => {
        reject(new Error(`HTTP request failed: ${error.message}`));
      });
      
      req.setTimeout(30000, () => {
        req.abort();
        reject(new Error('Request timeout'));
      });
      
      req.end();
    });
  }

  extractVideoUrlsFromHtml(html) {
    const videoUrls = [];
    
    // Extended patterns for Facebook video URLs (including newer formats)
    const patterns = [
      // Traditional patterns
      /"hd_src_no_ratelimit":"([^"]+)"/g,
      /"sd_src_no_ratelimit":"([^"]+)"/g,
      /"hd_src":"([^"]+)"/g,
      /"sd_src":"([^"]+)"/g,
      /"playable_url":"([^"]+)"/g,
      /"playable_url_quality_hd":"([^"]+)"/g,
      /"browser_native_hd_url":"([^"]+)"/g,
      /"browser_native_sd_url":"([^"]+)"/g,
      
      // Newer Facebook video patterns
      /"dash_manifest":"([^"]+)"/g,
      /"progressive_url":"([^"]+)"/g,
      /"video_url":"([^"]+)"/g,
      /"src":"(https:\/\/[^"]*video[^"]*\.mp4[^"]*)"/g,
      /"url":"(https:\/\/[^"]*video[^"]*\.mp4[^"]*)"/g,
      /"videoUrl":"([^"]+)"/g,
      /"mp4_url":"([^"]+)"/g,
      
      // Generic video URL patterns
      /(https:\/\/[^\s"'<>]*\.mp4[^\s"'<>]*)/g,
      /(https:\/\/video[^\s"'<>]*facebook[^\s"'<>]*)/g,
      /(https:\/\/[^\s"'<>]*fbcdn[^\s"'<>]*\.mp4[^\s"'<>]*)/g
    ];
    
    Logger.info(`Analyzing HTML content (${html.length} characters) for video URLs...`);
    
    patterns.forEach((pattern, index) => {
      let match;
      let patternMatches = 0;
      while ((match = pattern.exec(html)) !== null) {
        let videoUrl = match[1];
        // Decode escaped characters
        videoUrl = videoUrl.replace(/\\u0025/g, '%')
                         .replace(/\\u0026/g, '&')
                         .replace(/\\u002F/g, '/')
                         .replace(/\\\\/g, '/')
                         .replace(/\\u003D/g, '=')
                         .replace(/\\u003F/g, '?')
                         .replace(/\\u003A/g, ':')
                         .replace(/\\n/g, '')
                         .replace(/\\r/g, '')
                         .replace(/\\t/g, '');
        
        if (videoUrl && videoUrl.startsWith('http') && !videoUrls.includes(videoUrl)) {
          videoUrls.push(videoUrl);
          patternMatches++;
        }
      }
      if (patternMatches > 0) {
        Logger.info(`Pattern ${index + 1} found ${patternMatches} video URL(s)`);
      }
    });
    
    Logger.info(`Total unique video URLs extracted: ${videoUrls.length}`);
    return videoUrls;
  }
  
  // Helper methods for carousel detection
  detectCarousel(url, contentInfo) {
    try {
      // Check URL patterns that indicate carousel posts
      const carouselPatterns = [
        /\/posts\/pcb\./,  // Post carousel album
        /\/media\/set\/\?set=/,  // Media set
        /\/albums\/\d+/,  // Album
        /set=pcb\./,  // Post carousel in URL params
        /set=a\./   // Album set
      ];
      
      for (const pattern of carouselPatterns) {
        if (pattern.test(url)) {
          Logger.info(`Carousel detected via URL pattern: ${pattern}`);
          return true;
        }
      }
      
      // Check content info for carousel indicators
      if (contentInfo) {
        // Check if title or description mentions multiple items
        const text = (contentInfo.title || '') + ' ' + (contentInfo.description || '');
        const carouselKeywords = ['album', 'photos', 'images', 'carousel', 'multiple'];
        
        for (const keyword of carouselKeywords) {
          if (text.toLowerCase().includes(keyword)) {
            Logger.info(`Carousel detected via content keyword: ${keyword}`);
            return true;
          }
        }
        
        // Check if we have multiple download URLs
        if (contentInfo.downloadUrls && Array.isArray(contentInfo.downloadUrls) && contentInfo.downloadUrls.length > 1) {
          Logger.info(`Carousel detected via multiple download URLs: ${contentInfo.downloadUrls.length}`);
          return true;
        }
      }
      
      return false;
    } catch (error) {
      Logger.error('Error detecting carousel:', error);
      return false;
    }
  }
  
  getCarouselMediaCount(url, contentInfo) {
    try {
      // If we have multiple download URLs, return the count
      if (contentInfo && contentInfo.downloadUrls && Array.isArray(contentInfo.downloadUrls)) {
        return contentInfo.downloadUrls.length;
      }
      
      // Try to extract count from URL or content
      if (contentInfo) {
        const text = (contentInfo.title || '') + ' ' + (contentInfo.description || '');
        
        // Look for patterns like "5 photos", "3 images", etc.
        const countMatch = text.match(/(\d+)\s*(photos?|images?|items?)/i);
        if (countMatch) {
          const count = parseInt(countMatch[1]);
          if (count > 1) {
            Logger.info(`Carousel media count detected from text: ${count}`);
            return count;
          }
        }
      }
      
      // Default to 1 if no carousel detected
      return 1;
    } catch (error) {
      Logger.error('Error getting carousel media count:', error);
      return 1;
    }
  }
  


  extractVideoId(url) {
    try {
      const urlObj = new URL(url);
      
      // Extract video ID from various Facebook URL formats
      const patterns = [
        /\/videos\/(\d+)/,
        /\/watch\?v=(\d+)/,
        /\/video\.php\?v=(\d+)/,
        /\/([\w.-]+)\/videos\/(\d+)/,
        /facebook\.com\/.*\/videos\/(\d+)/,
        /facebook\.com\/video\.php\?v=(\d+)/,
        /facebook\.com\/watch\?v=(\d+)/,
        /facebook\.com\/.*\/posts\/(\d+)/,
        /facebook\.com\/permalink\.php\?story_fbid=(\d+)/
      ];

      for (const pattern of patterns) {
        const match = url.match(pattern);
        if (match) {
          return match[match.length - 1]; // Return the last captured group
        }
      }
      
      if (url.includes('v=')) {
        return urlObj.searchParams.get('v') || Date.now().toString();
      }
      
      // If no pattern matches, try to extract any number sequence that could be a video ID
      const fallbackMatch = url.match(/\/(\d{10,})/); // Look for long number sequences
      if (fallbackMatch) {
        return fallbackMatch[1];
      }
      
      // Fallback to timestamp
      return Date.now().toString();
    } catch (error) {
      return Date.now().toString();
    }
  }

  generateFilename(contentInfo, customFilename) {
    if (customFilename) {
      return this.sanitizeFilename(customFilename);
    }
    
    const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
    const isPhoto = contentInfo.type === 'photo';
    const title = contentInfo.title ? this.sanitizeFilename(contentInfo.title) : (isPhoto ? 'facebook_photo' : 'facebook_video');
    const defaultExtension = isPhoto ? 'jpg' : 'mp4';
    
    return `${title}_${timestamp}.${contentInfo.format || defaultExtension}`;
  }

  sanitizeFilename(filename) {
    return filename
      .replace(/[<>:"/\\|?*]/g, '_')
      .replace(/\s+/g, '_')
      .substring(0, 200); // Limit filename length
  }

  async downloadFile(url, outputPath, options = {}) {
    try {
      const { onProgress } = options;
      Logger.info(`Starting download to: ${outputPath}`);
      
      // Ensure output directory exists
      await this.ensureDirectoryExists(path.dirname(outputPath));
      
      // Use youtube-dl-exec for direct download
      const downloadOptions = {
        output: outputPath,
        noCheckCertificates: true,
        noWarnings: true,
        addHeader: [
          'User-Agent:Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
        ],
        format: 'best[ext=mp4]/best', // Prefer mp4 format
        retries: 3
      };
      
      // Create a promise that resolves when download completes
      const downloadPromise = new Promise((resolve, reject) => {
        const process = youtubedl.exec(url, downloadOptions);
        
        let lastProgress = 0;
        
        process.stdout.on('data', (data) => {
          const output = data.toString();
          Logger.info(`yt-dlp output: ${output.trim()}`);
          
          // Parse progress from yt-dlp output
          const progressMatch = output.match(/\[(\d+\.\d+)%\]/);
          if (progressMatch && onProgress) {
            const progress = parseFloat(progressMatch[1]);
            if (progress > lastProgress) {
              lastProgress = progress;
              onProgress(Math.round(progress));
            }
          }
        });
        
        process.stderr.on('data', (data) => {
          const error = data.toString();
          if (!error.includes('WARNING') && !error.includes('INFO')) {
            Logger.error(`yt-dlp error: ${error.trim()}`);
          }
        });
        
        process.on('close', (code) => {
          if (code === 0) {
            // Check if file was created
            if (require('fs').existsSync(outputPath)) {
              const stats = require('fs').statSync(outputPath);
              Logger.info(`Download completed successfully: ${outputPath} (${stats.size} bytes)`);
              resolve({
                success: true,
                filePath: outputPath,
                fileSize: stats.size
              });
            } else {
              reject(new Error('Download completed but file not found'));
            }
          } else {
            reject(new Error(`yt-dlp process exited with code ${code}`));
          }
        });
        
        process.on('error', (error) => {
          reject(new Error(`yt-dlp process error: ${error.message}`));
        });
      });
      
      return await downloadPromise;
      
    } catch (error) {
      Logger.error(`Download failed with yt-dlp: ${error.message}`);
      
      // Fallback to original HTTP download method
      Logger.info('Attempting fallback to HTTP download method...');
      return this.downloadFileHTTP(url, outputPath, options);
    }
  }
  
  async downloadFileHTTP(url, outputPath, options = {}) {
    return new Promise((resolve, reject) => {
      const { onProgress } = options;
      const urlObj = new URL(url);
      const protocol = urlObj.protocol === 'https:' ? https : http;
      
      const requestOptions = {
        hostname: urlObj.hostname,
        port: urlObj.port || (urlObj.protocol === 'https:' ? 443 : 80),
        path: urlObj.pathname + urlObj.search,
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
          'Accept': '*/*',
          'Accept-Language': 'en-US,en;q=0.9',
          'Accept-Encoding': 'gzip, deflate, br',
          'Connection': 'keep-alive'
        }
      };
      
      const req = protocol.request(requestOptions, (res) => {
        if (res.statusCode === 302 || res.statusCode === 301) {
          // Handle redirect
          const redirectUrl = res.headers.location;
          if (redirectUrl) {
            Logger.info(`Following redirect to: ${redirectUrl}`);
            this.downloadFileHTTP(redirectUrl, outputPath, options)
              .then(resolve)
              .catch(reject);
            return;
          }
        }
        
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode}: ${res.statusMessage}`));
          return;
        }
        
        const totalSize = parseInt(res.headers['content-length'], 10) || 0;
        let downloadedSize = 0;
        
        const fileStream = require('fs').createWriteStream(outputPath);
        
        res.on('data', (chunk) => {
          downloadedSize += chunk.length;
          if (onProgress && totalSize > 0) {
            const progress = Math.round((downloadedSize / totalSize) * 100);
            onProgress(progress);
          }
        });
        
        res.pipe(fileStream);
        
        fileStream.on('finish', () => {
          fileStream.close();
          Logger.info(`HTTP download completed: ${outputPath}`);
          resolve({
            success: true,
            filePath: outputPath,
            fileSize: downloadedSize
          });
        });
        
        fileStream.on('error', (error) => {
          fs.unlink(outputPath).catch(() => {}); // Clean up partial file
          reject(new Error(`File write error: ${error.message}`));
        });
      });
      
      req.on('error', (error) => {
        reject(new Error(`Request error: ${error.message}`));
      });
      
      req.setTimeout(60000, () => {
        req.destroy();
        reject(new Error('Download timeout'));
      });
      
      req.end();
    });
  }

  async ensureDirectoryExists(dirPath) {
    try {
      await fs.mkdir(dirPath, { recursive: true });
    } catch (error) {
      if (error.code !== 'EEXIST') {
        throw error;
      }
    }
  }

  isValidFacebookUrl(url) {
    try {
      const urlObj = new URL(url);
      const validDomains = [
        'facebook.com',
        'www.facebook.com',
        'm.facebook.com',
        'fb.watch'
      ];
      
      return validDomains.some(domain => urlObj.hostname.includes(domain));
    } catch (error) {
      return false;
    }
  }

  async addToQueue(url, options = {}) {
    this.downloadQueue.push({ url, options });
    
    if (!this.isProcessing) {
      await this.processQueue();
    }
  }

  async processQueue() {
    if (this.isProcessing || this.downloadQueue.length === 0) {
      return;
    }
    
    this.isProcessing = true;
    
    while (this.downloadQueue.length > 0) {
      const { url, options } = this.downloadQueue.shift();
      
      try {
        await this.downloadVideo(url, options);
      } catch (error) {
        Logger.error(`Queue processing error for ${url}:`, error);
      }
    }
    
    this.isProcessing = false;
  }

  clearQueue() {
    this.downloadQueue = [];
    this.isProcessing = false;
  }

  getQueueStatus() {
    return {
      queueLength: this.downloadQueue.length,
      isProcessing: this.isProcessing
    };
  }

  async downloadWithPuppeteer(url, options = {}) {
    try {
      if (!this.puppeteerDownloader) {
        if (!FacebookPuppeteerDownloader) {
          throw new Error('Puppeteer downloader not available');
        }
        this.puppeteerDownloader = new FacebookPuppeteerDownloader();
        await this.puppeteerDownloader.initialize();
      }
      
      const contentType = this.getContentType(url);
      const result = await this.puppeteerDownloader.downloadContent(
        url,
        this.options.downloadPath,
        {
          type: contentType || 'auto',
          quality: options.quality,
          ...options
        }
      );
      
      // Enhanced result with proper metadata and multiple files support
      const enhancedResult = {
        success: true,
        url,
        filename: result.filename,
        filePath: result.filePath,
        savePath: result.filePath,
        size: result.fileSize || 0,
        caption: result.caption || result.contentInfo?.caption || '',
        author: result.author || result.contentInfo?.uploader || 'Unknown',
        contentInfo: result.contentInfo || {
          caption: result.caption || '',
          description: result.caption || '',
          uploader: result.author || 'Unknown',
          type: contentType || 'unknown'
        },
        isCarousel: result.isCarousel || false,
        mediaCount: result.mediaCount || 1,
        downloadMethod: 'puppeteer',
        files: result.files || [{
          filename: result.filename,
          savePath: result.filePath,
          size: result.fileSize || 0
        }]
      };
      
      // Log carousel download info
      if (result.isCarousel && result.files && result.files.length > 1) {
        console.log(`🎠 Carousel download completed: ${result.files.length} files downloaded`);
        result.files.forEach((file, index) => {
          console.log(`📁 File ${index + 1}: ${file.filename} (${(file.fileSize / 1024 / 1024).toFixed(2)} MB)`);
        });
      }
      
      // Emit complete event
      this.emit('complete', enhancedResult);
      
      return enhancedResult;
      
    } catch (error) {
      console.error('❌ Puppeteer download error:', error.message);
      return {
        success: false,
        error: `Puppeteer download failed: ${error.message}`,
        downloadMethod: 'puppeteer'
      };
    }
  }

  setPuppeteerMode(enabled) {
    this.usePuppeteer = enabled;
    console.log(`🎭 Puppeteer mode ${enabled ? 'enabled' : 'disabled'}`);
  }

  async cleanup() {
    if (this.puppeteerDownloader) {
      await this.puppeteerDownloader.close();
      this.puppeteerDownloader = null;
    }
  }
}

module.exports = FacebookDownloader;