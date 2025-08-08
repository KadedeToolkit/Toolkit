const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
const fs = require('fs');
const path = require('path');
const axios = require('axios');

// Use stealth plugin to avoid detection
puppeteer.use(StealthPlugin());

class FacebookPuppeteerDownloader {
    constructor() {
        this.browser = null;
        this.page = null;
        this.isInitialized = false;
    }

    async initialize() {
        if (this.isInitialized) return;
        
        try {
            console.log('🚀 Initializing Puppeteer browser...');
            
            this.browser = await puppeteer.launch({
                headless: 'new', // Use new headless mode
                args: [
                    '--no-sandbox',
                    '--disable-setuid-sandbox',
                    '--disable-dev-shm-usage',
                    '--disable-accelerated-2d-canvas',
                    '--no-first-run',
                    '--no-zygote',
                    '--disable-gpu',
                    '--disable-web-security',
                    '--disable-features=VizDisplayCompositor',
                    '--window-size=1366,768'
                ],
                defaultViewport: { width: 1366, height: 768 }
            });
            
            this.page = await this.browser.newPage();
            
            // Set realistic user agent
            await this.page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
            
            // Set extra headers to look more like real browser
            await this.page.setExtraHTTPHeaders({
                'Accept-Language': 'en-US,en;q=0.9,id;q=0.8',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,image/apng,*/*;q=0.8',
                'Accept-Encoding': 'gzip, deflate, br',
                'Cache-Control': 'no-cache',
                'Pragma': 'no-cache',
                'Sec-Fetch-Dest': 'document',
                'Sec-Fetch-Mode': 'navigate',
                'Sec-Fetch-Site': 'none',
                'Upgrade-Insecure-Requests': '1'
            });
            
            // Block unnecessary resources to speed up
            await this.page.setRequestInterception(true);
            this.page.on('request', (req) => {
                const resourceType = req.resourceType();
                if (['stylesheet', 'font', 'other'].includes(resourceType)) {
                    req.abort();
                } else {
                    req.continue();
                }
            });
            
            this.isInitialized = true;
            console.log('✅ Puppeteer browser initialized successfully');
            
        } catch (error) {
            console.error('❌ Failed to initialize Puppeteer:', error.message);
            throw error;
        }
    }

    async downloadPhoto(url, downloadPath) {
        try {
            await this.initialize();
            
            console.log(`🔍 Navigating to photo: ${url}`);
            
            // Navigate to Facebook photo URL
            await this.page.goto(url, { 
                waitUntil: 'domcontentloaded',
                timeout: 30000 
            });
            
            // Wait for dynamic content to load
            await this.page.waitForTimeout(3000);
            
            // Try to find and click "See full size" or similar buttons
            try {
                const fullSizeSelectors = [
                    '[aria-label*="full"]',
                    '[aria-label*="size"]',
                    'a[href*="/photo/"]',
                    '[data-testid="photo-viewer-image"]'
                ];
                
                for (const selector of fullSizeSelectors) {
                    const element = await this.page.$(selector);
                    if (element) {
                        await element.click();
                        await this.page.waitForTimeout(2000);
                        break;
                    }
                }
            } catch (e) {
                console.log('No full size button found, continuing...');
            }
            
            // Extract photo data and metadata
            const photoData = await this.page.evaluate(() => {
                const selectors = [
                    'img[data-visualcompletion="media-vc-image"]',
                    'img[style*="object-fit"]',
                    'img[src*="scontent"]',
                    'img[src*="fbcdn.net"]',
                    'div[role="img"] img',
                    '[data-pagelet*="Photo"] img',
                    '.spotlight img',
                    'img[alt*="photo"]',
                    'img[data-testid*="photo"]'
                ];
                
                let bestImage = null;
                let maxSize = 0;
                let allImages = [];
                
                // Find all images and identify the largest one
                for (const selector of selectors) {
                    const images = document.querySelectorAll(selector);
                    
                    for (const img of images) {
                        if (img.src && img.src.includes('http') && !img.src.includes('data:')) {
                            const width = img.naturalWidth || img.width || 0;
                            const height = img.naturalHeight || img.height || 0;
                            const size = width * height;
                            
                            if (size > 10000) { // Minimum size filter
                                const imageData = {
                                    src: img.src,
                                    width: width,
                                    height: height,
                                    alt: img.alt || '',
                                    selector: selector,
                                    size: size
                                };
                                
                                allImages.push(imageData);
                                
                                if (size > maxSize) {
                                    maxSize = size;
                                    bestImage = imageData;
                                }
                            }
                        }
                    }
                }
                
                // Also search in page source for high-res URLs
                const pageContent = document.documentElement.innerHTML;
                const highResPatterns = [
                    // More comprehensive patterns to capture complete URLs
                    /"(https:\/\/[^"\s]*(?:scontent|fbcdn\.net|facebook)[^"\s]*\.(?:jpg|jpeg|png|webp)(?:\?[^"\s]*)?)"/g,
                    /'(https:\/\/[^'\s]*(?:scontent|fbcdn\.net|facebook)[^'\s]*\.(?:jpg|jpeg|png|webp)(?:\?[^'\s]*)?)'/g,
                    // Patterns for URLs without quotes but with clear boundaries
                    /(https:\/\/[^\s"'<>\\]*(?:scontent|fbcdn\.net)[^\s"'<>\\]*\.(?:jpg|jpeg|png|webp)(?:\?[^\s"'<>\\]*)?)/g,
                    // Pattern for escaped URLs in JSON
                    /\\"(https:\/\/[^\\"]*(?:scontent|fbcdn\.net)[^\\"]*\.(?:jpg|jpeg|png|webp)(?:\?[^\\"]*)?)\\"/g,
                    // Pattern for URLs in data attributes
                    /data-[^=]*="(https:\/\/[^"]*(?:scontent|fbcdn\.net)[^"]*\.(?:jpg|jpeg|png|webp)(?:\?[^"]*)?)"/g
                ];
                
                const sourceImages = new Set();
                const processedUrls = new Set(); // Track processed URLs to avoid duplicates
                
                for (const pattern of highResPatterns) {
                    let match;
                    while ((match = pattern.exec(pageContent)) !== null) {
                        let cleanUrl = match[1];
                        
                        // Skip if URL is too short or incomplete
                        if (!cleanUrl || cleanUrl.length < 50) {
                            console.log(`⚠️ Skipping short/incomplete URL: ${cleanUrl}`);
                            continue;
                        }
                        
                        // Clean up URL - remove escape characters, decode HTML entities, and decode URL encoding
                        cleanUrl = cleanUrl
                                          // First handle HTML entities
                                          .replace(/&amp;/g, '&')
                                          .replace(/&lt;/g, '<')
                                          .replace(/&gt;/g, '>')
                                          .replace(/&quot;/g, '"')
                                          .replace(/&#39;/g, "'")
                                          .replace(/&nbsp;/g, ' ')
                                          // Then handle Unicode escape sequences
                                          .replace(/\\u0026/g, '&')
                                          .replace(/\\u003d/g, '=')
                                          .replace(/\\u003a/g, ':')
                                          .replace(/\\u002f/g, '/')
                                          .replace(/\\u003f/g, '?')
                                          .replace(/\\u0025/g, '%')
                                          .replace(/\\u0023/g, '#')
                                          .replace(/\\u002b/g, '+')
                                          .replace(/\\u0040/g, '@')
                                          .replace(/\\u0021/g, '!')
                                          .replace(/\\u0024/g, '$')
                                          .replace(/\\u0028/g, '(')
                                          .replace(/\\u0029/g, ')')
                                          .replace(/\\u002a/g, '*')
                                          .replace(/\\u002c/g, ',')
                                          .replace(/\\u003b/g, ';')
                                          .replace(/\\u005b/g, '[')
                                          .replace(/\\u005d/g, ']')
                                          .replace(/\\u007b/g, '{')
                                          .replace(/\\u007d/g, '}')
                                          .replace(/\\u005c/g, '\\')
                                          .replace(/\\u0022/g, '"')
                                          .replace(/\\u0027/g, "'")
                                          .replace(/\\u0060/g, '`')
                                          .replace(/\\u007e/g, '~')
                                          .replace(/\\u005e/g, '^')
                                          .replace(/\\u007c/g, '|')
                                          .replace(/\\u0020/g, ' ')
                                          .replace(/\\u000a/g, '\n')
                                          .replace(/\\u000d/g, '\r')
                                          .replace(/\\u0009/g, '\t')
                                          .replace(/\\u000c/g, '\f')
                                          .replace(/\\u000b/g, '\v')
                                          .replace(/\\u0000/g, '\0')
                                          .replace(/\\u0001/g, '\x01')
                                          .replace(/\\u0002/g, '\x02')
                                          .replace(/\\u0003/g, '\x03')
                                          .replace(/\\u0004/g, '\x04')
                                          .replace(/\\u0005/g, '\x05')
                                          .replace(/\\u0006/g, '\x06')
                                          .replace(/\\u0007/g, '\x07')
                                          .replace(/\\u0008/g, '\x08')
                                          .replace(/\\u000e/g, '\x0e')
                                          .replace(/\\u000f/g, '\x0f')
                                          .replace(/\\u0010/g, '\x10')
                                          .replace(/\\u0011/g, '\x11')
                                          .replace(/\\u0012/g, '\x12')
                                          .replace(/\\u0013/g, '\x13')
                                          .replace(/\\u0014/g, '\x14')
                                          .replace(/\\u0015/g, '\x15')
                                          .replace(/\\u0016/g, '\x16')
                                          .replace(/\\u0017/g, '\x17')
                                          .replace(/\\u0018/g, '\x18')
                                          .replace(/\\u0019/g, '\x19')
                                          .replace(/\\u001a/g, '\x1a')
                                          .replace(/\\u001b/g, '\x1b')
                                          .replace(/\\u001c/g, '\x1c')
                                          .replace(/\\u001d/g, '\x1d')
                                          .replace(/\\u001e/g, '\x1e')
                                          .replace(/\\u001f/g, '\x1f');
                        
                        // Additional cleaning for URL encoding issues
                        try {
                            // Try to decode URL if it contains encoded characters
                            if (cleanUrl.includes('%')) {
                                cleanUrl = decodeURIComponent(cleanUrl);
                            }
                        } catch (decodeError) {
                            console.log(`⚠️ URL decode failed, using original: ${cleanUrl.substring(0, 80)}...`);
                        }
                        
                        // Create a normalized URL for deduplication - keep more parameters to distinguish carousel images
                        let normalizedUrl = cleanUrl;
                        try {
                            const urlObj = new URL(cleanUrl);
                            // Keep essential parameters that distinguish different images in carousel
                            const essentialParams = ['_nc_cat', '_nc_sid', '_nc_ohc', '_nc_ht', '_nc_gid', 'oh', 'oe', 'ccb', '_nc_zt'];
                            const newSearchParams = new URLSearchParams();
                            essentialParams.forEach(param => {
                                if (urlObj.searchParams.has(param)) {
                                    newSearchParams.set(param, urlObj.searchParams.get(param));
                                }
                            });
                            // Also include the full pathname to distinguish different image files
                            normalizedUrl = `${urlObj.origin}${urlObj.pathname}?${newSearchParams.toString()}`;
                        } catch (e) {
                            // If URL parsing fails, use the original cleaned URL
                            normalizedUrl = cleanUrl;
                        }
                        
                        // Skip if we've already processed this exact normalized URL
                        if (processedUrls.has(normalizedUrl)) {
                            console.log(`⚠️ Skipping duplicate URL: ${normalizedUrl.substring(0, 80)}...`);
                            continue;
                        }
                        processedUrls.add(normalizedUrl);
                        console.log(`✅ Added unique URL to processing: ${normalizedUrl.substring(0, 80)}...`);
                        
                        // Enhanced URL validation
                        // Log the cleaning process for debugging
                        if (match[1] !== cleanUrl) {
                            console.log(`🔧 URL cleaned: ${match[1].substring(0, 80)}... -> ${cleanUrl.substring(0, 80)}...`);
                        }
                        
                        // Skip Facebook resource URLs (icons, placeholders, etc.)
                        if (cleanUrl.includes('static.xx.fbcdn.net/rsrc.php') || 
                            cleanUrl.includes('/rsrc.php') ||
                            cleanUrl.includes('static.fbcdn.net/rsrc') ||
                            cleanUrl.includes('static.xx.fbcdn.net/images')) {
                            console.log(`⚠️ Skipping Facebook resource URL: ${cleanUrl.substring(0, 80)}...`);
                            continue;
                        }
                        
                        if (cleanUrl && cleanUrl.length > 50 && cleanUrl.startsWith('https://') && 
                            (cleanUrl.includes('scontent') || cleanUrl.includes('fbcdn.net') || cleanUrl.includes('facebook'))) {
                            
                            // Additional validation for complete URLs
                            let isValidUrl = true;
                            try {
                                const testUrl = new URL(cleanUrl);
                                // Check if URL has essential components
                                if (!testUrl.pathname || testUrl.pathname === '/') {
                                    isValidUrl = false;
                                    console.log(`⚠️ URL missing pathname: ${cleanUrl.substring(0, 80)}...`);
                                }
                                // For Facebook CDN URLs, ensure they have proper parameters
                                if (cleanUrl.includes('scontent') && !cleanUrl.includes('_nc_')) {
                                    console.log(`⚠️ URL may be incomplete (missing _nc_ params): ${cleanUrl.substring(0, 80)}...`);
                                }
                            } catch (urlError) {
                                isValidUrl = false;
                                console.log(`⚠️ Invalid URL format: ${cleanUrl.substring(0, 80)}...`);
                            }
                            
                            if (isValidUrl) {
                                console.log(`🔍 Found valid image URL: ${cleanUrl.substring(0, 100)}...`);
                                sourceImages.add(normalizedUrl); // Use normalized URL to prevent duplicates
                            }
                            
                            // Additional validation for image URLs
                            try {
                                const urlObj = new URL(cleanUrl);
                                const pathname = urlObj.pathname.toLowerCase();
                                
                                // Check if it's actually an image file
                                if (pathname.includes('.jpg') || pathname.includes('.jpeg') || 
                                    pathname.includes('.png') || pathname.includes('.webp')) {
                                    
                                    // Prefer high-res URLs for best image
                                    if (!bestImage || cleanUrl.includes('_o.') || cleanUrl.includes('_s2048x2048') || 
                                        cleanUrl.includes('_b.') || pathname.includes('original')) {
                                        bestImage = {
                                            src: normalizedUrl, // Use normalized URL
                                            width: 'high-res',
                                            height: 'high-res',
                                            alt: 'High resolution image from source',
                                            selector: 'source-extraction'
                                        };
                                        console.log(`✅ Selected best image URL: ${normalizedUrl.substring(0, 80)}...`);
                                    }
                                } else {
                                    console.log(`⚠️ Skipping non-image URL: ${cleanUrl.substring(0, 80)}...`);
                                }
                            } catch (urlError) {
                                console.log(`⚠️ Invalid URL format: ${cleanUrl.substring(0, 80)}...`);
                            }
                        }
                    }
                }
                
                // Add source images to allImages array with validation and deduplication
                const addedUrls = new Set(allImages.map(img => img.src)); // Track already added URLs
                
                sourceImages.forEach(src => {
                    if (!addedUrls.has(src)) {
                        try {
                            const urlObj = new URL(src);
                            const pathname = urlObj.pathname.toLowerCase();
                            
                            // Only add if it's a valid image URL
                            if (pathname.includes('.jpg') || pathname.includes('.jpeg') || 
                                pathname.includes('.png') || pathname.includes('.webp')) {
                                
                                // Check if URL seems incomplete and try to find complete version
                                let finalUrl = src;
                                if (src.includes('scontent') && src.length < 200) {
                                    const baseUrl = src.split('?')[0];
                                    const completeUrlPattern = new RegExp(baseUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\?[^"\s]*', 'g');
                                    const completeMatch = pageContent.match(completeUrlPattern);
                                    if (completeMatch && completeMatch[0] && completeMatch[0].length > src.length) {
                                        finalUrl = completeMatch[0].replace(/["']/g, '');
                                        console.log(`🔧 Found complete URL: ${finalUrl.substring(0, 100)}...`);
                                    }
                                }
                                
                                allImages.push({
                                     src: finalUrl,
                                     width: 'high-res',
                                     height: 'high-res',
                                     alt: 'High resolution image from source',
                                     selector: 'source-extraction'
                                 });
                                 addedUrls.add(finalUrl); // Track this URL as added
                                 console.log(`✅ Added valid image URL to collection: ${finalUrl.substring(0, 80)}...`);
                             } else {
                                 console.log(`⚠️ Skipping invalid image URL: ${src.substring(0, 80)}...`);
                             }
                         } catch (urlError) {
                             console.log(`⚠️ Invalid URL format in collection: ${src.substring(0, 80)}...`);
                         }
                     }
                 });
                
                // Extract metadata with enhanced selectors
                const metadata = {
                    caption: '',
                    author: 'Unknown',
                    description: '',
                    isCarousel: false,
                    mediaCount: 1
                };
                
                // Enhanced caption extraction with more selectors
                const captionSelectors = [
                    '[data-testid="post_message"] span',
                    '.userContent',
                    '[data-testid="story-subtitle"] + div',
                    '.text_exposed_root',
                    '.mtm._5pco',
                    '[data-ad-preview="message"]',
                    '.x1iorvi4.x1pi30zi.x1l90r2v.x1swvt13',
                    '.x11i5rnm.xat24cr.x1mh8g0r.x1vvkbs',
                    'div[dir="auto"] span',
                    '.x193iq5w.xeuugli.x13faqbe.x1vvkbs.x1xmvt09.x1lliihq.x1s928wv.xhkezso.x1gmr53x.x1cpjm7i.x1fgarty.x1943h6x.x4zkp8e.x676frb.x1nxh6w3.x1sibtaa.xo1l8bm.xi81zsa',
                    '.x1e56ztr.x1xmf6yo'
                ];
                
                console.log('🔍 Searching for caption...');
                for (const selector of captionSelectors) {
                    const elements = document.querySelectorAll(selector);
                    for (const element of elements) {
                        if (element && element.textContent.trim() && element.textContent.trim().length > 10) {
                            metadata.caption = element.textContent.trim();
                            console.log(`✅ Caption found with selector: ${selector}`);
                            console.log(`📝 Caption: ${metadata.caption.substring(0, 100)}...`);
                            break;
                        }
                    }
                    if (metadata.caption) break;
                }
                
                // Enhanced author extraction
                const authorSelectors = [
                    '[data-testid="story-subtitle"] a',
                    '.actor a',
                    '[data-hovercard-prefer-more-content-show] a',
                    'h3 a[role="link"]',
                    '.fwb a',
                    'a[role="link"] strong',
                    '.x1heor9g.x1qlqyl8.x1pd3egz.x1a2a7pz a',
                    '.x1i10hfl.xjbqb8w.x6umtig.x1b1mbwd.xaqea5y.xav7gou.x9f619.x1ypdohk.xt0psk2.xe8uvvx.xdj266r.x11i5rnm.xat24cr.x1mh8g0r.xexx8yu.x4uap5.x18d9i69.xkhd6sd.x16tdsg8.x1hl2dhg.xggy1nq.x1a2a7pz.x1heor9g.x1sur9pj.xkrqix3.x1lku1pv'
                ];
                
                console.log('🔍 Searching for author...');
                for (const selector of authorSelectors) {
                    const element = document.querySelector(selector);
                    if (element && element.textContent.trim()) {
                        metadata.author = element.textContent.trim();
                        console.log(`✅ Author found: ${metadata.author}`);
                        break;
                    }
                }
                
                // Enhanced carousel detection
                const carouselIndicators = [
                    '[aria-label*="image"][aria-label*="of"]',
                    '[role="button"][aria-label*="Next"]',
                    '[role="button"][aria-label*="Previous"]',
                    '.carousel',
                    '[data-testid="photo-viewer-nav"]',
                    '[aria-label*="Photo"][aria-label*="of"]',
                    'div[aria-label*="1 of"]',
                    'div[aria-label*="2 of"]',
                    'div[aria-label*="3 of"]',
                    '[data-testid="media-viewer-nav-button"]'
                ];
                
                console.log('🔍 Checking for carousel indicators...');
                for (const selector of carouselIndicators) {
                    const element = document.querySelector(selector);
                    if (element) {
                        metadata.isCarousel = true;
                        console.log(`✅ Carousel detected with selector: ${selector}`);
                        if (element.getAttribute('aria-label')) {
                            console.log(`📋 Aria-label: ${element.getAttribute('aria-label')}`);
                        }
                        break;
                    }
                }
                
                // Enhanced media count extraction
                const countSelectors = [
                    '[aria-label*="image"][aria-label*="of"]',
                    '[aria-label*="Photo"][aria-label*="of"]',
                    'div[aria-label*="of"]'
                ];
                
                for (const selector of countSelectors) {
                    const element = document.querySelector(selector);
                    if (element) {
                        const ariaLabel = element.getAttribute('aria-label');
                        console.log(`🔍 Checking aria-label for count: ${ariaLabel}`);
                        const match = ariaLabel.match(/(image|photo)\s+(\d+)\s+of\s+(\d+)/i);
                        if (match) {
                            metadata.mediaCount = parseInt(match[3]);
                            metadata.isCarousel = metadata.mediaCount > 1;
                            console.log(`✅ Media count found: ${metadata.mediaCount}`);
                            break;
                        }
                    }
                }
                
                // Check page source for multiple images as fallback
                if (!metadata.isCarousel) {
                    console.log('🔍 Checking page source for multiple images...');
                    const imageUrls = new Set();
                    for (const pattern of highResPatterns) {
                        let match;
                        while ((match = pattern.exec(pageContent)) !== null) {
                            imageUrls.add(match[1]);
                        }
                    }
                    console.log(`📊 Found ${imageUrls.size} unique image URLs in page source`);
                    if (imageUrls.size > 1) {
                        metadata.isCarousel = true;
                        metadata.mediaCount = imageUrls.size;
                        console.log(`✅ Carousel detected from page source: ${metadata.mediaCount} images`);
                    }
                }
                
                // Final deduplication and logging - use more sophisticated deduplication
                const uniqueImages = [];
                const finalUrls = new Set();
                
                allImages.forEach(img => {
                    // Create a more specific identifier that includes pathname and key parameters
                    let imageId = img.src;
                    try {
                        const urlObj = new URL(img.src);
                        // Use pathname + essential parameters as unique identifier
                        const keyParams = ['oh', 'oe', '_nc_gid', '_nc_ohc'];
                        const paramString = keyParams.map(p => urlObj.searchParams.get(p)).filter(Boolean).join('|');
                        imageId = `${urlObj.pathname}|${paramString}`;
                    } catch (e) {
                        // Fallback to full URL if parsing fails
                        imageId = img.src;
                    }
                    
                    if (!finalUrls.has(imageId)) {
                        uniqueImages.push(img);
                        finalUrls.add(imageId);
                        console.log(`✅ Added unique image with ID: ${imageId.substring(0, 80)}...`);
                    } else {
                        console.log(`⚠️ Skipping duplicate image with ID: ${imageId.substring(0, 80)}...`);
                    }
                });
                
                console.log('📋 Final metadata:', metadata);
                console.log(`📊 Found ${allImages.length} total images, ${uniqueImages.length} unique images`);
                console.log('🔗 Unique image URLs:');
                uniqueImages.forEach((img, index) => {
                    console.log(`   ${index + 1}. ${img.src.substring(0, 100)}...`);
                });
                
                return {
                    ...bestImage,
                    ...metadata,
                    allImages: uniqueImages // Use deduplicated images
                };
            });
            
            if (!photoData || !photoData.src) {
                throw new Error('No photo found on the page. The photo might be private or the page structure has changed.');
            }
            
            // Ensure download directory exists
            if (!fs.existsSync(downloadPath)) {
                fs.mkdirSync(downloadPath, { recursive: true });
            }
            
            // Determine which images to download
            let imagesToDownload = [];
            
            if (photoData.isCarousel && photoData.allImages && photoData.allImages.length > 1) {
                console.log(`🎠 Carousel detected! Downloading ${photoData.allImages.length} images...`);
                imagesToDownload = photoData.allImages;
            } else {
                console.log(`📸 Single image download...`);
                imagesToDownload = [photoData];
            }
            
            const downloadedFiles = [];
            let totalSize = 0;
            
            // Download each image
            console.log(`\n=== STARTING DOWNLOAD PROCESS ===`);
            console.log(`Total images to download: ${imagesToDownload.length}`);
            
            for (let i = 0; i < imagesToDownload.length; i++) {
                const imageData = imagesToDownload[i];
                
                console.log(`\n--- DOWNLOADING IMAGE ${i + 1}/${imagesToDownload.length} ---`);
                console.log(`Image URL: ${imageData.src}`);
                console.log(`URL length: ${imageData.src ? imageData.src.length : 'N/A'}`);
                console.log(`Image data:`, JSON.stringify(imageData, null, 2));
                
                try {
                    console.log(`📥 Starting download for image ${i + 1}/${imagesToDownload.length}`);
                    
                    // Validate URL before downloading
                    if (!imageData.src || !imageData.src.startsWith('https://')) {
                        console.error(`❌ Invalid URL format: ${imageData.src}`);
                        console.log(`URL validation failed - skipping image ${i + 1}`);
                        continue;
                    }
                    console.log(`✅ URL format validation passed`);
                    
                    // Check if URL contains problematic encoded characters or HTML entities
                    console.log(`🔍 Checking for encoded characters...`);
                    if (imageData.src.includes('\\u') || imageData.src.includes('%u') || 
                        imageData.src.includes('&amp;') || imageData.src.includes('&lt;') || 
                        imageData.src.includes('&gt;') || imageData.src.includes('&quot;')) {
                        console.error(`❌ URL contains unprocessed encoded characters: ${imageData.src.substring(0, 100)}...`);
                        console.log(`Encoded character check failed - skipping image ${i + 1}`);
                        continue;
                    }
                    console.log(`✅ No problematic encoded characters found`);
                    
                    // Additional validation for URL completeness
                    console.log(`🔍 Checking URL length (current: ${imageData.src.length})...`);
                    if (imageData.src.length < 50) {
                        console.error(`❌ URL appears to be truncated (too short): ${imageData.src}`);
                        console.log(`URL length check failed - skipping image ${i + 1}`);
                        continue;
                    }
                    console.log(`✅ URL length validation passed`);
                    
                    // Check for proper URL structure
                    console.log(`🔍 Checking URL structure for scontent URLs...`);
                    if (!imageData.src.includes('?') && imageData.src.includes('scontent')) {
                        console.error(`❌ URL missing query parameters: ${imageData.src.substring(0, 100)}...`);
                        console.log(`URL structure check failed - skipping image ${i + 1}`);
                        continue;
                    }
                    console.log(`✅ URL structure validation passed`);
                    
                    // Validate URL structure
                    console.log(`🔍 Validating URL domain...`);
                    try {
                        const testUrl = new URL(imageData.src);
                        console.log(`URL hostname: ${testUrl.hostname}`);
                        if (!testUrl.hostname.includes('facebook') && !testUrl.hostname.includes('fbcdn') && !testUrl.hostname.includes('scontent')) {
                            console.error(`❌ URL not from Facebook domain: ${testUrl.hostname}`);
                            console.log(`Domain validation failed - skipping image ${i + 1}`);
                            continue;
                        }
                        console.log(`✅ Domain validation passed`);
                    } catch (urlValidationError) {
                        console.error(`❌ Invalid URL structure: ${imageData.src}`);
                        console.error(`URL validation error: ${urlValidationError.message}`);
                        console.log(`URL structure validation failed - skipping image ${i + 1}`);
                        continue;
                    }
                    
                    // Download the image with proper headers
                    console.log(`🌐 Starting HTTP request for image ${i + 1}...`);
                    console.log(`Request URL: ${imageData.src.substring(0, 150)}...`);
                    
                    const requestHeaders = {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                        'Referer': 'https://www.facebook.com/',
                        'Accept': 'image/webp,image/apng,image/*,*/*;q=0.8',
                        'Accept-Language': 'en-US,en;q=0.9',
                        'Cache-Control': 'no-cache',
                        'Pragma': 'no-cache'
                    };
                    
                    console.log(`Request headers:`, requestHeaders);
                    
                    // Retry mechanism for failed downloads
                    let response;
                    let retryCount = 0;
                    const maxRetries = 3;
                    
                    while (retryCount < maxRetries) {
                        try {
                            console.log(`🔄 Attempt ${retryCount + 1}/${maxRetries} for image ${i + 1}`);
                            
                            response = await axios({
                                method: 'GET',
                                url: imageData.src,
                                responseType: 'stream',
                                timeout: 60000, // Increased timeout to 60 seconds
                                headers: requestHeaders,
                                maxRedirects: 5,
                                validateStatus: function (status) {
                                    return status >= 200 && status < 300;
                                }
                            });
                            
                            console.log(`✅ HTTP request successful for image ${i + 1} on attempt ${retryCount + 1}`);
                            break; // Success, exit retry loop
                            
                        } catch (retryError) {
                            retryCount++;
                            console.error(`❌ Attempt ${retryCount} failed for image ${i + 1}: ${retryError.message}`);
                            
                            if (retryError.response) {
                                console.error(`HTTP Status: ${retryError.response.status} - ${retryError.response.statusText}`);
                            }
                            
                            if (retryCount >= maxRetries) {
                                throw retryError; // Re-throw if all retries failed
                            }
                            
                            // Wait before retry (exponential backoff)
                            const waitTime = Math.pow(2, retryCount) * 1000; // 2s, 4s, 8s
                            console.log(`⏳ Waiting ${waitTime}ms before retry...`);
                            await new Promise(resolve => setTimeout(resolve, waitTime));
                        }
                    }
                    
                    console.log(`✅ HTTP request successful for image ${i + 1}`);
                    console.log(`Response status: ${response.status}`);
                    console.log(`Response headers:`, response.headers);
                    console.log(`Content-Type: ${response.headers['content-type']}`);
                    console.log(`Content-Length: ${response.headers['content-length']}`);
                    
                    // Generate filename
                    console.log(`📁 Generating filename for image ${i + 1}...`);
                    const urlObj = new URL(imageData.src);
                    console.log(`URL pathname: ${urlObj.pathname}`);
                    
                    let extension = path.extname(urlObj.pathname) || '.jpg';
                    console.log(`Original extension: ${extension}`);
                    
                    if (!extension.match(/\.(jpg|jpeg|png|webp)$/i)) {
                        extension = '.jpg';
                        console.log(`Extension corrected to: ${extension}`);
                    }
                    
                    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').split('T')[0];
                    const timeStr = new Date().toTimeString().split(' ')[0].replace(/:/g, '-');
                    const suffix = imagesToDownload.length > 1 ? `_${i + 1}` : '';
                    const filename = `facebook_photo_${timestamp}_${timeStr}${suffix}${extension}`;
                    const fullPath = path.join(downloadPath, filename);
                    
                    console.log(`Generated filename: ${filename}`);
                    console.log(`Full path: ${fullPath}`);
                    
                    // Save the file with enhanced error handling
                    console.log(`💾 Starting file write for image ${i + 1}...`);
                    
                    await new Promise((resolve, reject) => {
                        const writer = fs.createWriteStream(fullPath);
                        let downloadTimeout;
                        let bytesWritten = 0;
                        
                        // Set timeout for file writing
                        downloadTimeout = setTimeout(() => {
                            writer.destroy();
                            reject(new Error(`File write timeout for ${filename}`));
                        }, 120000); // 2 minutes timeout
                        
                        // Track download progress
                        response.data.on('data', (chunk) => {
                            bytesWritten += chunk.length;
                            if (bytesWritten % (1024 * 1024) === 0) { // Log every MB
                                console.log(`📊 Downloaded ${(bytesWritten / 1024 / 1024).toFixed(1)} MB for image ${i + 1}`);
                            }
                        });
                        
                        response.data.on('error', (error) => {
                            clearTimeout(downloadTimeout);
                            writer.destroy();
                            console.error(`❌ Stream error for image ${i + 1}: ${error.message}`);
                            reject(error);
                        });
                        
                        writer.on('finish', () => {
                            clearTimeout(downloadTimeout);
                            
                            try {
                                const stats = fs.statSync(fullPath);
                                const fileSize = stats.size;
                                
                                // Validate file size
                                if (fileSize === 0) {
                                    throw new Error(`Downloaded file is empty: ${filename}`);
                                }
                                
                                if (fileSize < 1024) { // Less than 1KB might be an error page
                                    console.warn(`⚠️ Warning: File size is very small (${fileSize} bytes): ${filename}`);
                                }
                                
                                totalSize += fileSize;
                                
                                downloadedFiles.push({
                                    filename: filename,
                                    filePath: fullPath,
                                    fileSize: fileSize,
                                    imageData: imageData
                                });
                                
                                console.log(`✅ Image ${i + 1} downloaded: ${filename} (${(fileSize / 1024 / 1024).toFixed(2)} MB)`);
                                console.log(`📊 Total bytes written: ${bytesWritten}, File size: ${fileSize}`);
                                resolve();
                                
                            } catch (statError) {
                                console.error(`❌ Error checking file stats: ${statError.message}`);
                                reject(statError);
                            }
                        });
                        
                        writer.on('error', (error) => {
                            clearTimeout(downloadTimeout);
                            console.error(`❌ Error writing file ${filename}: ${error.message}`);
                            
                            // Try to clean up partial file
                            try {
                                if (fs.existsSync(fullPath)) {
                                    fs.unlinkSync(fullPath);
                                    console.log(`🗑️ Cleaned up partial file: ${filename}`);
                                }
                            } catch (cleanupError) {
                                console.error(`❌ Error cleaning up file: ${cleanupError.message}`);
                            }
                            
                            reject(error);
                        });
                        
                        // Start piping data
                        response.data.pipe(writer);
                    });
                    
                } catch (error) {
                    console.error(`\n❌ DOWNLOAD FAILED FOR IMAGE ${i + 1}`);
                    console.error(`Error message: ${error.message}`);
                    console.error(`Error type: ${error.constructor.name}`);
                    console.error(`Image URL: ${imageData.src}`);
                    
                    if (error.response) {
                        console.error(`HTTP Status: ${error.response.status}`);
                        console.error(`HTTP Status Text: ${error.response.statusText}`);
                        console.error(`Response headers:`, error.response.headers);
                        if (error.response.data) {
                            console.error(`Response data type: ${typeof error.response.data}`);
                        }
                    }
                    
                    if (error.request) {
                        console.error(`Request details:`, {
                            method: error.request.method,
                            url: error.request.url,
                            headers: error.request.headers
                        });
                    }
                    
                    console.error(`Full error stack:`, error.stack);
                    console.log(`Continuing with next image...`);
                    // Continue with other images even if one fails
                }
            }
            
            // Summary of download results
            const totalAttempted = imagesToDownload.length;
            const totalSuccessful = downloadedFiles.length;
            const totalFailed = totalAttempted - totalSuccessful;
            
            console.log(`\n=== DOWNLOAD SUMMARY ===`);
            console.log(`📊 Total images attempted: ${totalAttempted}`);
            console.log(`✅ Successfully downloaded: ${totalSuccessful}`);
            console.log(`❌ Failed downloads: ${totalFailed}`);
            console.log(`📁 Total size: ${(totalSize / 1024 / 1024).toFixed(2)} MB`);
            
            if (downloadedFiles.length === 0) {
                throw new Error(`Failed to download any images. All ${totalAttempted} download attempts failed.`);
            }
            
            if (totalFailed > 0) {
                console.warn(`⚠️ Warning: ${totalFailed} out of ${totalAttempted} images failed to download`);
            }
            
            console.log(`✅ Download process completed with ${totalSuccessful} successful downloads!`);
            
            // Return result with all downloaded files
            return {
                success: true,
                filePath: downloadedFiles[0].filePath, // Main file path for compatibility
                filename: downloadedFiles[0].filename, // Main filename for compatibility
                fileSize: totalSize,
                photoData: photoData,
                downloadMethod: 'puppeteer',
                caption: photoData.caption || '',
                author: photoData.author || 'Unknown',
                isCarousel: photoData.isCarousel || false,
                mediaCount: photoData.mediaCount || downloadedFiles.length,
                files: downloadedFiles, // All downloaded files
                contentInfo: {
                    caption: photoData.caption || '',
                    description: photoData.description || photoData.caption || '',
                    uploader: photoData.author || 'Unknown',
                    type: 'photo'
                }
            };
            
        } catch (error) {
            console.error(`❌ Error downloading photo: ${error.message}`);
            throw error;
        }
    }

    async downloadVideo(url, downloadPath) {
        try {
            await this.initialize();
            
            console.log(`🔍 Navigating to video: ${url}`);
            
            await this.page.goto(url, { 
                waitUntil: 'domcontentloaded',
                timeout: 30000 
            });
            
            // Wait for video to load
            await this.page.waitForTimeout(5000);
            
            // Try to play the video to load sources
            try {
                await this.page.click('video');
                await this.page.waitForTimeout(2000);
            } catch (e) {
                console.log('Could not click video, continuing...');
            }
            
            // Extract video data and metadata
            const videoData = await this.page.evaluate(() => {
                const videoSelectors = [
                    'video[src]',
                    'video source[src]',
                    '[data-video-url]',
                    'video'
                ];
                
                let bestVideo = null;
                
                for (const selector of videoSelectors) {
                    const videos = document.querySelectorAll(selector);
                    
                    for (const video of videos) {
                        let src = video.src || video.getAttribute('data-video-url');
                        
                        // Check for source elements inside video
                        if (!src && video.tagName === 'VIDEO') {
                            const sources = video.querySelectorAll('source');
                            for (const source of sources) {
                                if (source.src) {
                                    src = source.src;
                                    break;
                                }
                            }
                        }
                        
                        if (src && src.includes('http') && !src.includes('blob:')) {
                            bestVideo = {
                                src: src,
                                type: video.type || 'video/mp4',
                                duration: video.duration || 'unknown',
                                width: video.videoWidth || video.width,
                                height: video.videoHeight || video.height
                            };
                            break;
                        }
                    }
                    
                    if (bestVideo) break;
                }
                
                // Search in page source for video URLs
                if (!bestVideo) {
                    const pageContent = document.documentElement.innerHTML;
                    const videoPatterns = [
                        /"(https:\/\/[^"]*\.mp4[^"]*)"/g,
                        /"(https:\/\/video[^"]*\.fbcdn\.net[^"]*)"/g,
                        /"(https:\/\/[^"]*fbcdn[^"]*\.mp4[^"]*)"/g
                    ];
                    
                    for (const pattern of videoPatterns) {
                        let match;
                        while ((match = pattern.exec(pageContent)) !== null) {
                            const cleanUrl = match[1];
                            if (cleanUrl && cleanUrl.length > 50) {
                                bestVideo = {
                                    src: cleanUrl,
                                    type: 'video/mp4',
                                    duration: 'unknown',
                                    width: 'unknown',
                                    height: 'unknown'
                                };
                                break;
                            }
                        }
                        if (bestVideo) break;
                    }
                }
                
                // Extract metadata (caption, author, etc.)
                const metadata = {
                    caption: '',
                    author: '',
                    description: '',
                    isCarousel: false,
                    mediaCount: 1
                };
                
                // Try to find caption/description
                const captionSelectors = [
                    '[data-testid="post_message"]',
                    '[data-ad-preview="message"]',
                    '.userContent',
                    '[role="article"] [dir="auto"]',
                    '.story_body_container [dir="auto"]',
                    '[data-testid="story-subtitle"]'
                ];
                
                for (const selector of captionSelectors) {
                    const element = document.querySelector(selector);
                    if (element && element.textContent.trim()) {
                        metadata.caption = element.textContent.trim();
                        break;
                    }
                }
                
                // Try to find author
                const authorSelectors = [
                    '[data-testid="story-subtitle"] a',
                    '.actor a',
                    '[data-hovercard-prefer-more-content-show] a',
                    'h3 a[role="link"]',
                    '.fwb a'
                ];
                
                for (const selector of authorSelectors) {
                    const element = document.querySelector(selector);
                    if (element && element.textContent.trim()) {
                        metadata.author = element.textContent.trim();
                        break;
                    }
                }
                
                // For videos, carousel detection is less common but still possible
                const carouselIndicators = [
                    '[aria-label*="video"][aria-label*="of"]',
                    '[role="button"][aria-label*="Next"]',
                    '[role="button"][aria-label*="Previous"]',
                    '.carousel',
                    '[data-testid="video-viewer-nav"]'
                ];
                
                for (const selector of carouselIndicators) {
                    if (document.querySelector(selector)) {
                        metadata.isCarousel = true;
                        break;
                    }
                }
                
                // Try to extract media count from aria-label
                const countElement = document.querySelector('[aria-label*="video"][aria-label*="of"]');
                if (countElement) {
                    const ariaLabel = countElement.getAttribute('aria-label');
                    const match = ariaLabel.match(/video\s+(\d+)\s+of\s+(\d+)/i);
                    if (match) {
                        metadata.mediaCount = parseInt(match[2]);
                        metadata.isCarousel = metadata.mediaCount > 1;
                    }
                }
                
                return {
                    ...bestVideo,
                    ...metadata
                };
            });
            
            if (!videoData || !videoData.src) {
                throw new Error('No video found on the page. The video might be private or the page structure has changed.');
            }
            
            console.log(`🎥 Found video: ${videoData.src}`);
            console.log(`📏 Dimensions: ${videoData.width}x${videoData.height}`);
            console.log(`⏱️ Duration: ${videoData.duration}`);
            
            // Download the video
            const response = await axios({
                method: 'GET',
                url: videoData.src,
                responseType: 'stream',
                timeout: 60000, // Longer timeout for videos
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                    'Referer': 'https://www.facebook.com/',
                    'Accept': 'video/webm,video/ogg,video/*;q=0.9,application/ogg;q=0.7,audio/*;q=0.6,*/*;q=0.5',
                    'Accept-Language': 'en-US,en;q=0.9',
                    'Range': 'bytes=0-' // Support partial content
                }
            });
            
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-').split('T')[0];
            const timeStr = new Date().toTimeString().split(' ')[0].replace(/:/g, '-');
            const filename = `facebook_video_${timestamp}_${timeStr}.mp4`;
            const fullPath = path.join(downloadPath, filename);
            
            // Ensure download directory exists
            if (!fs.existsSync(downloadPath)) {
                fs.mkdirSync(downloadPath, { recursive: true });
            }
            
            const writer = fs.createWriteStream(fullPath);
            response.data.pipe(writer);
            
            return new Promise((resolve, reject) => {
                writer.on('finish', () => {
                    const stats = fs.statSync(fullPath);
                    // Reduced logging to prevent duplication
                    console.log(`✅ Video downloaded successfully!`);
                    console.log(`📁 File: ${fullPath}`);
                    console.log(`📊 Size: ${(stats.size / 1024 / 1024).toFixed(2)} MB`);
                    
                    resolve({
                        success: true,
                        filePath: fullPath,
                        filename: filename,
                        fileSize: stats.size,
                        videoData: videoData,
                        downloadMethod: 'puppeteer',
                        caption: videoData.caption || '',
                        author: videoData.author || 'Unknown',
                        isCarousel: videoData.isCarousel || false,
                        mediaCount: videoData.mediaCount || 1,
                        contentInfo: {
                            caption: videoData.caption || '',
                            description: videoData.description || videoData.caption || '',
                            uploader: videoData.author || 'Unknown',
                            type: 'video'
                        }
                    });
                });
                
                writer.on('error', (error) => {
                    console.error(`❌ Error writing video file: ${error.message}`);
                    reject(error);
                });
            });
            
        } catch (error) {
            console.error(`❌ Error downloading video: ${error.message}`);
            throw error;
        }
    }

    async downloadContent(url, downloadPath, options = {}) {
        try {
            // Auto-detect content type
            const isPhoto = url.includes('/photo') || url.includes('/photos') || options.type === 'photo';
            const isVideo = url.includes('/video') || url.includes('/videos') || options.type === 'video';
            
            if (isPhoto) {
                return await this.downloadPhoto(url, downloadPath);
            } else if (isVideo) {
                return await this.downloadVideo(url, downloadPath);
            } else {
                // Try photo first, then video
                try {
                    return await this.downloadPhoto(url, downloadPath);
                } catch (photoError) {
                    console.log('Photo download failed, trying video...');
                    return await this.downloadVideo(url, downloadPath);
                }
            }
        } catch (error) {
            console.error(`❌ Content download failed: ${error.message}`);
            throw error;
        }
    }

    async close() {
        try {
            if (this.page) {
                await this.page.close();
                this.page = null;
            }
            if (this.browser) {
                await this.browser.close();
                this.browser = null;
            }
            this.isInitialized = false;
            console.log('🔒 Puppeteer browser closed');
        } catch (error) {
            console.error('Error closing browser:', error.message);
        }
    }

    // Utility method to take screenshot for debugging
    async takeScreenshot(filename = 'debug-screenshot.png') {
        if (this.page) {
            await this.page.screenshot({ path: filename, fullPage: true });
            console.log(`📸 Screenshot saved: ${filename}`);
        }
    }
}

module.exports = FacebookPuppeteerDownloader;