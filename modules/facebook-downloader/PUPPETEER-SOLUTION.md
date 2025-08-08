# Puppeteer Solution untuk Facebook Downloader

## 🎯 Mengapa Puppeteer Bisa Mengatasi Masalah?

### Masalah Saat Ini:
- Facebook memblokir automated requests (Error 403/400)
- Anti-bot protection mendeteksi scraping
- Rate limiting dan authentication issues

### Keunggulan Puppeteer:
✅ **Real Browser Environment** - Menggunakan Chrome headless yang sebenarnya
✅ **JavaScript Execution** - Dapat menjalankan JavaScript seperti browser normal
✅ **Session Management** - Dapat login dan maintain session
✅ **Anti-Detection** - Lebih sulit dideteksi sebagai bot
✅ **Dynamic Content** - Dapat menangani content yang di-load via JavaScript

## 🚀 Implementasi Puppeteer untuk Facebook Downloader

### 1. Installation Dependencies

```bash
npm install puppeteer puppeteer-extra puppeteer-extra-plugin-stealth
```

### 2. Basic Puppeteer Implementation

```javascript
// facebook-downloader-puppeteer.js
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
    }

    async initialize() {
        this.browser = await puppeteer.launch({
            headless: true, // Set to false for debugging
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-accelerated-2d-canvas',
                '--no-first-run',
                '--no-zygote',
                '--disable-gpu'
            ]
        });
        
        this.page = await this.browser.newPage();
        
        // Set user agent to look like real browser
        await this.page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
        
        // Set viewport
        await this.page.setViewport({ width: 1366, height: 768 });
        
        // Set extra headers
        await this.page.setExtraHTTPHeaders({
            'Accept-Language': 'en-US,en;q=0.9',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8'
        });
    }

    async downloadPhoto(url, downloadPath) {
        try {
            console.log(`🔍 Navigating to: ${url}`);
            
            // Navigate to Facebook photo URL
            await this.page.goto(url, { 
                waitUntil: 'networkidle2',
                timeout: 30000 
            });
            
            // Wait for page to load completely
            await this.page.waitForTimeout(3000);
            
            // Extract photo URLs using multiple selectors
            const photoData = await this.page.evaluate(() => {
                const selectors = [
                    'img[data-visualcompletion="media-vc-image"]',
                    'img[style*="object-fit"]',
                    'img[src*="scontent"]',
                    'img[src*="fbcdn.net"]',
                    'div[role="img"] img',
                    '[data-pagelet="MediaViewerPhoto"] img',
                    '.spotlight img'
                ];
                
                let bestImage = null;
                let maxSize = 0;
                
                for (const selector of selectors) {
                    const images = document.querySelectorAll(selector);
                    
                    for (const img of images) {
                        if (img.src && img.src.includes('http')) {
                            const size = (img.naturalWidth || 0) * (img.naturalHeight || 0);
                            if (size > maxSize) {
                                maxSize = size;
                                bestImage = {
                                    src: img.src,
                                    width: img.naturalWidth || img.width,
                                    height: img.naturalHeight || img.height,
                                    alt: img.alt || ''
                                };
                            }
                        }
                    }
                }
                
                // Also check for high-res images in page source
                const pageContent = document.documentElement.innerHTML;
                const highResPatterns = [
                    /"(https:\/\/[^"]*\.(?:jpg|jpeg|png|webp)[^"]*_o\.[^"]*)"/g,
                    /"(https:\/\/[^"]*\.(?:jpg|jpeg|png|webp)[^"]*_s2048x2048[^"]*)"/g,
                    /"(https:\/\/scontent[^"]*\.(?:jpg|jpeg|png|webp)[^"]*)"/g
                ];
                
                for (const pattern of highResPatterns) {
                    const matches = pageContent.match(pattern);
                    if (matches && matches.length > 0) {
                        const cleanUrl = matches[0].replace(/"/g, '');
                        if (cleanUrl.length > (bestImage?.src?.length || 0)) {
                            bestImage = {
                                src: cleanUrl,
                                width: 'unknown',
                                height: 'unknown',
                                alt: 'High resolution image'
                            };
                        }
                    }
                }
                
                return bestImage;
            });
            
            if (!photoData || !photoData.src) {
                throw new Error('No photo found on the page');
            }
            
            console.log(`📸 Found photo: ${photoData.src}`);
            console.log(`📏 Dimensions: ${photoData.width}x${photoData.height}`);
            
            // Download the image
            const response = await axios({
                method: 'GET',
                url: photoData.src,
                responseType: 'stream',
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                    'Referer': 'https://www.facebook.com/'
                }
            });
            
            // Generate filename
            const urlParts = new URL(photoData.src);
            const extension = path.extname(urlParts.pathname) || '.jpg';
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            const filename = `facebook_photo_${timestamp}${extension}`;
            const fullPath = path.join(downloadPath, filename);
            
            // Save the file
            const writer = fs.createWriteStream(fullPath);
            response.data.pipe(writer);
            
            return new Promise((resolve, reject) => {
                writer.on('finish', () => {
                    console.log(`✅ Photo downloaded: ${fullPath}`);
                    resolve({
                        success: true,
                        filePath: fullPath,
                        filename: filename,
                        photoData: photoData
                    });
                });
                writer.on('error', reject);
            });
            
        } catch (error) {
            console.error(`❌ Error downloading photo: ${error.message}`);
            throw error;
        }
    }

    async downloadVideo(url, downloadPath) {
        try {
            console.log(`🔍 Navigating to video: ${url}`);
            
            await this.page.goto(url, { 
                waitUntil: 'networkidle2',
                timeout: 30000 
            });
            
            await this.page.waitForTimeout(5000);
            
            // Extract video URLs
            const videoData = await this.page.evaluate(() => {
                const videoSelectors = [
                    'video[src]',
                    'video source[src]',
                    '[data-video-url]'
                ];
                
                let bestVideo = null;
                
                for (const selector of videoSelectors) {
                    const videos = document.querySelectorAll(selector);
                    
                    for (const video of videos) {
                        const src = video.src || video.getAttribute('data-video-url');
                        if (src && src.includes('http')) {
                            bestVideo = {
                                src: src,
                                type: video.type || 'video/mp4'
                            };
                            break;
                        }
                    }
                    
                    if (bestVideo) break;
                }
                
                // Also check page source for video URLs
                if (!bestVideo) {
                    const pageContent = document.documentElement.innerHTML;
                    const videoPatterns = [
                        /"(https:\/\/[^"]*\.mp4[^"]*)"/g,
                        /"(https:\/\/video[^"]*\.fbcdn\.net[^"]*)"/g
                    ];
                    
                    for (const pattern of videoPatterns) {
                        const matches = pageContent.match(pattern);
                        if (matches && matches.length > 0) {
                            bestVideo = {
                                src: matches[0].replace(/"/g, ''),
                                type: 'video/mp4'
                            };
                            break;
                        }
                    }
                }
                
                return bestVideo;
            });
            
            if (!videoData || !videoData.src) {
                throw new Error('No video found on the page');
            }
            
            console.log(`🎥 Found video: ${videoData.src}`);
            
            // Download the video
            const response = await axios({
                method: 'GET',
                url: videoData.src,
                responseType: 'stream',
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                    'Referer': 'https://www.facebook.com/'
                }
            });
            
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            const filename = `facebook_video_${timestamp}.mp4`;
            const fullPath = path.join(downloadPath, filename);
            
            const writer = fs.createWriteStream(fullPath);
            response.data.pipe(writer);
            
            return new Promise((resolve, reject) => {
                writer.on('finish', () => {
                    console.log(`✅ Video downloaded: ${fullPath}`);
                    resolve({
                        success: true,
                        filePath: fullPath,
                        filename: filename,
                        videoData: videoData
                    });
                });
                writer.on('error', reject);
            });
            
        } catch (error) {
            console.error(`❌ Error downloading video: ${error.message}`);
            throw error;
        }
    }

    async close() {
        if (this.browser) {
            await this.browser.close();
        }
    }
}

module.exports = FacebookPuppeteerDownloader;
```

### 3. Integration dengan Existing System

```javascript
// Tambahkan ke facebook-downloader.js
const FacebookPuppeteerDownloader = require('./facebook-downloader-puppeteer');

class FacebookDownloaderWithPuppeteer {
    constructor() {
        this.puppeteerDownloader = null;
    }

    async initializePuppeteer() {
        if (!this.puppeteerDownloader) {
            this.puppeteerDownloader = new FacebookPuppeteerDownloader();
            await this.puppeteerDownloader.initialize();
        }
    }

    async downloadWithPuppeteer(url, downloadPath, type = 'auto') {
        try {
            await this.initializePuppeteer();
            
            if (type === 'photo' || (type === 'auto' && url.includes('/photo'))) {
                return await this.puppeteerDownloader.downloadPhoto(url, downloadPath);
            } else {
                return await this.puppeteerDownloader.downloadVideo(url, downloadPath);
            }
        } catch (error) {
            console.error('Puppeteer download failed:', error);
            throw error;
        }
    }

    async cleanup() {
        if (this.puppeteerDownloader) {
            await this.puppeteerDownloader.close();
            this.puppeteerDownloader = null;
        }
    }
}
```

## 🎯 Keunggulan Solusi Puppeteer

### ✅ Mengatasi Facebook Blocking:
1. **Real Browser**: Facebook tidak bisa membedakan dengan user biasa
2. **JavaScript Support**: Dapat menjalankan dynamic content
3. **Session Management**: Bisa login jika diperlukan
4. **Anti-Detection**: Stealth plugin menghindari deteksi bot

### ✅ Fitur Tambahan:
1. **Screenshot**: Bisa ambil screenshot halaman
2. **Multiple Formats**: Support foto dan video
3. **High Resolution**: Dapat akses gambar resolusi tinggi
4. **Metadata Extraction**: Bisa ambil title, description, dll

## 🚀 Implementasi di UI

### Update script.js untuk Puppeteer Option:

```javascript
// Tambahkan toggle untuk Puppeteer mode
setupPuppeteerToggle() {
    const puppeteerToggle = document.getElementById('puppeteer-mode');
    if (puppeteerToggle) {
        puppeteerToggle.addEventListener('change', (e) => {
            this.settings.usePuppeteer = e.target.checked;
            this.saveSettings();
        });
    }
}

// Update download method
async downloadContent() {
    try {
        const url = this.urlInput.value.trim();
        if (!url) return;

        this.setDownloadStatus('Downloading...', 'info');
        
        let result;
        if (this.settings.usePuppeteer) {
            // Use Puppeteer method
            result = await window.electronAPI.facebookDownloadPuppeteer({
                url: url,
                downloadPath: this.settings.downloadPath,
                quality: this.settings.quality,
                format: this.settings.format
            });
        } else {
            // Use existing method
            result = await window.electronAPI.facebookDownloadContent({
                url: url,
                downloadPath: this.settings.downloadPath,
                quality: this.settings.quality,
                format: this.settings.format
            });
        }
        
        if (result.success) {
            this.setDownloadStatus('Download completed!', 'success');
        } else {
            this.setDownloadStatus(`Download failed: ${result.error}`, 'error');
        }
    } catch (error) {
        this.setDownloadStatus(`Error: ${error.message}`, 'error');
    }
}
```

### Update HTML untuk Puppeteer Toggle:

```html
<!-- Tambahkan di facebook-downloader.html -->
<div class="setting-group">
    <label class="setting-label">
        <input type="checkbox" id="puppeteer-mode" class="setting-checkbox">
        <span class="setting-text">Use Puppeteer Mode (Better for blocked content)</span>
    </label>
    <div class="setting-description">
        Puppeteer mode uses real browser to bypass Facebook blocking, but slower.
    </div>
</div>
```

## 📊 Perbandingan Metode

| Aspek | Current Method | Puppeteer Method |
|-------|----------------|------------------|
| **Speed** | ⚡ Fast | 🐌 Slower |
| **Success Rate** | ❌ Low (blocked) | ✅ High |
| **Resource Usage** | 💚 Light | 🔴 Heavy |
| **Detection** | 🚨 Easily detected | 🥷 Stealth |
| **JavaScript Support** | ❌ No | ✅ Yes |
| **Session Management** | ❌ No | ✅ Yes |

## 🎯 Rekomendasi Implementasi

### Phase 1: Basic Puppeteer Integration
1. ✅ Install dependencies
2. ✅ Create FacebookPuppeteerDownloader class
3. ✅ Add toggle option in UI
4. ✅ Integrate with existing system

### Phase 2: Advanced Features
1. 🔄 Add login capability
2. 🔄 Implement session persistence
3. 🔄 Add batch download support
4. 🔄 Optimize performance

### Phase 3: Production Ready
1. 🔄 Error handling & retry logic
2. 🔄 Progress tracking
3. 🔄 Memory optimization
4. 🔄 User preferences

## 💡 Tips untuk Optimal Performance

1. **Headless Mode**: Gunakan headless untuk production
2. **Resource Limits**: Set memory dan CPU limits
3. **Connection Pooling**: Reuse browser instances
4. **Caching**: Cache session dan cookies
5. **Error Recovery**: Implement retry dengan backoff

---

**Kesimpulan**: Puppeteer adalah solusi yang sangat efektif untuk mengatasi Facebook blocking. Meskipun lebih lambat dan resource-intensive, success rate jauh lebih tinggi karena menggunakan real browser environment.