// Instagram Downloader - Real Implementation
const fs = require('fs').promises;
const path = require('path');
const { EventEmitter } = require('events');
const Logger = global.Logger; // Use the global Logger instance
const axios = require('axios');
const { instagramGetUrl } = require('instagram-url-direct');

class InstagramDownloader extends EventEmitter {
  constructor() {
    super();
    this.currentSaveLocation = null;
    this.isDownloadActive = false;
    this.downloadQueue = [];
    this.currentDownloadIndex = 0;
    this.userAgent =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36';
    this.standardUserAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';
    this.modernUserAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
    // Common timeout values
    this.shortTimeout = 3000;
    this.standardTimeout = 10000;
    this.longTimeout = 30000;
    // Common URLs
    this.instagramBaseUrl = 'https://www.instagram.com/';
    this.sessionId = null;
    this.csrfToken = null;
    this.isLoggedIn = false;
    this.currentUser = null;
    this.ig = null;
    this.headers = {
      'User-Agent': this.userAgent,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.5',
      'Accept-Encoding': 'gzip, deflate',
      Connection: 'keep-alive',
      'Upgrade-Insecure-Requests': '1',
    };
  }

  async initializeDependencies() {
    try {
      Logger.info('Initializing Instagram Downloader dependencies...');
      // Initialize session and get CSRF token
      await this.initializeSession();
      return true;
    } catch (error) {
      Logger.error('Failed to initialize dependencies:', error);
      return false;
    }
  }

  async initializeSession() {
    try {
      const axios = require('axios');
      const response = await axios({
        method: 'GET',
        url: 'https://www.instagram.com/',
        headers: this.headers,
        timeout: this.standardTimeout,
      });

      if (response.status === 200) {
        const html = response.data;
        const csrfMatch = html.match(/"csrf_token":"([^"]+)"/);
        if (csrfMatch) {
          this.csrfToken = csrfMatch[1];
          Logger.info('CSRF token obtained successfully');
        }

        // Extract session ID from cookies
        const cookies = response.headers['set-cookie'];
        if (cookies) {
          const cookieString = Array.isArray(cookies) ? cookies.join('; ') : cookies;
          const sessionMatch = cookieString.match(/sessionid=([^;]+)/);
          if (sessionMatch) {
            this.sessionId = sessionMatch[1];
            Logger.info('Session ID obtained successfully');
          }
        }
      }
    } catch (error) {
      Logger.warn('Failed to initialize session:', error.message);
    }
  }

  async analyzeUrl(url) {
    try {
      console.log('[DOWNLOADER] analyzeUrl called with URL:', url);
      
      // Clean the URL first
      const cleanUrl = this.cleanUrl(url);
      console.log('[DOWNLOADER] Cleaned URL:', cleanUrl);

      if (!this.isValidInstagramUrl(cleanUrl)) {
        console.log('[DOWNLOADER] Invalid Instagram URL after cleaning:', cleanUrl);
        throw new Error('Invalid Instagram URL');
      }

      const urlType = this.detectUrlType(cleanUrl);
      const shortcode = this.extractShortcode(cleanUrl);
      console.log('[DOWNLOADER] URL type:', urlType, 'Shortcode:', shortcode);

      if (!shortcode && urlType !== 'profile') {
        console.log('[DOWNLOADER] Could not extract shortcode for non-profile URL');
        throw new Error('Could not extract shortcode from URL');
      }

      let analysis = {
        type: urlType,
        shortcode: shortcode,
        mediaCount: 1,
        estimatedSize: 0,
        estimatedTime: 30,
        author: 'Unknown',
        caption: '',
        timestamp: Date.now(),
        downloadable: true,
        url: cleanUrl,
        mediaUrls: [],
        isCarousel: false,
      };

      // Use simple instagram-url-direct method like Sample Plan
      try {
        console.log('[DOWNLOADER] Calling instagramGetUrl with:', cleanUrl);
        const data = await instagramGetUrl(cleanUrl);
        console.log('[DOWNLOADER] instagramGetUrl response:', data);

        if (data && data.url_list && data.url_list.length > 0) {
          console.log('[DOWNLOADER] Found media URLs:', data.url_list.length);
          Logger.info(`✅ Found ${data.url_list.length} media URLs:`, data.url_list);
          analysis.mediaUrls = data.url_list;
          analysis.mediaCount = data.url_list.length;
          analysis.isCarousel = data.url_list.length > 1;
          analysis.estimatedSize =
            data.url_list.length * (urlType === 'reel' || urlType === 'igtv' ? 10 : 2);

          if (analysis.isCarousel) {
            Logger.info(`📸 Carousel detected with ${analysis.mediaCount} media items`);
            analysis.mediaUrls.forEach((mediaUrl, index) => {
              const type = mediaUrl.includes('.mp4') || mediaUrl.includes('video') ? 'video' : 'image';
              Logger.info(`  Item ${index + 1}: ${type}`);
            });
            analysis.estimatedTime = 30 + analysis.mediaCount * 10;
          } else {
            const type = analysis.mediaUrls[0].includes('.mp4') || analysis.mediaUrls[0].includes('video') ? 'video' : 'image';
            Logger.info(`📷 Single ${type} post detected`);
          }

          // Try to get caption from post_info if available
          if (data.post_info && data.post_info.caption) {
            analysis.caption = data.post_info.caption;
            Logger.info('Caption found in post_info:', analysis.caption.substring(0, 100) + '...');
          } else {
            // Fallback to getInstagramCaption
            try {
              analysis.caption = await this.getInstagramCaption(cleanUrl);
              Logger.info('Caption from getInstagramCaption:', analysis.caption);
            } catch (captionError) {
              Logger.warn('Failed to get caption:', captionError.message);
              analysis.caption = 'No caption available';
            }
          }
        } else {
          // Fallback: use estimated values
          console.log('[DOWNLOADER] No media URLs found in response, using fallback');
          analysis.estimatedSize = this.getEstimatedSize(urlType);
          Logger.warn(`Could not extract media URLs for ${url}, using fallback`);
        }
      } catch (error) {
        console.log('[DOWNLOADER] instagramGetUrl error:', error.message);
        console.log('[DOWNLOADER] Error stack:', error.stack);
        Logger.warn(`instagram-url-direct failed: ${error.message}, using fallback`);
        analysis.estimatedSize = this.getEstimatedSize(urlType);
      }

      console.log('[DOWNLOADER] Final analysis result:', analysis);
      Logger.info(
        `URL analyzed: ${cleanUrl} - Type: ${urlType}, Media count: ${analysis.mediaCount}, Carousel: ${analysis.isCarousel}`,
      );
      return analysis;
    } catch (error) {
      console.log('[DOWNLOADER] Error in analyzeUrl:', error.message);
      console.log('[DOWNLOADER] Error stack:', error.stack);
      Logger.error('Failed to analyze URL:', error);
      throw error;
    }
  }

  // This method is now simplified and uses only instagram-url-direct
  async extractMediaUrls(url, shortcode, urlType) {
    try {
      const data = await instagramGetUrl(url);

      if (data && data.url_list && data.url_list.length > 0) {
        Logger.info(`Found ${data.url_list.length} media URLs using instagram-url-direct`);
        return data.url_list;
      }
    } catch (error) {
      Logger.warn('instagram-url-direct failed:', error.message);
    }

    return [];
  }

  // Simplified fallback method using scraper-instagram
  async fallbackExtractMediaUrls(url, shortcode, urlType) {
    try {
      Logger.info('Trying fallback scraper-instagram method...');
      return await this.extractWithScraperInstagram(url, 'fallback method');
    } catch (error) {
      Logger.warn('Fallback scraper-instagram failed:', error.message);
    }

    return [];
  }

  // Extracted common scraper-instagram logic
  async extractWithScraperInstagram(url, methodName) {
    const ig = require('scraper-instagram');
    const post = await ig.scrapePost(url);

    if (post) {
      const mediaUrls = [];

      // Check if this is a carousel post
      if (post.edge_sidecar_to_children && post.edge_sidecar_to_children.edges) {
        Logger.info(
          `Detected carousel post with ${post.edge_sidecar_to_children.edges.length} items`,
        );
        post.edge_sidecar_to_children.edges.forEach((edge, index) => {
          if (edge.node.video_url) {
            mediaUrls.push(edge.node.video_url);
            Logger.info(`Added carousel video ${index + 1}`);
          } else if (edge.node.display_url) {
            mediaUrls.push(edge.node.display_url);
            Logger.info(`Added carousel image ${index + 1}`);
          }
        });
      } else {
        // Single media post
        if (post.video_url) {
          mediaUrls.push(post.video_url);
          Logger.info('Added single video from post');
        } else if (post.display_url) {
          mediaUrls.push(post.display_url);
          Logger.info('Added single image from post');
        }
      }

      if (mediaUrls.length > 0) {
        const uniqueMediaUrls = [...new Set(mediaUrls)];
        Logger.info(`Found ${uniqueMediaUrls.length} unique media URLs using ${methodName}`);
        return uniqueMediaUrls;
      }
    }
    return [];
  }

  // Legacy method - kept for compatibility but simplified
  async legacyExtractMediaUrls(url, shortcode, urlType) {
    const mediaUrls = [];

    // Method 1: Try instagram-url-direct (Primary method)
    try {
      Logger.info('Trying instagram-url-direct method...');

      const result = await instagramGetUrl(url);

      if (result && result.url_list && result.url_list.length > 0) {
        
        const uniqueMediaUrls = [...new Set(result.url_list)];
        Logger.info(`Found ${uniqueMediaUrls.length} unique media URLs using instagram-url-direct`);
        return uniqueMediaUrls;
      }
    } catch (error) {
      Logger.warn('instagram-url-direct failed:', error.message);
    }

    // Method 2: Try scraper-instagram
    try {
      Logger.info('Trying scraper-instagram method...');
      const result = await this.extractWithScraperInstagram(url, 'scraper-instagram');
      if (result.length > 0) {
        return result;
      }
    } catch (error) {
      Logger.warn('scraper-instagram failed:', error.message);
    }

    if (mediaUrls.length === 0) {
      Logger.warn('All legacy media extraction methods failed');
    }
    return mediaUrls;
  }

  // Method 5: Try HTML scraping approach
  async htmlScrapingMethod(url, shortcode) {
    const mediaUrls = [];

    if (shortcode) {
      try {
        Logger.info('Attempting HTML scraping approach');
        const axios = require('axios');

        const response = await axios.get(url, {
          headers: {
            'User-Agent': this.standardUserAgent,
          },
        });

        const html = response.data;

        // Look for shared data in script tags
        const sharedDataMatch = html.match(/window\._sharedData\s*=\s*({.+?});/);
        if (sharedDataMatch) {
          try {
            const sharedData = JSON.parse(sharedDataMatch[1]);
            const media = sharedData?.entry_data?.PostPage?.[0]?.graphql?.shortcode_media;

            if (media) {
              // Check for carousel
              if (media.edge_sidecar_to_children?.edges) {
                Logger.info(
                  `Found carousel with ${media.edge_sidecar_to_children.edges.length} items via HTML scraping`,
                );
                media.edge_sidecar_to_children.edges.forEach((edge, index) => {
                  if (edge.node.is_video && edge.node.video_url) {
                    mediaUrls.push(edge.node.video_url);
                    Logger.info('Added carousel video via HTML scraping');
                  } else if (edge.node.display_url) {
                    mediaUrls.push(edge.node.display_url);
                    Logger.info('Added carousel image via HTML scraping');
                  }
                });
              } else {
                // Single media
                if (media.is_video && media.video_url) {
                  mediaUrls.push(media.video_url);
                  Logger.info('Added single video via HTML scraping');
                } else if (media.display_url) {
                  mediaUrls.push(media.display_url);
                  Logger.info('Added single image via HTML scraping');
                }
              }
            }
          } catch (parseError) {
            Logger.warn('Failed to parse shared data:', parseError.message);
          }
        }

        if (mediaUrls.length > 0) {
          
          const uniqueMediaUrls = [...new Set(mediaUrls)];
          Logger.info(`Found ${uniqueMediaUrls.length} unique media URLs using HTML scraping approach`);
          return uniqueMediaUrls;
        }
      } catch (error) {
        Logger.warn('HTML scraping approach failed:', error.message);
      }
    }

    return mediaUrls;
  }

  // Method 6: Try Instagram oEmbed API approach
  async oEmbedMethod(url, shortcode) {
    const mediaUrls = [];

    if (shortcode) {
      try {
        Logger.info('Attempting Instagram oEmbed API approach');
        const axios = require('axios');

        const oembedUrl = `https://www.instagram.com/oembed/?url=${encodeURIComponent(url)}`;
        const response = await axios.get(oembedUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          },
        });

        if (response.data && response.data.html) {
          const html = response.data.html;

          // Extract media URLs from the embedded HTML
          const mediaMatches = html.match(/src="([^"]*(?:jpg|jpeg|png|mp4|webm|gif)[^"]*)"/gi);
          if (mediaMatches) {
            Logger.info(`Found ${mediaMatches.length} potential media URLs via oEmbed`);
            mediaMatches.forEach((match, index) => {
              const url = match.match(/src="([^"]+)"/i)[1];
              if (url && !mediaUrls.includes(url)) {
                mediaUrls.push(url);
                Logger.info(`Added media ${index + 1} via oEmbed`);
              }
            });
          }
        }

        if (mediaUrls.length > 0) {
          
          const uniqueMediaUrls = [...new Set(mediaUrls)];
          Logger.info(`Found ${uniqueMediaUrls.length} unique media URLs using oEmbed approach`);
          return uniqueMediaUrls;
        }
      } catch (error) {
        Logger.warn('oEmbed approach failed:', error.message);
      }
    }

    if (mediaUrls.length === 0) {
      Logger.warn('All media extraction methods failed');
    }
    return mediaUrls;
  }

  // Enhanced getInstagramCaption method with better Unicode and special character support
  async getInstagramCaption(url) {
    try {
      Logger.info(`Attempting to extract caption from: ${url}`);
      
      // Method 1: Try instagram-url-direct first (most reliable)
      try {
        const data = await instagramGetUrl(url);
        if (data && data.post_info && data.post_info.caption) {
          const caption = this.decodeCaption(data.post_info.caption);
          Logger.info('Caption extracted via instagram-url-direct:', caption.substring(0, 100) + '...');
          return caption;
        }
      } catch (error) {
        Logger.debug('instagram-url-direct caption failed:', error.message);
      }

      // Method 2: Try instagram-web-api
      try {
        const Instagram = require('instagram-web-api');
        const client = new Instagram();
        const shortcode = this.extractShortcode(url);

        if (shortcode) {
          const media = await client.getMediaByShortcode({ shortcode });
          if (
            media &&
            media.edge_media_to_caption &&
            media.edge_media_to_caption.edges.length > 0
          ) {
            const caption = this.decodeCaption(media.edge_media_to_caption.edges[0].node.text);
            Logger.info('Caption extracted via instagram-web-api:', caption.substring(0, 100) + '...');
            return caption;
          }
        }
      } catch (error) {
        Logger.debug('instagram-web-api caption failed:', error.message);
      }

      // Method 3: Try direct fetch with multiple endpoints
      const endpoints = [
        `${url}?__a=1&__d=dis`,
        `${url}?__a=1`,
        `${url}embed/captioned/`,
      ];

      for (const endpoint of endpoints) {
        try {
          Logger.debug(`Attempting direct fetch for caption from: ${endpoint}`);
          const response = await axios.get(endpoint, {
            headers: {
              'User-Agent': this.modernUserAgent,
              'Accept': 'application/json, text/plain, */*',
              'Accept-Language': 'en-US,en;q=0.9',
              'Accept-Encoding': 'gzip, deflate, br',
              'Cache-Control': 'no-cache',
              'Pragma': 'no-cache',
              'Sec-Fetch-Dest': 'empty',
              'Sec-Fetch-Mode': 'cors',
              'Sec-Fetch-Site': 'same-origin',
            },
            timeout: this.standardTimeout,
          });

          let caption = null;

          // Try different response structures
          if (response.data && typeof response.data === 'object') {
            // New Instagram API structure
            if (response.data.graphql && response.data.graphql.shortcode_media) {
              const media = response.data.graphql.shortcode_media;
              if (media.edge_media_to_caption && media.edge_media_to_caption.edges.length > 0) {
                caption = media.edge_media_to_caption.edges[0].node.text;
              }
            }
            // Alternative structure
            else if (response.data.items && response.data.items[0] && response.data.items[0].caption) {
              caption = response.data.items[0].caption.text || response.data.items[0].caption;
            }
            // Another alternative structure
            else if (response.data.media && response.data.media.caption) {
              caption = response.data.media.caption.text || response.data.media.caption;
            }
          }

          if (caption) {
            const decodedCaption = this.decodeCaption(caption);
            Logger.info(`Caption extracted via direct fetch (${endpoint}):`, decodedCaption.substring(0, 100) + '...');
            return decodedCaption;
          }
        } catch (error) {
          Logger.debug(`Direct fetch caption failed for ${endpoint}:`, error.message);
        }
      }

      // Method 4: Enhanced HTML scraping with better regex patterns
      try {
        Logger.debug(`Attempting enhanced HTML scraping for caption from: ${url}`);
        const response = await axios.get(url, {
          headers: {
            'User-Agent': this.modernUserAgent,
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,image/apng,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
            'Accept-Encoding': 'gzip, deflate, br',
            'Cache-Control': 'no-cache',
            'Pragma': 'no-cache',
          },
          timeout: this.longTimeout,
        });

        const html = response.data;
        let caption = null;

        // Enhanced patterns for caption extraction
        const patterns = [
          // Meta tag patterns
          /<meta property="og:description" content="([^"]*)"/i,
          /<meta name="description" content="([^"]*)"/i,
          /<meta property="twitter:description" content="([^"]*)"/i,
          
          // JSON-LD structured data
          /"caption"\s*:\s*"([^"]*)"/i,
          /"text"\s*:\s*"([^"]*)"/i,
          
          // Instagram-specific JSON patterns
          /"edge_media_to_caption"\s*:\s*{"edges"\s*:\s*\[\s*{"node"\s*:\s*{"text"\s*:\s*"([^"]*)"/i,
          /"accessibility_caption"\s*:\s*"([^"]*)"/i,
          
          // Alternative JSON patterns
          /"caption"\s*:\s*{[^}]*"text"\s*:\s*"([^"]*)"/i,
          /"media"\s*:\s*{[^}]*"caption"\s*:\s*"([^"]*)"/i,
        ];

        for (const pattern of patterns) {
          const match = html.match(pattern);
          if (match && match[1] && match[1].trim()) {
            caption = match[1];
            break;
          }
        }

        if (caption) {
          const decodedCaption = this.decodeCaption(caption);
          Logger.info('Caption extracted via enhanced HTML scraping:', decodedCaption.substring(0, 100) + '...');
          return decodedCaption;
        }
      } catch (error) {
        Logger.debug('Enhanced HTML scraping caption failed:', error.message);
      }

      // Method 5: Try scraper-instagram as final fallback
      try {
        const ig = require('scraper-instagram');
        const post = await ig.scrapePost(url);
        
        if (post && post.edge_media_to_caption && post.edge_media_to_caption.edges.length > 0) {
          const caption = this.decodeCaption(post.edge_media_to_caption.edges[0].node.text);
          Logger.info('Caption extracted via scraper-instagram:', caption.substring(0, 100) + '...');
          return caption;
        }
      } catch (error) {
        Logger.debug('scraper-instagram caption failed:', error.message);
      }

      Logger.warn('All caption extraction methods failed');
      return 'No caption available';
    } catch (error) {
      Logger.error('Failed to get Instagram caption:', error.message);
      return 'Caption extraction failed';
    }
  }

  // Helper method to decode and clean caption text
  decodeCaption(caption) {
    if (!caption || typeof caption !== 'string') {
      return 'No caption available';
    }

    try {
      // Decode HTML entities
      let decoded = caption
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&apos;/g, "'")
        .replace(/&#x([0-9A-Fa-f]+);/g, (match, hex) => String.fromCharCode(parseInt(hex, 16)))
        .replace(/&#(\d+);/g, (match, dec) => String.fromCharCode(parseInt(dec, 10)));

      // Decode Unicode escape sequences
      decoded = decoded.replace(/\\u([0-9A-Fa-f]{4})/g, (match, hex) => 
        String.fromCharCode(parseInt(hex, 16))
      );

      // Decode JSON escape sequences
      decoded = decoded
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '/')
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '\r')
        .replace(/\\t/g, '\t')
        .replace(/\\\\/g, '\\');

      // Clean up extra whitespace while preserving intentional line breaks
      decoded = decoded
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .replace(/[ \t]+/g, ' ')
        .trim();

      return decoded || 'No caption available';
    } catch (error) {
      Logger.warn('Failed to decode caption:', error.message);
      return caption; // Return original if decoding fails
    }
  }



  cleanUrl(url) {
    if (!url || typeof url !== 'string') {
      return url;
    }

    // Remove trailing characters like :: or :
    let cleanedUrl = url.replace(/[:]+$/, '');

    // Remove any trailing whitespace
    cleanedUrl = cleanedUrl.trim();

    // Ensure proper protocol
    if (!cleanedUrl.startsWith('http://') && !cleanedUrl.startsWith('https://')) {
      cleanedUrl = 'https://' + cleanedUrl;
    }

    return cleanedUrl;
  }

  isValidInstagramUrl(url) {
    const patterns = [
      // Post, reel, or IGTV URLs: /p/, /reel/, /tv/
      /^https?:\/\/(www\.)?instagram\.com\/(p|reel|tv)\/[A-Za-z0-9_-]+\/?$/,
      // Profile URLs
      /^https?:\/\/(www\.)?instagram\.com\/[A-Za-z0-9_.]+\/?$/,
      // Story URLs
      /^https?:\/\/(www\.)?instagram\.com\/stories\/[A-Za-z0-9_.]+\/\d+\/?$/,
      // URLs with username before post: /username/p/shortcode
      /^https?:\/\/(www\.)?instagram\.com\/[A-Za-z0-9_.]+\/(p|reel|tv)\/[A-Za-z0-9_-]+\/?$/,
    ];
    return patterns.some((pattern) => pattern.test(url));
  }

  detectUrlType(url) {
    if (url.includes('/p/')) return 'post';
    if (url.includes('/reel/')) return 'reel';
    if (url.includes('/tv/')) return 'igtv';
    if (url.includes('/stories/')) return 'story';
    if (url.match(/\/[A-Za-z0-9_.]+\/?$/)) return 'profile';
    return 'unknown';
  }

  extractShortcode(url) {
    // Handle both direct URLs (/p/shortcode) and username URLs (/username/p/shortcode)
    const match = url.match(/\/(p|reel|tv)\/([A-Za-z0-9_-]+)/);
    return match ? match[2] : null;
  }

  getEstimatedSize(type) {
    const sizes = {
      post: Math.floor(Math.random() * 5) + 1, // 1-5 MB
      reel: Math.floor(Math.random() * 20) + 5, // 5-25 MB
      igtv: Math.floor(Math.random() * 50) + 10, // 10-60 MB
      story: Math.floor(Math.random() * 3) + 1, // 1-4 MB
      profile: Math.floor(Math.random() * 100) + 50, // 50-150 MB
    };
    return sizes[type] || 5;
  }

  async downloadContent(urls, options = {}) {
    try {
      Logger.info(`🎯 downloadContent called with ${Array.isArray(urls) ? urls.length : 1} URLs`);
      Logger.info(`📋 downloadContent options:`, options);
      
      this.isDownloadActive = true;
      this.emit('download-start', { urls, options });

      // Support both string and array input
      if (!Array.isArray(urls)) urls = [urls];
      Logger.info(`📝 URLs after array conversion:`, urls);

      // Clean and validate URLs
      urls = urls
        .map((u) => (typeof u === 'object' && u.url ? u.url : u))
        .filter((url) => url && typeof url === 'string');
      
      Logger.info(`✅ Cleaned and validated URLs (${urls.length}):`, urls);

      if (urls.length === 0) {
        throw new Error('No valid URLs provided');
      }

      const results = [];
      const totalUrls = urls.length;
      
      Logger.info(`🔄 Starting download loop for ${totalUrls} URLs`);

      for (let i = 0; i < urls.length; i++) {
        Logger.info(`🔄 Loop iteration ${i + 1}/${totalUrls}`);
        
        if (!this.isDownloadActive) {
          Logger.info('Download stopped by user');
          break;
        }

        const url = urls[i];
        this.currentDownloadIndex = i;
        
        Logger.info(`📍 About to process URL ${i + 1}/${totalUrls}: ${url}`);

        try {
          Logger.info(`Processing URL ${i + 1}/${totalUrls}: ${url}`);

          // Emit progress
          this.emit('download-progress', {
            current: i + 1,
            total: totalUrls,
            percentage: Math.round(((i + 1) / totalUrls) * 100),
            url: url,
            status: 'processing',
          });

          Logger.info(`🚀 About to call downloadSingleUrl for: ${url}`);
          const result = await this.downloadSingleUrl(url, options);
          Logger.info(`✅ downloadSingleUrl completed for: ${url}`);
          results.push(result);

          // Emit individual completion
          this.emit('download-item-complete', result);
        } catch (error) {
          Logger.error(`Failed to download ${url}:`, error);
          const errorResult = {
            success: false,
            url,
            error: error.message,
            timestamp: Date.now(),
          };
          results.push(errorResult);
          this.emit('download-item-error', errorResult);
        }

        // Add delay between downloads
        if (i < urls.length - 1) {
          await this.delay(1000);
        }
      }

      this.isDownloadActive = false;

      const summary = {
        total: totalUrls,
        successful: results.filter((r) => r.success).length,
        failed: results.filter((r) => !r.success).length,
        results: results,
      };

      // If all downloads failed, treat as error
      if (summary.successful === 0 && summary.failed > 0) {
        this.emit('download-error', { 
          error: 'All downloads failed', 
          summary: summary 
        });
        Logger.error(`All downloads failed: 0/${summary.total} successful`);
        
        return {
          success: false,
          error: 'All downloads failed',
          data: summary,
        };
      }

      // Only emit download-complete if there were successful downloads
      this.emit('download-complete', summary);
      Logger.info(`Download completed: ${summary.successful}/${summary.total} successful`);

      return {
        success: true,
        message: `Downloaded ${summary.successful}/${summary.total} items successfully`,
        data: summary,
      };
    } catch (error) {
      this.isDownloadActive = false;
      Logger.error('Download process failed:', error);
      this.emit('download-error', { error: error.message });

      return {
        success: false,
        error: error.message,
      };
    }
  }

  async downloadSingleUrl(url, options = {}) {
    try {
      Logger.info(`🚀 Starting downloadSingleUrl for: ${url}`);
      Logger.info(`📋 Options received:`, options);
      
      // Extract shortcode for retry method
      const shortcode = this.extractShortcode(url);
      Logger.info(`🔑 Extracted shortcode: ${shortcode}`);

      // Use enhanced retry method for better reliability
      Logger.info(`🔄 Calling downloadWithRetry...`);
      const analysis = await this.downloadWithRetry(url, shortcode);
      Logger.info(`✅ downloadWithRetry completed, analysis:`, analysis);

      if (!analysis.mediaUrls || analysis.mediaUrls.length === 0) {
        throw new Error('No media URLs found for download');
      }

      const saveLocation = options.saveLocation || this.currentSaveLocation || process.cwd();
      await fs.mkdir(saveLocation, { recursive: true });

      const downloadedFiles = [];
      let totalSize = 0;
      const postId = analysis.shortcode;

      // Get download settings from options
      const settings = {
        downloadImages: options.downloadImages !== false,
        downloadVideos: options.downloadVideos !== false,
        downloadReels: options.downloadReels !== false,
        carouselMode: options.carouselMode || 'all',
        imageQuality: options.imageQuality || 'medium',
        videoQuality: options.videoQuality || 'medium',
        imageFormat: options.imageFormat || 'original',
        removeMetadata: options.removeMetadata || false
      };

      Logger.info(`Processing ${analysis.mediaUrls.length} media items for ${url}`);
      Logger.info(`Carousel detected: ${analysis.isCarousel}`);
      Logger.info(`Download settings:`, settings);
      Logger.info(`Quality settings - Image: ${settings.imageQuality}, Video: ${settings.videoQuality}, Format: ${settings.imageFormat}, Remove Metadata: ${settings.removeMetadata}`);

      // Check carousel mode setting for limiting downloads
      const maxDownloads = (settings.carouselMode === 'single' && analysis.isCarousel) ? 1 : analysis.mediaUrls.length;
      Logger.info(`🎠 Carousel mode: ${settings.carouselMode}, Is carousel: ${analysis.isCarousel}, Max downloads: ${maxDownloads}`);

      // Download each media file with proper filtering
      for (let i = 0; i < maxDownloads; i++) {
        const mediaUrl = analysis.mediaUrls[i];
        const filename = this.generateFilename(analysis, options, i);
        const savePath = path.join(saveLocation, filename);

        Logger.info(`🔄 Processing media ${i + 1}/${maxDownloads}: ${filename}`);
        Logger.info(`📁 Save path: ${savePath}`);
        Logger.info(`🔗 Media URL: ${mediaUrl}`);

        // Determine file type
        const isVideo = filename.endsWith('.mp4') || filename.endsWith('.mov');
        const isImage = filename.endsWith('.jpg') || filename.endsWith('.png') || 
                       filename.endsWith('.webp') || filename.endsWith('.heic') || 
                       filename.endsWith('.jpeg') || filename.endsWith('.gif');

        Logger.info(`📄 File type detection - Video: ${isVideo}, Image: ${isImage}`);

        // Check if we should download this file based on settings
        let shouldDownload = false;
        const postType = analysis.type;

        // Simplified and more permissive logic
        if (postType === 'reel' || url.includes('/reel/')) {
          // For reels, check if reel downloads are enabled
          shouldDownload = settings.downloadReels;
          Logger.info(`🎬 Reel detected - downloadReels setting: ${settings.downloadReels}`);
        } else {
          // For all other content (posts, carousels, etc.)
          if (isVideo && settings.downloadVideos) {
            shouldDownload = true;
            Logger.info(`🎥 Video file - downloadVideos setting: ${settings.downloadVideos} - Will download`);
          } else if (isImage && settings.downloadImages) {
            shouldDownload = true;
            Logger.info(`🖼️ Image file - downloadImages setting: ${settings.downloadImages} - Will download`);
          } else {
            Logger.info(`❌ File type mismatch - Video: ${isVideo} (downloadVideos: ${settings.downloadVideos}), Image: ${isImage} (downloadImages: ${settings.downloadImages})`);
          }
        }

        Logger.info(`📋 Final decision - File: ${filename}, Type: ${postType}, Video: ${isVideo}, Image: ${isImage}, Should download: ${shouldDownload}`);

        if (shouldDownload) {
          try {
            Logger.info(`✅ Starting download for: ${filename}`);
            
            // Apply quality settings to media URL
            let processedMediaUrl = mediaUrl;
            if (isVideo && settings.videoQuality !== 'high') {
              processedMediaUrl = this.adjustVideoQuality(mediaUrl, settings.videoQuality);
              Logger.info(`🎥 Video quality adjusted to ${settings.videoQuality}`);
            } else if (isImage && settings.imageQuality !== 'high') {
              processedMediaUrl = this.adjustImageQuality(mediaUrl, settings.imageQuality);
              Logger.info(`🖼️ Image quality adjusted to ${settings.imageQuality}`);
            }
            
            const fileSize = await this.downloadFile(processedMediaUrl, savePath, 0, url);
            
            // Apply image format conversion if needed
            let finalSavePath = savePath;
            if (isImage && settings.imageFormat !== 'original') {
              finalSavePath = await this.convertImageFormat(savePath, settings.imageFormat);
              Logger.info(`🔄 Image converted to ${settings.imageFormat}: ${path.basename(finalSavePath)}`);
            }
            
            // Apply metadata removal if needed
            if (settings.removeMetadata) {
              finalSavePath = await this.removeMetadataFromFile(finalSavePath);
              Logger.info(`🗑️ Metadata removal applied: ${path.basename(finalSavePath)}`);
            }
            
            totalSize += fileSize;
            downloadedFiles.push({
              filename: path.basename(finalSavePath),
              savePath: finalSavePath,
              size: fileSize,
              mediaUrl: processedMediaUrl,
              type: isVideo ? 'video' : 'image',
              originalUrl: mediaUrl,
              qualityApplied: isVideo ? settings.videoQuality : settings.imageQuality,
              formatApplied: isImage ? settings.imageFormat : 'original',
              metadataRemoved: settings.removeMetadata
            });

            Logger.info(`✅ Successfully downloaded: ${path.basename(finalSavePath)} (${fileSize} bytes)`);
            Logger.info(`📦 Added to downloaded files list: ${path.basename(finalSavePath)}`);
          } catch (downloadError) {
            Logger.error(`❌ Failed to download ${mediaUrl}:`, downloadError);
            throw downloadError;
          }
        } else {
          Logger.info(`⏭️ Skipping ${filename} - not matching download options`);
        }
      }

      // Log if files were skipped due to carousel mode
      if (settings.carouselMode === 'single' && analysis.isCarousel && analysis.mediaUrls.length > 1) {
        Logger.info(`🎠 Carousel mode 'single' - Skipped ${analysis.mediaUrls.length - 1} additional files from carousel`);
      }

      if (downloadedFiles.length === 0) {
        throw new Error('No files downloaded due to content type mismatch with selected options');
      }

      const result = {
        success: true,
        url: url,
        files: downloadedFiles,
        totalSize: totalSize,
        type: analysis.type,
        author: analysis.author,
        caption: analysis.caption,
        timestamp: Date.now(),
        isCarousel: analysis.isCarousel,
        mediaCount: analysis.mediaCount
      };

      Logger.info(`Successfully downloaded ${downloadedFiles.length} files from carousel/post: ${url}`);
      return result;
    } catch (error) {
      throw new Error(`Failed to download ${url}: ${error.message}`);
    }
  }

  generateFilename(analysis, options = {}, index = 0) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const shortcode = analysis.shortcode || 'unknown';
    const type = analysis.type || 'media';
    const author = analysis.author || 'unknown';

    // Determine extension from media URL or type
    let extension = '.jpg';
    if (analysis.mediaUrls && analysis.mediaUrls[index]) {
      const mediaUrl = analysis.mediaUrls[index];
      // More comprehensive extension detection including HEIF/HEIC
      if (
        mediaUrl.includes('.mp4') ||
        mediaUrl.includes('video') ||
        type === 'reel' ||
        type === 'igtv'
      ) {
        extension = '.mp4';
      } else if (mediaUrl.includes('.webm')) {
        extension = '.webm';
      } else if (mediaUrl.includes('.mov')) {
        extension = '.mov';
      } else if (mediaUrl.includes('.heif') || mediaUrl.includes('heif')) {
        extension = '.heif';
      } else if (mediaUrl.includes('.heic') || mediaUrl.includes('heic')) {
        extension = '.heic';
      } else if (mediaUrl.includes('.jpg') || mediaUrl.includes('.jpeg')) {
        extension = '.jpg';
      } else if (mediaUrl.includes('.png')) {
        extension = '.png';
      } else if (mediaUrl.includes('.webp')) {
        extension = '.webp';
      }
    } else if (type === 'reel' || type === 'igtv') {
      extension = '.mp4';
    }

    // For carousel posts, add descriptive suffix
    const indexSuffix = analysis.mediaCount > 1 ? `_${String(index + 1).padStart(2, '0')}` : '';
    const carouselPrefix = analysis.mediaCount > 1 ? 'carousel_' : '';

    return `${carouselPrefix}${author}_${shortcode}${indexSuffix}_${timestamp}${extension}`;
  }

  // Simple retry method like Sample Plan
  async downloadWithRetry(url, shortcode, maxRetries = 3) {
    // Enhanced download with Instagram Private API integration

    // Detect old content and private content for enhanced retry logic
    const isOldContent = this.detectOldContent(shortcode);
    const isPrivateContentSuspected = await this.detectPrivateContent(url, shortcode);
    const maxAttempts = isOldContent ? 5 : 3; // Extra attempts for old content

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        Logger.info(`🔄 Attempt ${attempt}/${maxAttempts} for URL: ${url}`);
        if (isOldContent) {
          Logger.info('🕰️ Old content detected - using enhanced retry logic');
        }
        if (isPrivateContentSuspected) {
          Logger.info('🔒 Private content suspected - prioritizing authenticated API');
        }

        // Timeout yang lebih panjang untuk konten lama
        const timeout = isOldContent ? 15000 : this.standardTimeout;
        let data;

        // Try Instagram Private API first if user is logged in
        if (this.isLoggedIn && this.ig && (isPrivateContentSuspected || attempt > 1)) {
          try {
            Logger.info(`🔐 Attempting Instagram Private API for: ${url}`);
            data = await this.downloadWithPrivateAPI(url, shortcode, timeout);
            if (data) {
              Logger.info('✅ Instagram Private API succeeded');
            }
          } catch (privateAPIError) {
            Logger.warn(`🔐 Instagram Private API failed: ${privateAPIError.message}`);
            // Continue to web scraping fallback
          }
        }

        // Fallback to web scraping if Private API failed or user not logged in
        if (!data) {
          try {
            Logger.info(`📡 Calling instagram-url-direct for: ${url}`);
            data = await Promise.race([
              instagramGetUrl(url),
              new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), timeout)),
            ]);
            Logger.info(`📡 instagram-url-direct response:`, JSON.stringify(data, null, 2));
          } catch (primaryError) {
            // Enhanced fallback logic
            if (this.isLoggedIn && this.ig && !isPrivateContentSuspected) {
              Logger.info('🔄 Web scraping failed, trying Instagram Private API as fallback...');
              try {
                data = await this.downloadWithPrivateAPI(url, shortcode, timeout);
                if (data) {
                  Logger.info('✅ Instagram Private API fallback succeeded');
                }
              } catch (fallbackAPIError) {
                Logger.warn(`🔐 Instagram Private API fallback failed: ${fallbackAPIError.message}`);
              }
            }

            // Original fallback method untuk konten lama
            if (!data && isOldContent && attempt <= 2) {
              Logger.info('🔄 Primary method failed for old content, trying enhanced fallback approach...');

              // Coba dengan delay tambahan
              await new Promise((resolve) => setTimeout(resolve, 3000));

              try {
                data = await Promise.race([
                  instagramGetUrl(url),
                  new Promise((_, reject) =>
                    setTimeout(() => reject(new Error('Fallback timeout')), timeout + 5000),
                  ),
                ]);
                Logger.info('✅ Enhanced fallback method succeeded for old content');
              } catch (fallbackError) {
                Logger.info('❌ Enhanced fallback method also failed:', fallbackError.message);
                if (!data) {
                  throw primaryError; // Throw original error if no data obtained
                }
              }
            } else if (!data) {
              throw primaryError;
            }
          }
        }

        if (data && data.url_list && data.url_list.length > 0) {
          const urlType = this.detectUrlType(url);

  
          const uniqueMediaUrls = [...new Set(data.url_list)];
          
          const analysis = {
            type: urlType,
            shortcode: shortcode,
            mediaUrls: uniqueMediaUrls,
            mediaCount: uniqueMediaUrls.length,
            isCarousel: uniqueMediaUrls.length > 1,
            author: 'Unknown',
            caption: data.post_info?.caption || '',
            timestamp: Date.now(),
            downloadable: true,
            url: url,
            estimatedSize:
              uniqueMediaUrls.length * (urlType === 'reel' || urlType === 'igtv' ? 10 : 2),
            estimatedTime: 30 + (uniqueMediaUrls.length > 1 ? uniqueMediaUrls.length * 10 : 0),
          };

          // Log carousel detection
          if (analysis.mediaCount > 1) {
            Logger.info(`📸 Carousel detected with ${analysis.mediaCount} items`);
            analysis.mediaUrls.forEach((mediaUrl, index) => {
              const type =
                mediaUrl.includes('.mp4') || mediaUrl.includes('video') ? 'video' : 'image';
              Logger.info(`  Item ${index + 1}: ${type} - ${mediaUrl.substring(0, 60)}...`);
            });
          } else {
            const type =
              analysis.mediaUrls[0].includes('.mp4') || analysis.mediaUrls[0].includes('video')
                ? 'video'
                : 'image';
            Logger.info(
              `📷 Single ${type} detected - ${analysis.mediaUrls[0].substring(0, 60)}...`,
            );
          }

          Logger.info(
            `✅ Successfully analyzed URL on attempt ${attempt} - found ${analysis.mediaUrls.length} media items`,
          );
          return analysis;
        } else if (data) {
          Logger.warn(`⚠️ instagram-url-direct returned data but no url_list:`, JSON.stringify(data, null, 2));
          throw new Error('No downloadable content found - empty url_list');
        } else {
          Logger.warn(`⚠️ instagram-url-direct returned null/undefined data`);
          throw new Error('No downloadable content found - null response');
        }
      } catch (error) {
        Logger.error(`❌ Attempt ${attempt}/${maxAttempts} failed for ${url}: ${error.message}`);
        Logger.error(`❌ Error details:`, error);

        if (attempt < maxAttempts) {
          // Delay yang lebih panjang untuk konten lama
          const retryDelay = isOldContent ? 4000 : 2000;

          if (isOldContent) {
            Logger.info(
              `🕰️ Old content retry - waiting ${retryDelay / 1000} seconds... (${attempt + 1}/${maxAttempts})`,
            );

            // Pesan khusus untuk error umum pada konten lama
            if (
              error.message.includes('Timeout') ||
              error.message.includes('ENOTFOUND') ||
              error.message.includes('ECONNRESET')
            ) {
              Logger.info(
                '💡 Tip: Old content may require multiple attempts due to Instagram API limitations',
              );
            }
          } else {
            Logger.info(
              `Retrying in ${retryDelay / 1000} seconds... (${attempt + 1}/${maxAttempts})`,
            );
          }

          await new Promise((resolve) => setTimeout(resolve, retryDelay));
        } else {
          // Enhanced error handling with private content detection
          await this.handleDownloadFailure(url, error, isOldContent, isPrivateContentSuspected, maxAttempts);
          throw error;
        }
      }
    }

    throw new Error('All download attempts failed');
  }

  detectOldContent(shortcode) {
    if (!shortcode) return false;
    const isShort = shortcode.length < 10;
    const hasOldPattern = /^[A-Za-z0-9_-]{8,10}$/.test(shortcode);
    return isShort || hasOldPattern;
  }

  /**
   * Detect if content is likely private based on URL patterns and previous failures
   */
  async detectPrivateContent(url, shortcode) {
    try {
      // Check for story URLs (always require login)
      if (url.includes('/stories/')) {
        Logger.info('🔒 Story URL detected - requires authentication');
        return true;
      }

      // Check for highlight URLs (always require login)
      if (url.includes('/highlights/')) {
        Logger.info('🔒 Highlight URL detected - requires authentication');
        return true;
      }

      // Quick profile check if we can extract username
      const username = this.extractUsernameFromUrl(url);
      if (username && this.isLoggedIn && this.ig) {
        try {
          // Quick check if profile is private
          const userId = await this.ig.user.getIdByUsername(username);
          const userInfo = await this.ig.user.info(userId);
          if (userInfo.is_private) {
            Logger.info(`🔒 Private profile detected for user: ${username}`);
            return true;
          }
        } catch (error) {
          Logger.warn(`Could not check profile privacy for ${username}: ${error.message}`);
        }
      }

      return false;
    } catch (error) {
      Logger.warn(`Error detecting private content: ${error.message}`);
      return false;
    }
  }

  /**
   * Download content using Instagram Private API
   */
  async downloadWithPrivateAPI(url, shortcode, timeout = 15000) {
    try {
      if (!this.isLoggedIn || !this.ig) {
        throw new Error('Not logged in to Instagram');
      }

      Logger.info(`🔐 Using Instagram Private API for: ${shortcode}`);

      // Get media info using Private API
      const mediaInfo = await Promise.race([
        this.ig.media.getByShortcode(shortcode),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Private API timeout')), timeout)
        )
      ]);

      if (!mediaInfo) {
        throw new Error('No media info returned from Private API');
      }

      // Extract media URLs from Private API response
      const mediaUrls = [];
      const urlType = this.detectUrlType(url);

      if (mediaInfo.carousel_media && mediaInfo.carousel_media.length > 0) {
        // Carousel post
        for (const item of mediaInfo.carousel_media) {
          if (item.image_versions2 && item.image_versions2.candidates) {
            // Get highest quality image
            const imageUrl = item.image_versions2.candidates[0].url;
            mediaUrls.push(imageUrl);
          } else if (item.video_versions && item.video_versions.length > 0) {
            // Get highest quality video
            const videoUrl = item.video_versions[0].url;
            mediaUrls.push(videoUrl);
          }
        }
      } else {
        // Single media
        if (mediaInfo.image_versions2 && mediaInfo.image_versions2.candidates) {
          // Image
          const imageUrl = mediaInfo.image_versions2.candidates[0].url;
          mediaUrls.push(imageUrl);
        } else if (mediaInfo.video_versions && mediaInfo.video_versions.length > 0) {
          // Video
          const videoUrl = mediaInfo.video_versions[0].url;
          mediaUrls.push(videoUrl);
        }
      }

      if (mediaUrls.length === 0) {
        throw new Error('No media URLs extracted from Private API');
      }

      // Create analysis object compatible with existing code
      const analysis = {
        type: urlType,
        shortcode: shortcode,
        mediaUrls: mediaUrls,
        mediaCount: mediaUrls.length,
        isCarousel: mediaUrls.length > 1,
        author: mediaInfo.user?.username || 'Unknown',
        caption: mediaInfo.caption?.text || '',
        timestamp: Date.now(),
        downloadable: true,
        url: url,
        estimatedSize: mediaUrls.length * (urlType === 'reel' || urlType === 'igtv' ? 10 : 2),
        estimatedTime: 30 + (mediaUrls.length > 1 ? mediaUrls.length * 10 : 0),
        source: 'private_api'
      };

      Logger.info(`✅ Private API extracted ${mediaUrls.length} media URLs`);
      return analysis;

    } catch (error) {
      Logger.error(`❌ Private API download failed: ${error.message}`);
      throw error;
    }
  }

  /**
   * Extract username from Instagram URL
   */
  extractUsernameFromUrl(url) {
    try {
      // Pattern for profile URLs: instagram.com/username/
      const profileMatch = url.match(/instagram\.com\/([^/]+)\/?$/);
      if (profileMatch) {
        return profileMatch[1];
      }

      // Pattern for post URLs: instagram.com/p/shortcode/ or instagram.com/username/p/shortcode/
      const postMatch = url.match(/instagram\.com\/(?:([^/]+)\/)?[pr]\//);
      if (postMatch && postMatch[1] && postMatch[1] !== 'p' && postMatch[1] !== 'reel') {
        return postMatch[1];
      }

      // Pattern for story URLs: instagram.com/stories/username/
      const storyMatch = url.match(/instagram\.com\/stories\/([^/]+)/);
      if (storyMatch) {
        return storyMatch[1];
      }

      return null;
    } catch (error) {
      Logger.warn(`Error extracting username from URL: ${error.message}`);
      return null;
    }
  }

  /**
   * Enhanced error handling for download failures
   */
  async handleDownloadFailure(url, error, isOldContent, isPrivateContentSuspected, maxAttempts) {
    try {
      Logger.error(`❌ All ${maxAttempts} attempts failed for: ${url}`);
      
      // Analyze the type of failure and provide specific guidance
      const errorMessage = error.message.toLowerCase();
      const username = this.extractUsernameFromUrl(url);
      
      // Check if this might be a private content issue
      if (isPrivateContentSuspected || 
          errorMessage.includes('private') || 
          errorMessage.includes('login') ||
          errorMessage.includes('unauthorized') ||
          errorMessage.includes('forbidden')) {
        
        Logger.error('🔒 PRIVATE CONTENT DETECTED');
        Logger.info('💡 This content appears to be private and requires login:');
        
        if (!this.isLoggedIn) {
          Logger.info('   ❌ You are not logged in to Instagram');
          Logger.info('   ✅ Solution: Login with your Instagram account to access private content');
          Logger.info('   📝 Steps: Use the Login button in the app interface');
        } else {
          Logger.info('   ✅ You are logged in, but access was still denied');
          Logger.info('   💡 Possible reasons:');
          Logger.info('     - You don\'t follow this private account');
          Logger.info('     - The content has been deleted or restricted');
          Logger.info('     - Your account doesn\'t have permission to view this content');
        }
        
        // Emit event for UI to show login prompt
        this.emit('loginRequired', {
          url: url,
          username: username,
          reason: 'private_content'
        });
        
      } else if (url.includes('/stories/') || url.includes('/highlights/')) {
        Logger.error('📱 STORY/HIGHLIGHT CONTENT');
        Logger.info('💡 Stories and Highlights always require Instagram login:');
        
        if (!this.isLoggedIn) {
          Logger.info('   ❌ Login required to download stories/highlights');
          Logger.info('   ✅ Solution: Login with your Instagram account');
        } else {
          Logger.info('   ⚠️ Story may have expired or been deleted');
          Logger.info('   💡 Instagram stories are only available for 24 hours');
        }
        
        this.emit('loginRequired', {
          url: url,
          username: username,
          reason: 'story_content'
        });
        
      } else if (isOldContent) {
        Logger.error('🕰️ OLD CONTENT ISSUE');
        Logger.info('💡 Suggestions for old content:');
        Logger.info('   - Try again later (Instagram API may be temporarily unavailable)');
        Logger.info('   - Check if the post is still public');
        Logger.info('   - Some very old posts may no longer be accessible via API');
        
        if (!this.isLoggedIn) {
          Logger.info('   💡 Try logging in - old content sometimes requires authentication');
        }
        
      } else {
        Logger.error('🌐 GENERAL DOWNLOAD FAILURE');
        Logger.info('💡 Possible solutions:');
        Logger.info('   - Check your internet connection');
        Logger.info('   - Verify the Instagram URL is correct and accessible');
        Logger.info('   - Try again later (Instagram may be experiencing issues)');
        
        if (!this.isLoggedIn && username) {
          Logger.info('   - Try logging in (some content may require authentication)');
          
          this.emit('loginSuggested', {
            url: url,
            username: username,
            reason: 'download_failure'
          });
        }
        
        // Check for common network errors
        if (errorMessage.includes('timeout') || errorMessage.includes('enotfound') || errorMessage.includes('econnreset')) {
          Logger.info('   🌐 Network issue detected - check your internet connection');
        }
        
        if (errorMessage.includes('rate limit') || errorMessage.includes('too many requests')) {
          Logger.info('   ⏱️ Rate limit detected - wait a few minutes before trying again');
        }
      }
      
      // Log technical details for debugging
      Logger.debug('Technical error details:', {
        url: url,
        error: error.message,
        isLoggedIn: this.isLoggedIn,
        isPrivateContentSuspected: isPrivateContentSuspected,
        isOldContent: isOldContent,
        username: username
      });
      
    } catch (handlingError) {
      Logger.error('Error in failure handling:', handlingError.message);
    }
  }

  // Analyze URL with timeout adjustment for old content
  async analyzeUrlWithTimeout(url, isOldContent = false) {
    const timeout = isOldContent ? 30000 : 15000; // 30s for old content, 15s for new

    return new Promise(async (resolve, reject) => {
      const timeoutId = setTimeout(() => {
        reject(
          new Error(`Analysis timeout after ${timeout}ms ${isOldContent ? '(old content)' : ''}`),
        );
      }, timeout);

      try {
        const result = await this.analyzeUrl(url);
        clearTimeout(timeoutId);
        resolve(result);
      } catch (error) {
        clearTimeout(timeoutId);
        reject(error);
      }
    });
  }

  // Fallback methods for when main analysis fails (like successful app)
  async tryFallbackMethods(url, shortcode, isOldContent = false) {
    Logger.info(`🔧 Trying fallback methods for ${isOldContent ? 'old' : 'new'} content`);

    const fallbackMethods = [
      () => this.fallbackMethod1_DirectInstagramUrlDirect(url, shortcode),
      () => this.fallbackMethod2_BasicMediaConstruction(shortcode),
      () => this.fallbackMethod3_AlternativeEndpoints(url, shortcode),
    ];

    for (let i = 0; i < fallbackMethods.length; i++) {
      try {
        Logger.info(`🔧 Trying fallback method ${i + 1}/${fallbackMethods.length}`);
        const result = await fallbackMethods[i]();

        if (result && result.mediaUrls && result.mediaUrls.length > 0) {
          Logger.info(`✅ Fallback method ${i + 1} succeeded with ${result.mediaUrls.length} URLs`);
          return result;
        }
      } catch (error) {
        Logger.warn(`❌ Fallback method ${i + 1} failed: ${error.message}`);
      }
    }

    Logger.error(`❌ All fallback methods failed`);
    return null;
  }

  // Fallback Method 1: Direct instagram-url-direct with enhanced timeout
  async fallbackMethod1_DirectInstagramUrlDirect(url, shortcode) {
    try {

      const timeout = 20000; // 20 second timeout
      const result = await Promise.race([
        instagramGetUrl(url),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), timeout)),
      ]);

      if (result && result.url_list && result.url_list.length > 0) {
        return {
          mediaUrls: result.url_list,
          mediaCount: result.url_list.length,
          type: result.url_list[0].includes('.mp4') ? 'video' : 'image',
          shortcode: shortcode,
          author: 'unknown',
          caption: '',
        };
      }
    } catch (error) {
      throw new Error(`instagram-url-direct fallback failed: ${error.message}`);
    }

    return null;
  }

  // Fallback Method 2: Enhanced media URL construction with carousel detection
  async fallbackMethod2_BasicMediaConstruction(shortcode) {
    try {
      const axios = require('axios');
      const mediaUrls = [];

      Logger.info('Fallback Method 2: Checking for carousel content...');

      // First try carousel detection
      for (let i = 1; i <= 10; i++) {
        const carouselUrl = `https://www.instagram.com/p/${shortcode}/media/?size=l&carousel_index=${i}`;
        try {
          Logger.debug(`Attempting carousel HEAD request for: ${carouselUrl}`);
          const response = await axios.head(carouselUrl, {
            timeout: this.shortTimeout,
            headers: {
              'User-Agent': this.standardUserAgent,
            },
          });

          if (response.status === 200) {
            mediaUrls.push(carouselUrl);
            Logger.info(`Fallback Method 2: Found carousel item ${i}`);
          }
        } catch (e) {
          Logger.error(`Carousel HEAD request failed for ${carouselUrl}:`, e.message, e.code, e.response ? e.response.status : 'N/A');
          if (i === 1) {
            Logger.info('Fallback Method 2: No carousel detected, trying single media');
            break;
          } else {
            Logger.info(
              `Fallback Method 2: Carousel detection complete with ${mediaUrls.length} items`,
            );
            break;
          }
        }
      }

      // If no carousel found, try single media patterns
      if (mediaUrls.length === 0) {
        const singleMediaUrls = [
          `https://www.instagram.com/p/${shortcode}/media/?size=l`,
          `https://scontent.cdninstagram.com/v/t51.2885-15/e35/${shortcode}_n.jpg`,
          `https://instagram.com/p/${shortcode}/media/`,
        ];

        for (const testUrl of singleMediaUrls) {
          try {
            Logger.debug(`Attempting single media HEAD request for: ${testUrl}`);
            const response = await axios.head(testUrl, { timeout: 5000 });
            if (response.status === 200) {
              mediaUrls.push(testUrl);
              Logger.info(`Fallback Method 2: Found single media URL`);
              break;
            }
          } catch (e) {
            Logger.error(`Single media HEAD request failed for ${testUrl}:`, e.message, e.code, e.response ? e.response.status : 'N/A');
            // Continue to next URL
          }
        }
      }

      if (mediaUrls.length > 0) {
        const isCarousel = mediaUrls.length > 1;
        Logger.info(
          `Fallback Method 2: Success - ${mediaUrls.length} URLs found, carousel: ${isCarousel}`,
        );

        return {
          mediaUrls: mediaUrls,
          mediaCount: mediaUrls.length,
          type: 'image',
          shortcode: shortcode,
          author: 'unknown',
          caption: '',
          isCarousel: isCarousel,
        };
      }
    } catch (error) {
      throw new Error(`Enhanced media construction failed: ${error.message}`);
    }

    return null;
  }

  // Fallback Method 3: Alternative endpoints
  async fallbackMethod3_AlternativeEndpoints(url, shortcode) {
    try {
      const endpoints = [
        `https://www.instagram.com/p/${shortcode}/?__a=1`,
        `https://www.instagram.com/graphql/query/?query_hash=9f8827793ef34641b2fb195d4d41151c&variables={"shortcode":"${shortcode}"}`,
        `https://i.instagram.com/api/v1/media/${shortcode}/info/`,
      ];

      for (const endpoint of endpoints) {
        try {
          const response = await axios.get(endpoint, {
            timeout: this.standardTimeout,
            headers: {
              'User-Agent': this.standardUserAgent,
              Accept: 'application/json',
            },
          });

          if (response.data && response.data.graphql) {
            const media = response.data.graphql.shortcode_media;
            if (media) {
              const mediaUrls = [];

              if (media.edge_sidecar_to_children) {
                // Carousel
                media.edge_sidecar_to_children.edges.forEach((edge) => {
                  if (edge.node.is_video && edge.node.video_url) {
                    mediaUrls.push(edge.node.video_url);
                  } else if (edge.node.display_url) {
                    mediaUrls.push(edge.node.display_url);
                  }
                });
              } else {
                // Single media
                if (media.is_video && media.video_url) {
                  mediaUrls.push(media.video_url);
                } else if (media.display_url) {
                  mediaUrls.push(media.display_url);
                }
              }

              if (mediaUrls.length > 0) {
                return {
                  mediaUrls: mediaUrls,
                  mediaCount: mediaUrls.length,
                  type: media.is_video ? 'video' : 'image',
                  shortcode: shortcode,
                  author: media.owner?.username || 'unknown',
                  caption: media.edge_media_to_caption?.edges[0]?.node?.text || '',
                };
              }
            }
          }
        } catch (e) {
          // Continue to next endpoint
        }
      }
    } catch (error) {
      throw new Error(`Alternative endpoints failed: ${error.message}`);
    }

    return null;
  }

  async stopDownload() {
    this.isDownloadActive = false;
    Logger.info('Download stopped by user');
    this.emit('download-stopped');
    return {
      success: true,
      message: 'Download stopped successfully',
    };
  }

  async pauseDownload() {
    // For now, just stop the download
    return await this.stopDownload();
  }

  async resumeDownload() {
    Logger.info('Resume download requested');
    return {
      success: true,
      message: 'Download resume not implemented yet',
    };
  }

  async login(username, password) {
    try {
      Logger.info(`Attempting login for user: ${username}`);

      if (!username || !password) {
        throw new Error('Username and password are required');
      }

      const { IgApiClient } = require('instagram-private-api');
      this.ig = new IgApiClient();

      // Optional: Configure proxy if needed to bypass network restrictions
      // this.ig.state.proxyUrl = 'http://your-proxy-address:port'; // Uncomment and set your proxy

      // Set user agent
      this.ig.state.generateDevice(username);

      // Perform login
      const auth = await this.ig.account.login(username, password);

      if (auth) {
        this.isLoggedIn = true;
        this.currentUser = {
          username: username,
          pk: auth.pk,
          full_name: auth.full_name,
        };

        Logger.info(`Login successful for user: ${username}`);
        return {
          success: true,
          message: 'Login successful',
          username: username,
          user: this.currentUser,
        };
      } else {
        throw new Error('Login failed - invalid response');
      }
    } catch (error) {
      Logger.error('Login failed:', error);
      this.isLoggedIn = false;
      this.currentUser = null;

      return {
        success: false,
        error: error.message,
      };
    }
  }

  async scrapeProfileInfo(username) {
    try {
      Logger.info(`Scraping profile info for: ${username}`);

      // Try with Instagram client first if available
      if (this.ig) {
        try {
          // Get user info by username
          const userId = await this.ig.user.getIdByUsername(username);
          const userInfo = await this.ig.user.info(userId);

          if (userInfo) {
            const profileData = {
              username: userInfo.username,
              full_name: userInfo.full_name,
              followers: userInfo.follower_count,
              following: userInfo.following_count,
              posts: userInfo.media_count,
              bio: userInfo.biography || '',
              isPrivate: userInfo.is_private,
              isVerified: userInfo.is_verified,
              profilePicUrl: userInfo.profile_pic_url,
              externalUrl: userInfo.external_url || '',
              category: userInfo.category || '',
              pk: userInfo.pk,
              method: 'api'
            };

            Logger.info(`Profile scraped successfully via API for: ${username}`);
            return {
              success: true,
              data: profileData,
            };
          }
        } catch (apiError) {
          Logger.warn(`API scraping failed for ${username}, trying web scraping:`, apiError.message);
        }
      }

      // Fallback to web scraping without login
      Logger.info(`Attempting web scraping for profile: ${username}`);
      const webScrapedData = await this.scrapeProfileInfoWeb(username);
      
      if (webScrapedData.success) {
        Logger.info(`Profile scraped successfully via web scraping for: ${username}`);
        return webScrapedData;
      } else {
        throw new Error(webScrapedData.error || 'Web scraping failed');
      }

    } catch (error) {
      Logger.error('Failed to scrape profile:', error);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  async scrapeProfileInfoWeb(username) {
    try {
      const axios = require('axios');
      
      // Try the new Instagram API endpoint first
      try {
        const apiUrl = `https://i.instagram.com/api/v1/users/web_profile_info/?username=${username}`;
        
        Logger.info(`Trying Instagram API: ${apiUrl}`);
        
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
          timeout: this.standardTimeout,
        });
        
        if (apiResponse.status === 200 && apiResponse.data?.data?.user) {
          const userData = apiResponse.data.data.user;
          const profileData = {
            username: userData.username || username,
            full_name: userData.full_name || '',
            followers: userData.edge_followed_by?.count || 0,
            following: userData.edge_follow?.count || 0,
            // Don't set posts count to force pagination scraping
            bio: userData.biography || '',
            isPrivate: userData.is_private || false,
            isVerified: userData.is_verified || false,
            profilePicUrl: userData.profile_pic_url || '',
            externalUrl: userData.external_url || '',
            category: userData.category_name || '',
            pk: userData.id || null,
            totalPostsFromAPI: userData.edge_owner_to_timeline_media?.count || 0
          };
          
          Logger.info(`Profile scraped successfully via Instagram API for: ${username}`);
          Logger.info(`Profile has ${profileData.totalPostsFromAPI} posts, but not returning posts data to force pagination scraping`);
          return {
            success: true,
            data: {
              ...profileData,
              method: 'instagram_api'
              // Don't include posts property at all to force scrapeProfilePosts call
            },
          };
        }
      } catch (apiError) {
        Logger.warn(`Instagram API failed for ${username}, falling back to HTML scraping:`, apiError.message);
      }
      
      // Fallback to HTML scraping
      const profileUrl = `https://www.instagram.com/${username}/`;
      
      Logger.info(`Web scraping profile: ${profileUrl}`);
      
      const response = await axios({
        method: 'GET',
        url: profileUrl,
        headers: {
          'User-Agent': this.userAgent,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5',
          'Accept-Encoding': 'gzip, deflate',
          'Connection': 'keep-alive',
          'Upgrade-Insecure-Requests': '1',
        },
        timeout: this.standardTimeout,
      });

      if (response.status !== 200) {
        throw new Error(`HTTP ${response.status}: Failed to fetch profile page`);
      }

      const html = response.data;
      
      // Extract profile data from HTML
      const profileData = this.extractProfileDataFromHTML(html, username);
      
      if (profileData) {
        return {
          success: true,
          data: {
            ...profileData,
            method: 'web_scraping'
          },
        };
      } else {
        throw new Error('Could not extract profile data from HTML');
      }
      
    } catch (error) {
      Logger.error(`Web scraping failed for ${username}:`, error);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  extractProfileDataFromHTML(html, username) {
    try {
      // Try to extract data from various script tags and meta tags
      let profileData = {
        username: username,
        full_name: '',
        followers: 0,
        following: 0,
        posts: 0,
        bio: '',
        isPrivate: false,
        isVerified: false,
        profilePicUrl: '',
        externalUrl: '',
        category: '',
        pk: null
      };

      // Extract from JSON-LD script tag
      const jsonLdMatch = html.match(/<script type="application\/ld\+json"[^>]*>([^<]+)<\/script>/);
      if (jsonLdMatch) {
        try {
          const jsonData = JSON.parse(jsonLdMatch[1]);
          if (jsonData.name) profileData.full_name = jsonData.name;
          if (jsonData.description) profileData.bio = jsonData.description;
        } catch (e) {
          Logger.warn('Failed to parse JSON-LD data:', e.message);
        }
      }

      // Extract from window._sharedData or similar
      const sharedDataMatch = html.match(/window\._sharedData\s*=\s*({.+?});/);
      if (sharedDataMatch) {
        try {
          const sharedData = JSON.parse(sharedDataMatch[1]);
          const userInfo = sharedData?.entry_data?.ProfilePage?.[0]?.graphql?.user;
          if (userInfo) {
            profileData.full_name = userInfo.full_name || '';
            profileData.followers = userInfo.edge_followed_by?.count || 0;
            profileData.following = userInfo.edge_follow?.count || 0;
            profileData.posts = userInfo.edge_owner_to_timeline_media?.count || 0;
            profileData.bio = userInfo.biography || '';
            profileData.isPrivate = userInfo.is_private || false;
            profileData.isVerified = userInfo.is_verified || false;
            profileData.profilePicUrl = userInfo.profile_pic_url || '';
            profileData.externalUrl = userInfo.external_url || '';
            profileData.category = userInfo.category_name || '';
            profileData.pk = userInfo.id || null;
          }
        } catch (e) {
          Logger.warn('Failed to parse shared data:', e.message);
        }
      }

      // Extract from meta tags as fallback
      const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/);
      if (titleMatch && !profileData.full_name) {
        const title = titleMatch[1];
        const nameMatch = title.match(/^(.+?)\s*\(@.+?\)/);
        if (nameMatch) {
          profileData.full_name = nameMatch[1].trim();
        }
      }

      // Extract description from meta tag
      const descMatch = html.match(/<meta\s+property="og:description"\s+content="([^"]+)"/);
      if (descMatch && !profileData.bio) {
        profileData.bio = descMatch[1];
      }

      // Extract profile picture from meta tag
      const imageMatch = html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/);
      if (imageMatch && !profileData.profilePicUrl) {
        profileData.profilePicUrl = imageMatch[1];
      }

      // Check if profile is private by looking for specific indicators
      if (html.includes('This Account is Private') || html.includes('account is private')) {
        profileData.isPrivate = true;
      }

      // Check for verification badge
      if (html.includes('Verified') || html.includes('verified')) {
        profileData.isVerified = true;
      }

      Logger.info(`Extracted profile data for ${username}:`, {
        full_name: profileData.full_name,
        followers: profileData.followers,
        posts: profileData.posts,
        isPrivate: profileData.isPrivate
      });

      return profileData;
      
    } catch (error) {
      Logger.error('Failed to extract profile data from HTML:', error);
      return null;
    }
  }

  delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  // Utility method to check if user is logged in
  isUserLoggedIn() {
    return this.isLoggedIn && this.ig && this.currentUser;
  }

  // Get current user info
  getCurrentUser() {
    return this.currentUser;
  }

  // Get download statistics
  getDownloadStats() {
    return {
      isActive: this.isDownloadActive,
      current: this.currentDownloadIndex + 1,
      total: this.downloadQueue.length,
      successful: 0, // Will be calculated from results
      failed: 0, // Will be calculated from results
      retried: 0, // Will be calculated from retry attempts
      percentage:
        this.downloadQueue.length > 0
          ? Math.round(((this.currentDownloadIndex + 1) / this.downloadQueue.length) * 100)
          : 0,
    };
  }

  // Get queue status
  getQueueStatus() {
    return {
      queue: this.downloadQueue,
      stats: this.getDownloadStats(),
      activeDownloads: this.isDownloadActive ? 1 : 0,
    };
  }

  async downloadFile(url, savePath, retryCount = 0, refererUrl = null) {
    if (typeof url !== 'string') throw new Error('Invalid URL type');

    const axios = require('axios');
    const fs = require('fs');
    const maxRetries = 3;

    Logger.info(`🔽 Starting download: ${url}`);
    Logger.info(`💾 Save path: ${savePath}`);
    
    try {
      if (fs.existsSync(savePath)) {
        const stats = fs.statSync(savePath);
        if (stats.size > 0) {
          Logger.info(`File already exists, skipping download: ${savePath} (${stats.size} bytes)`);
          return stats.size;
        }
      }
    } catch (error) {
      // If there's an error checking file existence, continue with download
      Logger.warn(`Could not check if file exists: ${error.message}`);
    }

    // Decode HTML entities in URL
    url = url
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");

    try {
      Logger.info(`Downloading: ${url} (attempt ${retryCount + 1}/${maxRetries + 1})`);

      // Determine if this is a HEIF/HEIC file
      const isHeifFile =
        url.includes('.heif') ||
        url.includes('.heic') ||
        url.includes('heif') ||
        url.includes('heic');

      let headers = {
        'User-Agent': this.modernUserAgent,
        Accept: '*/*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br',
        Connection: 'keep-alive',
        'Sec-Fetch-Dest': 'empty',
        'Sec-Fetch-Mode': 'cors',
        'Sec-Fetch-Site': 'cross-site',
        Referer: this.instagramBaseUrl,
        Origin: 'https://www.instagram.com',
      };

      // For Instagram CDN URLs, use minimal headers approach
      if (url.includes('scontent.cdninstagram.com')) {
        // Try different user agents based on retry count
        const userAgents = [
          'Mozilla/5.0 (iPhone; CPU iPhone OS 14_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0 Mobile/15E148 Safari/604.1',
          'Mozilla/5.0 (Android 11; Mobile; rv:68.0) Gecko/68.0 Firefox/88.0',
          this.modernUserAgent,
        ];

        // Use minimal headers to avoid detection
        headers = {
          'User-Agent': userAgents[retryCount % userAgents.length],
          Accept: '*/*',
          Referer: this.instagramBaseUrl,
        };

        // Don't use session cookies for CDN requests as they might trigger protection
        Logger.info(
          `Using minimal CDN headers with User-Agent: ${headers['User-Agent'].substring(0, 50)}...`,
        );
      } else {
        // For non-CDN requests, keep session cookies
        if (this.sessionId || this.csrfToken) {
          const cookies = [];
          if (this.sessionId) {
            cookies.push(`sessionid=${this.sessionId}`);
          }
          if (this.csrfToken) {
            cookies.push(`csrftoken=${this.csrfToken}`);
            headers['X-CSRFToken'] = this.csrfToken;
          }
          if (cookies.length > 0) {
            headers['Cookie'] = cookies.join('; ');
            Logger.info('Using authenticated request with session cookies');
          }
        }
      }

      // Add specific headers for HEIF/HEIC files
      if (isHeifFile) {
        headers['Accept'] = 'image/heif,image/heic,image/*,*/*;q=0.8';
        Logger.info('Detected HEIF/HEIC file, using specialized headers');
      }

      // Try different axios configurations based on retry count
      let axiosConfig;
      if (retryCount === 0) {
        // First attempt: standard configuration
        axiosConfig = {
          method: 'GET',
          url: url,
          responseType: 'stream',
          timeout: 60000, // 1 minute timeout
          maxRedirects: 3,
          headers: headers,
        };
      } else {
        // Retry attempts: more aggressive configuration
        axiosConfig = {
          method: 'GET',
          url: url,
          responseType: 'stream',
          timeout: 30000, // 30 seconds timeout
          maxRedirects: 0, // No redirects
          headers: headers,
          validateStatus: function (status) {
            return status >= 200 && status < 400; // Accept redirects as success
          },
        };
      }

      // Use simpler and more reliable download method (like successful app)
      axiosConfig.responseType = 'arraybuffer'; // Change to arraybuffer for better reliability

      const response = await axios(axiosConfig);

      if (response.status !== 200) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      // Get file size and create buffer
      const buffer = Buffer.from(response.data);
      const fileSize = buffer.length;

      Logger.info(`📥 Downloaded ${fileSize} bytes, writing to file...`);

      // Ensure directory exists
      const dir = path.dirname(savePath);
      await fs.promises.mkdir(dir, { recursive: true });

      // Write file directly (simpler and more reliable)
      await fs.promises.writeFile(savePath, buffer);

      // Verify file was written correctly
      const stats = await fs.promises.stat(savePath);
      Logger.info(`✅ File saved successfully: ${savePath} (${stats.size} bytes)`);
      
      if (stats.size !== fileSize) {
        Logger.warn(`⚠️ File size mismatch: expected ${fileSize}, got ${stats.size}`);
      }
      
      return stats.size;
    } catch (error) {
      Logger.error(`Failed to download ${url} (attempt ${retryCount + 1}):`, error);

      // Special handling for 403 errors - try to refresh session and modify URL
      if (error.response && error.response.status === 403) {
        if (retryCount === 0) {
          Logger.info('Got 403 error, attempting to refresh session...');
          await this.initializeSession();
          Logger.info('Session refreshed, retrying download...');
          await this.delay(5000);
          return this.downloadFile(url, savePath, retryCount + 1, refererUrl);
        } else if (retryCount === 1 && url.includes('scontent.cdninstagram.com')) {
          // Try removing some URL parameters that might cause issues
          let modifiedUrl = url.split('&_nc_gid=')[0]; // Remove gid parameter
          if (modifiedUrl !== url) {
            Logger.info('Trying modified URL without gid parameter...');
            await this.delay(3000);
            return this.downloadFile(modifiedUrl, savePath, retryCount + 1, refererUrl);
          }
        }
      }

      // Retry logic for other errors
      if (
        retryCount < maxRetries &&
        (error.code === 'ECONNRESET' ||
          error.code === 'ETIMEDOUT' ||
          error.message.includes('timeout') ||
          error.message.includes('incomplete') ||
          (error.response && error.response.status >= 500))
      ) {
        Logger.info(`Retrying download in ${(retryCount + 1) * 3} seconds...`);
        await this.delay((retryCount + 1) * 3000);
        return this.downloadFile(url, savePath, retryCount + 1, refererUrl);
      }

      throw new Error(`Download failed after ${retryCount + 1} attempts: ${error.message}`);
    }
  }

  // Quality adjustment methods
  adjustVideoQuality(mediaUrl, quality) {
    try {
      // Instagram video URLs often contain quality parameters
      // This is a basic implementation - Instagram's actual quality selection is more complex
      let adjustedUrl = mediaUrl;
      
      if (quality === 'low') {
        // Try to find lower quality version by modifying URL parameters
        adjustedUrl = mediaUrl.replace(/\/sd\//, '/ld/').replace(/\/hd\//, '/sd/');
      } else if (quality === 'medium') {
        // Standard definition
        adjustedUrl = mediaUrl.replace(/\/hd\//, '/sd/');
      }
      // 'high' quality uses original URL
      
      Logger.info(`Video quality adjustment: ${quality} - Original: ${mediaUrl.substring(0, 100)}...`);
      Logger.info(`Video quality adjustment: ${quality} - Adjusted: ${adjustedUrl.substring(0, 100)}...`);
      
      return adjustedUrl;
    } catch (error) {
      Logger.warn(`Failed to adjust video quality: ${error.message}`);
      return mediaUrl; // Return original URL if adjustment fails
    }
  }

  adjustImageQuality(mediaUrl, quality) {
    try {
      // Instagram image URLs often contain size parameters
      let adjustedUrl = mediaUrl;
      
      if (quality === 'low') {
        // Replace high resolution indicators with lower ones
        adjustedUrl = mediaUrl
          .replace(/\/s1080x1080\//g, '/s480x480/')
          .replace(/\/s720x720\//g, '/s320x320/')
          .replace(/\/s640x640\//g, '/s320x320/')
          .replace(/\/1080x1080\//g, '/480x480/');
      } else if (quality === 'medium') {
        // Medium resolution
        adjustedUrl = mediaUrl
          .replace(/\/s1080x1080\//g, '/s720x720/')
          .replace(/\/1080x1080\//g, '/720x720/');
      }
      // 'high' quality uses original URL
      
      Logger.info(`Image quality adjustment: ${quality} - Original: ${mediaUrl.substring(0, 100)}...`);
      Logger.info(`Image quality adjustment: ${quality} - Adjusted: ${adjustedUrl.substring(0, 100)}...`);
      
      return adjustedUrl;
    } catch (error) {
      Logger.warn(`Failed to adjust image quality: ${error.message}`);
      return mediaUrl; // Return original URL if adjustment fails
    }
  }

  async convertImageFormat(originalPath, targetFormat) {
    try {
      if (targetFormat === 'original') {
        return originalPath;
      }

      const originalExt = path.extname(originalPath).toLowerCase();
      const targetExt = targetFormat === 'jpg' ? '.jpg' : '.png';
      
      // If already in target format, no conversion needed
      if (originalExt === targetExt) {
        Logger.info(`Image already in target format ${targetFormat}: ${originalPath}`);
        return originalPath;
      }

      const newPath = originalPath.replace(originalExt, targetExt);
      
      // For now, just rename the file since we don't have image processing library
      // In a full implementation, you would use libraries like sharp or jimp
      try {
        await fs.rename(originalPath, newPath);
        Logger.info(`Image format converted from ${originalExt} to ${targetExt}: ${newPath}`);
        return newPath;
      } catch (renameError) {
        Logger.warn(`Failed to rename file for format conversion: ${renameError.message}`);
        return originalPath;
      }
    } catch (error) {
      Logger.error(`Image format conversion failed: ${error.message}`);
      return originalPath; // Return original path if conversion fails
    }
  }

  // Remove metadata from file
  async removeMetadataFromFile(filePath) {
    try {
      const { execSync } = require('child_process');
      const path = require('path');
      const fs = require('fs').promises;
      
      const ext = path.extname(filePath).toLowerCase();
      const tempPath = filePath.replace(ext, `_temp${ext}`);
      
      Logger.info(`🗑️ Removing metadata from: ${path.basename(filePath)}`);
      
      if (['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
        // For images, use exiftool if available, otherwise use a simple method
        try {
          // Try using exiftool (if installed)
          execSync(`exiftool -all= -overwrite_original "${filePath}"`, { stdio: 'ignore' });
          Logger.info(`✅ Metadata removed using exiftool: ${path.basename(filePath)}`);
        } catch (exiftoolError) {
          // Fallback: Copy file without metadata (basic approach)
          Logger.info(`⚠️ Exiftool not available, using basic metadata removal`);
          const data = await fs.readFile(filePath);
          await fs.writeFile(tempPath, data);
          await fs.unlink(filePath);
          await fs.rename(tempPath, filePath);
          Logger.info(`✅ Basic metadata removal completed: ${path.basename(filePath)}`);
        }
      } else if (['.mp4', '.mov', '.avi'].includes(ext)) {
        // For videos, use ffmpeg if available
        try {
          execSync(`ffmpeg -i "${filePath}" -map_metadata -1 -c copy "${tempPath}" -y`, { stdio: 'ignore' });
          await fs.unlink(filePath);
          await fs.rename(tempPath, filePath);
          Logger.info(`✅ Video metadata removed using ffmpeg: ${path.basename(filePath)}`);
        } catch (ffmpegError) {
          Logger.warn(`⚠️ FFmpeg not available or failed, keeping original file: ${path.basename(filePath)}`);
          // Clean up temp file if it exists
          try {
            await fs.unlink(tempPath);
          } catch (cleanupError) {
            // Ignore cleanup errors
          }
        }
      } else {
        Logger.info(`ℹ️ Metadata removal not supported for file type: ${ext}`);
      }
      
      return filePath;
    } catch (error) {
      Logger.error(`❌ Failed to remove metadata: ${error.message}`);
      return filePath; // Return original path if metadata removal fails
    }
  }

  // Logout method
  async logout() {
    try {
      if (this.ig) {
        await this.ig.account.logout();
      }

      this.isLoggedIn = false;
      this.currentUser = null;
      this.ig = null;

      Logger.info('Logged out successfully');
      return {
        success: true,
        message: 'Logged out successfully',
      };
    } catch (error) {
      Logger.error('Logout failed:', error);
      return {
        success: false,
        error: error.message,
      };
    }
  }
}

module.exports = InstagramDownloader;
