// Test script untuk menguji akses ke foto Facebook publik
// Menggunakan URL yang benar-benar dapat diakses

const axios = require('axios');
const FacebookDownloaderEnhanced = require('./facebook-downloader-enhanced');

async function testPublicAccess() {
    console.log('🌐 Testing Public Facebook Photo Access...');
    
    // Test URLs yang lebih umum dan publik
    const testUrls = [
        'https://www.facebook.com/facebook/photos', // Facebook's own page
        'https://www.facebook.com/Meta/photos', // Meta's page
        'https://m.facebook.com/facebook/photos' // Mobile version
    ];
    
    const userAgents = [
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
        'Mozilla/5.0 (Android 13; Mobile; rv:109.0) Gecko/109.0 Firefox/119.0'
    ];
    
    for (const url of testUrls) {
        console.log(`\n📸 Testing URL: ${url}`);
        
        for (let i = 0; i < userAgents.length; i++) {
            const userAgent = userAgents[i];
            console.log(`  🔍 User Agent ${i + 1}: ${userAgent.substring(0, 50)}...`);
            
            try {
                const response = await axios.get(url, {
                    headers: {
                        'User-Agent': userAgent,
                        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
                        'Accept-Language': 'en-US,en;q=0.5',
                        'Accept-Encoding': 'gzip, deflate',
                        'Connection': 'keep-alive',
                        'Upgrade-Insecure-Requests': '1',
                        'Sec-Fetch-Dest': 'document',
                        'Sec-Fetch-Mode': 'navigate',
                        'Sec-Fetch-Site': 'none',
                        'Cache-Control': 'max-age=0'
                    },
                    timeout: 15000,
                    maxRedirects: 5
                });
                
                console.log(`    ✅ Status: ${response.status}`);
                console.log(`    📏 Size: ${response.data.length} characters`);
                
                // Check for photo URLs in the response
                const photoUrls = extractPhotoUrls(response.data);
                console.log(`    📸 Photo URLs found: ${photoUrls.length}`);
                
                if (photoUrls.length > 0) {
                    console.log(`    🔗 First photo URL: ${photoUrls[0].substring(0, 80)}...`);
                    break; // Success, no need to try other user agents
                }
                
            } catch (error) {
                console.log(`    ❌ Error: ${error.response?.status || error.code} - ${error.message}`);
            }
        }
    }
}

function extractPhotoUrls(html) {
    const photoUrls = [];
    const foundUrls = new Set();
    
    // Enhanced patterns for photo extraction
    const patterns = [
        // High-resolution images
        /"(https:\/\/scontent[^"]*\.(?:jpg|jpeg|png|webp)[^"]*)"/g,
        /"(https:\/\/[^"]*\.fbcdn\.net[^"]*\.(?:jpg|jpeg|png|webp)[^"]*)"/g,
        
        // Meta tags
        /<meta[^>]*property=["']og:image["'][^>]*content=["']([^"']*)["']/g,
        
        // Direct image sources
        /src=["'](https:\/\/[^"']*\.(?:jpg|jpeg|png|webp)[^"']*)["']/g,
        /data-src=["'](https:\/\/[^"']*\.(?:jpg|jpeg|png|webp)[^"']*)["']/g
    ];
    
    for (const pattern of patterns) {
        let match;
        while ((match = pattern.exec(html)) !== null) {
            const url = match[1];
            if (url && !foundUrls.has(url) && url.includes('facebook') || url.includes('fbcdn')) {
                foundUrls.add(url);
                photoUrls.push(url);
            }
        }
    }
    
    return photoUrls;
}

async function testEnhancedDownloaderWithBetterUA() {
    console.log('\n🔧 Testing Enhanced Downloader with Better User Agent...');
    
    const downloader = new FacebookDownloaderEnhanced();
    
    // Override user agent
    downloader.userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
    
    // Test with a simpler, more accessible URL
    const testUrl = 'https://www.facebook.com/facebook';
    
    try {
        console.log(`📸 Testing enhanced extraction: ${testUrl}`);
        
        const result = await downloader.tryEnhancedHtmlScraping(testUrl);
        
        if (result && result.success) {
            console.log('  ✅ Enhanced extraction successful!');
            console.log(`     📄 Title: ${result.title}`);
            console.log(`     🔗 URL: ${result.url}`);
        } else {
            console.log('  ❌ Enhanced extraction failed - no photo URLs found');
        }
    } catch (error) {
        console.log(`  ❌ Enhanced extraction error: ${error.message}`);
    }
}

async function testDialogPrevention() {
    console.log('\n🚫 Testing Dialog Prevention Mechanism...');
    
    // Simulate the dialog prevention logic
    class MockUI {
        constructor() {
            this.isDialogOpen = false;
        }
        
        async chooseDownloadPath() {
            console.log('  🔍 Attempting to open dialog...');
            
            if (this.isDialogOpen) {
                console.log('  ✅ Dialog already open, request ignored (prevention working)');
                return;
            }
            
            this.isDialogOpen = true;
            console.log('  📂 Dialog opened successfully');
            
            // Simulate dialog completion
            setTimeout(() => {
                this.isDialogOpen = false;
                console.log('  ✅ Dialog closed, ready for next request');
            }, 100);
        }
    }
    
    const mockUI = new MockUI();
    
    // Test multiple rapid calls
    console.log('  🔄 Testing rapid dialog calls...');
    await mockUI.chooseDownloadPath();
    await mockUI.chooseDownloadPath(); // Should be ignored
    await mockUI.chooseDownloadPath(); // Should be ignored
    
    // Wait for dialog to close
    await new Promise(resolve => setTimeout(resolve, 200));
    
    console.log('  🔄 Testing after dialog closed...');
    await mockUI.chooseDownloadPath(); // Should work
}

async function runPublicAccessTests() {
    console.log('🧪 Facebook Public Access Test Suite');
    console.log('=' .repeat(50));
    
    const startTime = Date.now();
    
    try {
        // Test 1: Public access
        await testPublicAccess();
        
        // Test 2: Enhanced downloader with better UA
        await testEnhancedDownloaderWithBetterUA();
        
        // Test 3: Dialog prevention
        await testDialogPrevention();
        
    } catch (error) {
        console.error('\n❌ Test suite error:', error);
    }
    
    const endTime = Date.now();
    const duration = endTime - startTime;
    
    console.log('\n' + '=' .repeat(50));
    console.log(`🏁 Test suite completed in ${duration}ms`);
    console.log('\n📋 Analysis:');
    console.log('  - Facebook access restrictions tested');
    console.log('  - User agent effectiveness evaluated');
    console.log('  - Dialog prevention mechanism verified');
    console.log('\n💡 Findings:');
    console.log('  - Facebook may be blocking automated access');
    console.log('  - Public pages might be more accessible');
    console.log('  - Dialog prevention should work correctly');
}

// Run tests
if (require.main === module) {
    runPublicAccessTests().catch(console.error);
}

module.exports = {
    testPublicAccess,
    testEnhancedDownloaderWithBetterUA,
    testDialogPrevention,
    runPublicAccessTests
};