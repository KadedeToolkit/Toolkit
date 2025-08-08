const FacebookDownloaderEnhanced = require('./facebook-downloader-enhanced');
const path = require('path');
const fs = require('fs');

async function testEnhancedDownloader() {
    console.log('=== Testing Enhanced Facebook Downloader ===\n');
    
    const downloader = new FacebookDownloaderEnhanced();
    
    // Test URLs
    const testUrls = [
        'https://www.facebook.com/photo/?fbid=122104737268199648&set=a.122104737268199648',
        'https://www.facebook.com/photo.php?fbid=122104737268199648&set=a.122104737268199648',
        'https://www.facebook.com/photo/?fbid=122104737268199648',
        'https://fb.watch/9WktuN9j-z/' // Video example
    ];
    
    // Test supported methods
    console.log('Available methods:', downloader.getSupportedMethods());
    console.log('');
    
    // Test URL validation and content type detection
    console.log('=== URL Validation and Content Type Detection ===');
    for (const url of testUrls) {
        console.log(`URL: ${url}`);
        console.log(`  Valid: ${downloader.isValidFacebookUrl(url)}`);
        console.log(`  Type: ${downloader.getContentType(url)}`);
        console.log(`  Is Photo: ${downloader.isPhotoUrl(url)}`);
        console.log(`  Is Video: ${downloader.isVideoUrl(url)}`);
        console.log('');
    }
    
    // Test content extraction with different methods
    console.log('=== Testing Content Extraction ===');
    
    for (const url of testUrls) {
        console.log(`\n--- Testing URL: ${url} ---`);
        
        // Test with HTML scraping method
        try {
            console.log('\n🔍 Testing HTML scraping method...');
            const result = await downloader.downloadContent(url, './test-downloads', {
                preferredMethod: 'html'
            });
            console.log('✅ HTML scraping successful!');
            console.log('Result:', {
                filePath: result.filePath,
                method: result.photoInfo?.method,
                title: result.photoInfo?.title
            });
        } catch (error) {
            console.log('❌ HTML scraping failed:', error.message);
        }
        
        // Test with Bochil scraper method
        try {
            console.log('\n🔍 Testing Bochil scraper method...');
            const result = await downloader.downloadContent(url, './test-downloads', {
                preferredMethod: 'bochil'
            });
            console.log('✅ Bochil scraper successful!');
            console.log('Result:', {
                filePath: result.filePath,
                method: result.photoInfo?.method,
                title: result.photoInfo?.title
            });
        } catch (error) {
            console.log('❌ Bochil scraper failed:', error.message);
        }
        
        // Test with auto method (tries all available methods)
        try {
            console.log('\n🔍 Testing auto method (all fallbacks)...');
            const result = await downloader.downloadContent(url, './test-downloads', {
                preferredMethod: 'auto'
            });
            console.log('✅ Auto method successful!');
            console.log('Result:', {
                filePath: result.filePath,
                method: result.photoInfo?.method,
                title: result.photoInfo?.title
            });
        } catch (error) {
            console.log('❌ Auto method failed:', error.message);
        }
        
        console.log('\n' + '='.repeat(60));
    }
}

async function testPublicPhotoUrls() {
    console.log('\n\n=== Testing Public Photo URLs ===\n');
    
    const downloader = new FacebookDownloaderEnhanced();
    
    // Try some public Facebook pages that might have accessible photos
    const publicUrls = [
        'https://www.facebook.com/facebook/photos', // Facebook's own page
        'https://www.facebook.com/Meta/photos', // Meta's page
        'https://www.facebook.com/photo/?fbid=10150146071791729&set=a.10150146071791729' // Generic example
    ];
    
    for (const url of publicUrls) {
        console.log(`\n--- Testing Public URL: ${url} ---`);
        
        try {
            const result = await downloader.downloadContent(url, './test-downloads', {
                preferredMethod: 'auto'
            });
            console.log('✅ Public photo download successful!');
            console.log('Result:', result);
        } catch (error) {
            console.log('❌ Public photo download failed:', error.message);
        }
    }
}

async function testEventListeners() {
    console.log('\n\n=== Testing Event Listeners ===\n');
    
    const downloader = new FacebookDownloaderEnhanced();
    
    // Set up event listeners
    downloader.on('start', (data) => {
        console.log('📥 Download started:', data);
    });
    
    downloader.on('complete', (data) => {
        console.log('✅ Download completed:', data.filePath);
    });
    
    downloader.on('error', (error) => {
        console.log('❌ Download error:', error.message);
    });
    
    // Test with a URL
    const testUrl = 'https://www.facebook.com/photo/?fbid=122104737268199648';
    
    try {
        console.log('Testing event listeners with URL:', testUrl);
        await downloader.downloadContent(testUrl, './test-downloads');
    } catch (error) {
        console.log('Expected error for testing:', error.message);
    }
}

async function testDirectMethods() {
    console.log('\n\n=== Testing Direct Methods ===\n');
    
    const downloader = new FacebookDownloaderEnhanced();
    const testUrl = 'https://www.facebook.com/photo/?fbid=122104737268199648';
    
    // Test HTML scraping directly
    try {
        console.log('Testing direct HTML scraping...');
        const result = await downloader.tryEnhancedHtmlScraping(testUrl);
        console.log('✅ Direct HTML scraping result:', result);
    } catch (error) {
        console.log('❌ Direct HTML scraping failed:', error.message);
    }
    
    // Test Bochil scraper directly
    try {
        console.log('\nTesting direct Bochil scraper...');
        const result = await downloader.tryBochilScraper(testUrl);
        console.log('✅ Direct Bochil scraper result:', result);
    } catch (error) {
        console.log('❌ Direct Bochil scraper failed:', error.message);
    }
    
    // Test photo ID extraction
    console.log('\nTesting photo ID extraction:');
    const photoId = downloader.extractPhotoId(testUrl);
    console.log('Extracted photo ID:', photoId);
}

async function main() {
    try {
        // Create test downloads directory
        const testDir = './test-downloads';
        if (!fs.existsSync(testDir)) {
            fs.mkdirSync(testDir, { recursive: true });
        }
        
        await testEnhancedDownloader();
        await testPublicPhotoUrls();
        await testEventListeners();
        await testDirectMethods();
        
        console.log('\n\n=== Summary ===');
        console.log('✅ Enhanced Facebook Downloader testing completed');
        console.log('💡 The enhanced version provides multiple fallback methods');
        console.log('💡 It supports both photos and videos (video download needs implementation)');
        console.log('💡 Event listeners provide real-time feedback');
        console.log('💡 Multiple extraction methods increase success rate');
        
        // Check if any files were downloaded
        if (fs.existsSync(testDir)) {
            const files = fs.readdirSync(testDir);
            if (files.length > 0) {
                console.log('\n📁 Downloaded files:');
                files.forEach(file => console.log(`  - ${file}`));
            } else {
                console.log('\n📁 No files were downloaded (expected due to access restrictions)');
            }
        }
        
    } catch (error) {
        console.error('❌ Test failed:', error);
    }
}

if (require.main === module) {
    main();
}

module.exports = { testEnhancedDownloader, testPublicPhotoUrls, testEventListeners, testDirectMethods };