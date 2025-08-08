const axios = require('axios');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');

// Try to import optional scrapers
let bochilScraper = null;
try {
    const { facebookdl } = require('@bochilteam/scraper-facebook');
    bochilScraper = facebookdl;
} catch (error) {
    console.log('Bochil scraper not available:', error.message);
}

class FacebookDownloaderEnhanced extends EventEmitter {
    constructor() {
        super();
        this.userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36';
    }

    // Enhanced URL validation
    isValidFacebookUrl(url) {
        const facebookPatterns = [
            /^https?:\/\/(www\.|m\.|mobile\.)?facebook\.com\/.+/,
            /^https?:\/\/fb\.watch\/.+/,
            /^https?:\/\/facebook\.com\/.+/
        ];
        return facebookPatterns.some(pattern => pattern.test(url));
    }

    // Enhanced photo URL detection
    isPhotoUrl(url) {
        const photoPatterns = [
            /\/photo\//,
            /\/photo\.php/,
            /\/photos\//,
            /fbid=/,
            /\/picture\//,
            /\/images\//
        ];
        return photoPatterns.some(pattern => pattern.test(url));
    }

    // Enhanced video URL detection
    isVideoUrl(url) {
        const videoPatterns = [
            /\/watch\//,
            /\/video\//,
            /\/videos\//,
            /fb\.watch/,
            /\/reel\//,
            /\/reels\//
        ];
        return videoPatterns.some(pattern => pattern.test(url));
    }

    // Method 1: Try Bochil Scraper (works better for videos)
    async tryBochilScraper(url) {
        if (!bochilScraper) {
            throw new Error('Bochil scraper not available');
        }

        try {
            console.log('Trying Bochil scraper...');
            const result = await bochilScraper(url);
            
            if (result && result.thumbnail) {
                return {
                    success: true,
                    type: 'photo',
                    url: result.thumbnail,
                    title: 'Facebook Photo',
                    method: 'bochil-thumbnail'
                };
            }

            if (result && result.video && result.video.length > 0) {
                return {
                    success: true,
                    type: 'video',
                    videos: result.video,
                    audio: result.audio || [],
                    thumbnail: result.thumbnail,
                    duration: result.duration,
                    method: 'bochil-video'
                };
            }

            throw new Error('No content found in Bochil result');
        } catch (error) {
            console.log('Bochil scraper failed:', error.message);
            throw error;
        }
    }

    // Method 2: Enhanced HTML scraping with multiple patterns
    async tryEnhancedHtmlScraping(url) {
        try {
            console.log('Trying enhanced HTML scraping...');
            
            const response = await axios.get(url, {
                headers: {
                    'User-Agent': this.userAgent,
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
                    'Accept-Language': 'en-US,en;q=0.5',
                    'Accept-Encoding': 'gzip, deflate',
                    'Connection': 'keep-alive',
                    'Upgrade-Insecure-Requests': '1'
                },
                timeout: 15000
            });

            const html = response.data;
            const photoUrls = this.extractPhotoUrlsFromHtml(html);
            
            if (photoUrls.length > 0) {
                return {
                    success: true,
                    type: 'photo',
                    url: photoUrls[0], // Use the first (usually highest quality)
                    title: this.extractTitleFromHtml(html) || 'Facebook Photo',
                    method: 'html-scraping'
                };
            }

            throw new Error('No photo URLs found in HTML');
        } catch (error) {
            console.log('Enhanced HTML scraping failed:', error.message);
            throw error;
        }
    }

    // Method 3: Facebook Graph API approach (requires access token)
    async tryGraphApi(url, accessToken) {
        if (!accessToken) {
            throw new Error('Access token required for Graph API');
        }

        try {
            console.log('Trying Facebook Graph API...');
            
            // Extract photo ID from URL
            const photoId = this.extractPhotoId(url);
            if (!photoId) {
                throw new Error('Could not extract photo ID from URL');
            }

            const apiUrl = `https://graph.facebook.com/v18.0/${photoId}?fields=images,name,created_time&access_token=${accessToken}`;
            const response = await axios.get(apiUrl);
            
            if (response.data && response.data.images && response.data.images.length > 0) {
                // Get the highest resolution image
                const highestRes = response.data.images.reduce((prev, current) => 
                    (prev.width * prev.height) > (current.width * current.height) ? prev : current
                );

                return {
                    success: true,
                    type: 'photo',
                    url: highestRes.source,
                    title: response.data.name || 'Facebook Photo',
                    width: highestRes.width,
                    height: highestRes.height,
                    created_time: response.data.created_time,
                    method: 'graph-api'
                };
            }

            throw new Error('No images found in Graph API response');
        } catch (error) {
            console.log('Graph API failed:', error.message);
            throw error;
        }
    }

    // Enhanced photo URL extraction with more patterns
    extractPhotoUrlsFromHtml(html) {
        const photoUrls = [];
        const foundUrls = new Set(); // Prevent duplicates
        
        // Pattern 1: High-resolution images with various quality indicators
        const highResPatterns = [
            /"(https:\/\/[^"]*\.(?:jpg|jpeg|png|webp)[^"]*_o\.[^"]*)"/g,
            /"(https:\/\/[^"]*\.(?:jpg|jpeg|png|webp)[^"]*_s2048x2048[^"]*)"/g,
            /"(https:\/\/[^"]*\.(?:jpg|jpeg|png|webp)[^"]*_b\.[^"]*)"/g,
            /"(https:\/\/[^"]*\.(?:jpg|jpeg|png|webp)[^"]*_n\.[^"]*)"/g,
            /"(https:\/\/[^"]*\.(?:jpg|jpeg|png|webp)[^"]*_s\.[^"]*)"/g
        ];

        // Pattern 2: Facebook CDN images (scontent and fbcdn)
        const fbCdnPatterns = [
            /"(https:\/\/scontent[^"]*\.(?:jpg|jpeg|png|webp)[^"]*)"/g,
            /"(https:\/\/[^"]*\.fbcdn\.net[^"]*\.(?:jpg|jpeg|png|webp)[^"]*)"/g,
            /"(https:\/\/[^"]*\.xx\.fbcdn\.net[^"]*\.(?:jpg|jpeg|png|webp)[^"]*)"/g,
            /"(https:\/\/[^"]*\.fna\.fbcdn\.net[^"]*\.(?:jpg|jpeg|png|webp)[^"]*)"/g
        ];

        // Pattern 3: Meta property images
        const metaPatterns = [
            /<meta[^>]*property=["']og:image["'][^>]*content=["']([^"']*)['"]/g,
            /<meta[^>]*property=["']twitter:image["'][^>]*content=["']([^"']*)['"]/g,
            /<meta[^>]*name=["']twitter:image["'][^>]*content=["']([^"']*)['"]/g
        ];

        // Pattern 4: JSON-LD structured data
        const jsonLdPattern = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([^<]*)<\/script>/g;
        
        // Pattern 5: Direct image URLs in various contexts
        const directImagePatterns = [
            /src=["'](https:\/\/[^"']*\.(?:jpg|jpeg|png|webp)[^"']*)["']/g,
            /data-src=["'](https:\/\/[^"']*\.(?:jpg|jpeg|png|webp)[^"']*)["']/g,
            /background-image:\s*url\(["']?(https:\/\/[^"')]*\.(?:jpg|jpeg|png|webp)[^"')]*)["']?\)/g
        ];

        // Apply all patterns
        const allPatterns = [...highResPatterns, ...fbCdnPatterns, ...metaPatterns, ...directImagePatterns];
        
        for (const pattern of allPatterns) {
            let match;
            while ((match = pattern.exec(html)) !== null) {
                const url = match[1];
                if (url && !foundUrls.has(url)) {
                    foundUrls.add(url);
                    photoUrls.push(url);
                }
            }
        }

        // Check JSON-LD data
        let jsonMatch;
        while ((jsonMatch = jsonLdPattern.exec(html)) !== null) {
            try {
                const jsonData = JSON.parse(jsonMatch[1]);
                if (jsonData.image) {
                    const imageUrl = Array.isArray(jsonData.image) ? jsonData.image[0] : jsonData.image;
                    if (typeof imageUrl === 'string' && !foundUrls.has(imageUrl)) {
                        foundUrls.add(imageUrl);
                        photoUrls.push(imageUrl);
                    }
                }
            } catch (e) {
                // Ignore JSON parsing errors
            }
        }

        // Sort by quality (prefer _o, _s2048x2048, _b)
        return photoUrls.sort((a, b) => {
            const qualityOrder = ['_o.', '_s2048x2048', '_b.', 'scontent'];
            const aQuality = qualityOrder.findIndex(q => a.includes(q));
            const bQuality = qualityOrder.findIndex(q => b.includes(q));
            return (aQuality === -1 ? 999 : aQuality) - (bQuality === -1 ? 999 : bQuality);
        });
    }

    // Extract title from HTML
    extractTitleFromHtml(html) {
        const titlePatterns = [
            /<title>([^<]*)<\/title>/i,
            /<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']*)["']/i,
            /<meta[^>]*name=["']title["'][^>]*content=["']([^"']*)["']/i
        ];

        for (const pattern of titlePatterns) {
            const match = html.match(pattern);
            if (match && match[1]) {
                return match[1].trim();
            }
        }

        return null;
    }

    // Extract photo ID from URL
    extractPhotoId(url) {
        const patterns = [
            /fbid=([0-9]+)/,
            /\/photo\/([0-9]+)/,
            /\/photos\/[^/]*\/([0-9]+)/,
            /\/picture\/([0-9]+)/
        ];

        for (const pattern of patterns) {
            const match = url.match(pattern);
            if (match && match[1]) {
                return match[1];
            }
        }

        return null;
    }

    // Main download method with multiple fallbacks
    async downloadContent(url, outputPath = './downloads', options = {}) {
        if (!this.isValidFacebookUrl(url)) {
            throw new Error('Invalid Facebook URL');
        }

        const { accessToken, preferredMethod = 'auto' } = options;
        const errors = [];
        let result = null;

        // Determine content type
        const isPhoto = this.isPhotoUrl(url);
        const isVideo = this.isVideoUrl(url);

        console.log(`Detected content type: ${isPhoto ? 'photo' : isVideo ? 'video' : 'unknown'}`);

        // Try different methods based on content type and preferences
        const methods = [];
        
        if (preferredMethod === 'auto' || preferredMethod === 'bochil') {
            methods.push(() => this.tryBochilScraper(url));
        }
        
        if (preferredMethod === 'auto' || preferredMethod === 'html') {
            methods.push(() => this.tryEnhancedHtmlScraping(url));
        }
        
        if ((preferredMethod === 'auto' || preferredMethod === 'graph') && accessToken) {
            methods.push(() => this.tryGraphApi(url, accessToken));
        }

        // Try each method until one succeeds
        for (const method of methods) {
            try {
                result = await method();
                if (result && result.success) {
                    console.log(`✅ Success with method: ${result.method}`);
                    break;
                }
            } catch (error) {
                errors.push(error.message);
                console.log(`❌ Method failed: ${error.message}`);
            }
        }

        if (!result || !result.success) {
            throw new Error(`All extraction methods failed. Errors: ${errors.join('; ')}`);
        }

        // Download the content
        if (result.type === 'photo') {
            return await this.downloadPhoto(result, outputPath);
        } else if (result.type === 'video') {
            return await this.downloadVideo(result, outputPath);
        }

        throw new Error('Unknown content type');
    }

    // Download photo
    async downloadPhoto(photoInfo, outputPath) {
        const filename = this.generateFilename(photoInfo, true);
        const filePath = path.join(outputPath, filename);

        // Ensure output directory exists
        if (!fs.existsSync(outputPath)) {
            fs.mkdirSync(outputPath, { recursive: true });
        }

        console.log(`Downloading photo: ${filename}`);
        this.emit('start', { type: 'photo', filename, url: photoInfo.url });

        try {
            const response = await axios({
                method: 'GET',
                url: photoInfo.url,
                responseType: 'stream',
                headers: {
                    'User-Agent': this.userAgent
                }
            });

            const writer = fs.createWriteStream(filePath);
            response.data.pipe(writer);

            return new Promise((resolve, reject) => {
                writer.on('finish', () => {
                    console.log(`✅ Photo downloaded: ${filePath}`);
                    this.emit('complete', { type: 'photo', filePath, photoInfo });
                    resolve({ filePath, photoInfo });
                });
                writer.on('error', reject);
            });
        } catch (error) {
            console.error(`❌ Photo download failed: ${error.message}`);
            this.emit('error', error);
            throw error;
        }
    }

    // Download video (placeholder - can be enhanced)
    async downloadVideo(videoInfo, outputPath) {
        // This would need to be implemented based on the video info structure
        throw new Error('Video download not implemented in enhanced version yet');
    }

    // Generate filename
    generateFilename(contentInfo, isPhoto = false) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const title = contentInfo.title ? contentInfo.title.replace(/[^a-zA-Z0-9]/g, '_').substring(0, 50) : 'facebook_content';
        const extension = isPhoto ? 'jpg' : 'mp4';
        return `${title}_${timestamp}.${extension}`;
    }

    // Utility methods
    getSupportedMethods() {
        const methods = ['html'];
        if (bochilScraper) methods.push('bochil');
        methods.push('graph'); // Always available if token provided
        return methods;
    }

    getContentType(url) {
        if (this.isPhotoUrl(url)) return 'photo';
        if (this.isVideoUrl(url)) return 'video';
        return 'unknown';
    }
}

module.exports = FacebookDownloaderEnhanced;