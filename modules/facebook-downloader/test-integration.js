const FacebookDownloader = require('./facebook-downloader');
const path = require('path');
const fs = require('fs');

// Test URLs - including the specific failing URL from user
const testUrls = [
    'https://www.facebook.com/photo/?fbid=122150939354619248&set=pb.61568577460888.-2207520000', // The failing URL from user log
    'https://www.facebook.com/facebook/photos/a.376995711728/10158832963716729/', // Facebook page photo
    'https://www.facebook.com/watch/?v=1234567890' // Video URL
];

async function testIntegration() {
    console.log('🧪 Testing Facebook Downloader Integration with Puppeteer');
    console.log('🎯 Focus: Testing the specific failing URL from user log\n');
    
    const downloadPath = path.join(__dirname, 'test-downloads');
    
    // Ensure download directory exists
    if (!fs.existsSync(downloadPath)) {
        fs.mkdirSync(downloadPath, { recursive: true });
    }
    
    // Check if Puppeteer dependencies are available
    let puppeteerAvailable = false;
    try {
        require('puppeteer');
        require('puppeteer-extra');
        require('puppeteer-extra-plugin-stealth');
        puppeteerAvailable = true;
        console.log('✅ Puppeteer dependencies available\n');
    } catch (error) {
        console.log('❌ Puppeteer dependencies missing:', error.message);
        console.log('💡 Run: npm install puppeteer puppeteer-extra puppeteer-extra-plugin-stealth\n');
    }
    
    // Test 1: Initialize with hybrid support
    console.log('\n📋 Test 1: Initialize with Hybrid Support');
    const downloader = new FacebookDownloader({
        useHybrid: true,
        fallbackEnabled: true,
        downloadPath: './test-downloads'
    });
    
    // Setup event listeners
    downloader.on('start', (data) => {
        console.log(`🚀 Download started: ${data.filename || data.url} (source: ${data.source || 'original'})`);
    });
    
    downloader.on('progress', (data) => {
        console.log(`📊 Progress: ${data.progress || 'N/A'}% (source: ${data.source || 'original'})`);
    });
    
    downloader.on('complete', (data) => {
        console.log(`✅ Download completed: ${data.filePath || data.filename} (source: ${data.source || 'original'})`);
    });
    
    downloader.on('error', (error) => {
        console.log(`❌ Download error: ${error.message}`);
    });
    
    downloader.on('hybrid_error', (error) => {
        console.log(`⚠️ Hybrid error (fallback will be used): ${error.message}`);
    });
    
    // Test 2: URL validation and detection
    console.log('\n📋 Test 2: URL Validation and Detection');
    for (const [name, url] of Object.entries(testUrls)) {
        console.log(`\n🔍 Testing ${name}: ${url}`);
        console.log(`  Valid Facebook URL: ${downloader.isValidFacebookUrl(url)}`);
        console.log(`  Is Photo URL: ${downloader.isPhotoUrl(url)}`);
        console.log(`  Content Type: ${downloader.getContentType(url)}`);
    }
    
    // Test 3: Download with hybrid support
    console.log('\n📋 Test 3: Download with Hybrid Support');
    
    // Test photo download
    console.log('\n🖼️ Testing Photo Download (Hybrid)');
    try {
        const result = await downloader.downloadPhoto(testUrls.photo1, './test-downloads', {
            useHybrid: true
        });
        console.log('✅ Photo download successful:', result.filePath);
    } catch (error) {
        console.log('❌ Photo download failed:', error.message);
    }
    
    // Test auto download
    console.log('\n🤖 Testing Auto Download (Hybrid)');
    try {
        const result = await downloader.downloadAuto(testUrls.photo2, {
            useHybrid: true
        });
        console.log('✅ Auto download successful:', result.filePath);
    } catch (error) {
        console.log('❌ Auto download failed:', error.message);
    }
    
    // Test 4: Fallback behavior
    console.log('\n📋 Test 4: Fallback Behavior');
    
    // Test with hybrid disabled
    console.log('\n🔄 Testing with Hybrid Disabled');
    try {
        const result = await downloader.downloadPhoto(testUrls.photo1, './test-downloads', {
            useHybrid: false
        });
        console.log('✅ Original method successful:', result.filePath);
    } catch (error) {
        console.log('❌ Original method failed:', error.message);
    }
    
    // Test 5: Batch download
    console.log('\n📋 Test 5: Batch Download');
    const batchUrls = [testUrls.photo1, testUrls.photo2];
    let successCount = 0;
    let failCount = 0;
    
    for (let i = 0; i < batchUrls.length; i++) {
        const url = batchUrls[i];
        console.log(`\n📦 Batch ${i + 1}/${batchUrls.length}: ${url}`);
        
        try {
            const result = await downloader.downloadAuto(url, {
                useHybrid: true
            });
            console.log(`✅ Batch ${i + 1} successful: ${result.filePath}`);
            successCount++;
        } catch (error) {
            console.log(`❌ Batch ${i + 1} failed: ${error.message}`);
            failCount++;
        }
    }
    
    // Test 6: Performance comparison
    console.log('\n📋 Test 6: Performance Comparison');
    
    const testUrl = testUrls.photo1;
    
    // Test hybrid method
    console.log('\n⚡ Testing Hybrid Method Performance');
    const hybridStart = Date.now();
    try {
        await downloader.downloadPhoto(testUrl, './test-downloads', {
            useHybrid: true
        });
        const hybridTime = Date.now() - hybridStart;
        console.log(`✅ Hybrid method completed in ${hybridTime}ms`);
    } catch (error) {
        console.log(`❌ Hybrid method failed: ${error.message}`);
    }
    
    // Test original method
    console.log('\n🔧 Testing Original Method Performance');
    const originalStart = Date.now();
    try {
        await downloader.downloadPhoto(testUrl, './test-downloads', {
            useHybrid: false
        });
        const originalTime = Date.now() - originalStart;
        console.log(`✅ Original method completed in ${originalTime}ms`);
    } catch (error) {
        console.log(`❌ Original method failed: ${error.message}`);
    }
    
    // Final summary
    console.log('\n' + '=' .repeat(60));
    console.log('📊 Integration Test Summary');
    console.log('=' .repeat(60));
    console.log(`✅ Successful downloads: ${successCount}`);
    console.log(`❌ Failed downloads: ${failCount}`);
    console.log(`📈 Success rate: ${((successCount / (successCount + failCount)) * 100).toFixed(1)}%`);
    
    if (downloader.hybridDownloader) {
        console.log('🚀 Hybrid downloader: Available and integrated');
    } else {
        console.log('⚠️ Hybrid downloader: Not available');
    }
    
    console.log('\n🎯 Recommendations:');
    console.log('- Use hybrid downloader for maximum compatibility');
    console.log('- Enable fallback for better reliability');
    console.log('- Monitor hybrid_error events for debugging');
    console.log('- Consider Facebook Graph API for official access');
    
    console.log('\n✅ Integration test completed!');
}

// Run the test
if (require.main === module) {
    testIntegration().catch(console.error);
}

module.exports = { testIntegration };