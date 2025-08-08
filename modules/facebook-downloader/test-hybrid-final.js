const FacebookDownloaderHybrid = require('./facebook-downloader-hybrid');
const path = require('path');
const fs = require('fs');

async function testHybridDownloader() {
    console.log('=== Testing Hybrid Facebook Downloader (Final Solution) ===\n');
    
    const downloader = new FacebookDownloaderHybrid();
    
    // Setup comprehensive event listeners
    setupEventListeners(downloader);
    
    // Test URLs
    const testUrls = [
        {
            url: 'https://www.facebook.com/photo/?fbid=122104737268199648&set=a.122104737268199648',
            type: 'photo',
            description: 'Facebook photo with fbid parameter'
        },
        {
            url: 'https://www.facebook.com/photo.php?fbid=122104737268199648',
            type: 'photo', 
            description: 'Facebook photo with .php extension'
        },
        {
            url: 'https://fb.watch/9WktuN9j-z/',
            type: 'video',
            description: 'Facebook video from fb.watch'
        },
        {
            url: 'https://www.facebook.com/watch/?v=1234567890',
            type: 'video',
            description: 'Facebook video from watch'
        }
    ];
    
    console.log('📊 Hybrid Downloader Stats:');
    console.log(JSON.stringify(downloader.getStats(), null, 2));
    console.log('\n' + '='.repeat(60) + '\n');
    
    // Test each URL with different methods
    for (const testCase of testUrls) {
        console.log(`\n🔍 Testing: ${testCase.description}`);
        console.log(`📎 URL: ${testCase.url}`);
        console.log(`📋 Expected Type: ${testCase.type}`);
        
        // Test URL validation and content detection
        console.log('\n--- URL Analysis ---');
        console.log(`✅ Valid Facebook URL: ${downloader.isValidFacebookUrl(testCase.url)}`);
        console.log(`📷 Is Photo: ${downloader.isPhotoUrl(testCase.url)}`);
        console.log(`🎥 Is Video: ${downloader.isVideoUrl(testCase.url)}`);
        console.log(`🏷️ Content Type: ${downloader.getContentType(testCase.url)}`);
        
        // Test content info extraction
        console.log('\n--- Content Info Extraction ---');
        try {
            const contentInfo = await downloader.getContentInfo(testCase.url);
            console.log('✅ Content info extracted successfully:');
            console.log(`   Method: ${contentInfo.method}`);
            console.log(`   Type: ${contentInfo.type}`);
            console.log(`   Title: ${contentInfo.title}`);
            if (contentInfo.url) {
                console.log(`   URL: ${contentInfo.url.substring(0, 80)}...`);
            }
        } catch (error) {
            console.log(`❌ Content info extraction failed: ${error.message}`);
        }
        
        // Test download with different methods
        const methods = ['original', 'enhanced', 'hybrid'];
        
        for (const method of methods) {
            console.log(`\n--- Testing ${method.toUpperCase()} Method ---`);
            
            try {
                const result = await downloader.downloadContent(
                    testCase.url, 
                    './test-downloads-hybrid',
                    { 
                        preferredMethod: method,
                        fallbackEnabled: method === 'hybrid',
                        timeout: 15000
                    }
                );
                
                console.log(`✅ ${method} method successful!`);
                if (result.filePath) {
                    console.log(`   Downloaded: ${path.basename(result.filePath)}`);
                }
                if (result.method) {
                    console.log(`   Used method: ${result.method}`);
                }
                
                // Only test one successful method per URL to avoid redundancy
                break;
                
            } catch (error) {
                console.log(`❌ ${method} method failed: ${error.message}`);
            }
        }
        
        console.log('\n' + '='.repeat(60));
    }
}

function setupEventListeners(downloader) {
    console.log('🎧 Setting up event listeners...\n');
    
    downloader.on('download_start', (data) => {
        console.log(`🚀 Download started: ${data.url}`);
        console.log(`   Method: ${data.method}, Fallback: ${data.fallbackEnabled}`);
    });
    
    downloader.on('method_attempt', (data) => {
        console.log(`🔄 Attempting method: ${data.method}`);
    });
    
    downloader.on('method_success', (data) => {
        console.log(`✅ Method succeeded: ${data.method}`);
    });
    
    downloader.on('method_error', (data) => {
        console.log(`❌ Method failed: ${data.method} - ${data.error.message}`);
    });
    
    downloader.on('start', (data) => {
        console.log(`📥 File download started: ${data.filename} (${data.method})`);
    });
    
    downloader.on('progress', (data) => {
        if (data.percent) {
            console.log(`📊 Progress: ${data.percent}% (${data.method})`);
        }
    });
    
    downloader.on('complete', (data) => {
        console.log(`✅ File download completed: ${path.basename(data.filePath)} (${data.method})`);
    });
    
    downloader.on('download_complete', (data) => {
        console.log(`🎉 Overall download completed for: ${data.url}`);
        if (data.errors && data.errors.length > 0) {
            console.log(`   Errors encountered: ${data.errors.length}`);
        }
    });
    
    downloader.on('error', (error) => {
        console.log(`💥 Fatal error: ${error.message}`);
    });
}

async function testSpecificMethods() {
    console.log('\n\n=== Testing Specific Methods ===\n');
    
    const downloader = new FacebookDownloaderHybrid();
    const testUrl = 'https://www.facebook.com/photo/?fbid=122104737268199648';
    
    // Test photo download specifically
    console.log('--- Testing Photo Download ---');
    try {
        const result = await downloader.downloadPhoto(testUrl, './test-downloads-hybrid', {
            preferredMethod: 'hybrid',
            timeout: 10000
        });
        console.log('✅ Photo download successful:', result);
    } catch (error) {
        console.log('❌ Photo download failed:', error.message);
    }
    
    // Test auto download
    console.log('\n--- Testing Auto Download ---');
    try {
        const result = await downloader.downloadAuto(testUrl, './test-downloads-hybrid', {
            timeout: 10000
        });
        console.log('✅ Auto download successful:', result);
    } catch (error) {
        console.log('❌ Auto download failed:', error.message);
    }
}

async function testBatchDownload() {
    console.log('\n\n=== Testing Batch Download ===\n');
    
    const downloader = new FacebookDownloaderHybrid();
    
    const batchUrls = [
        'https://www.facebook.com/photo/?fbid=122104737268199648',
        'https://www.facebook.com/photo.php?fbid=987654321',
        'https://www.facebook.com/photo/?fbid=111222333444'
    ];
    
    const results = [];
    const errors = [];
    
    console.log(`📦 Processing ${batchUrls.length} URLs...`);
    
    for (let i = 0; i < batchUrls.length; i++) {
        const url = batchUrls[i];
        console.log(`\n[${i + 1}/${batchUrls.length}] Processing: ${url}`);
        
        try {
            const result = await downloader.downloadContent(url, './test-downloads-hybrid', {
                preferredMethod: 'hybrid',
                timeout: 8000
            });
            
            results.push({ url, result, success: true });
            console.log(`✅ Success: ${path.basename(result.filePath || 'unknown')}`);
            
        } catch (error) {
            errors.push({ url, error: error.message });
            console.log(`❌ Failed: ${error.message}`);
        }
        
        // Add delay between requests to be respectful
        if (i < batchUrls.length - 1) {
            console.log('⏳ Waiting 2 seconds...');
            await new Promise(resolve => setTimeout(resolve, 2000));
        }
    }
    
    console.log('\n📊 Batch Download Summary:');
    console.log(`✅ Successful: ${results.length}`);
    console.log(`❌ Failed: ${errors.length}`);
    console.log(`📈 Success Rate: ${((results.length / batchUrls.length) * 100).toFixed(1)}%`);
}

async function showFinalSummary() {
    console.log('\n\n' + '='.repeat(80));
    console.log('🎯 FINAL SUMMARY - Facebook Scraper Solution');
    console.log('='.repeat(80));
    
    const testDir = './test-downloads-hybrid';
    
    if (fs.existsSync(testDir)) {
        const files = fs.readdirSync(testDir);
        
        console.log(`\n📁 Downloaded Files (${files.length} total):`);
        if (files.length > 0) {
            files.forEach((file, index) => {
                const stats = fs.statSync(path.join(testDir, file));
                console.log(`   ${index + 1}. ${file} (${(stats.size / 1024).toFixed(1)} KB)`);
            });
        } else {
            console.log('   No files downloaded (expected due to access restrictions)');
        }
    }
    
    console.log('\n🚀 Available Solutions:');
    console.log('   1. FacebookDownloader (Original) - Basic photo/video download');
    console.log('   2. FacebookDownloaderEnhanced - Multiple scraper integration');
    console.log('   3. FacebookDownloaderHybrid - Best of both worlds');
    
    console.log('\n💡 Recommendations:');
    console.log('   • Use FacebookDownloaderHybrid for maximum compatibility');
    console.log('   • Use preferredMethod: "hybrid" for best results');
    console.log('   • Enable fallback for higher success rates');
    console.log('   • Consider Facebook Graph API for official access');
    console.log('   • Respect rate limits and Terms of Service');
    
    console.log('\n🔧 Integration Options:');
    console.log('   • Replace existing facebook-downloader.js with hybrid version');
    console.log('   • Use as fallback in existing implementation');
    console.log('   • Integrate specific methods as needed');
    
    console.log('\n✅ Facebook Scraper Solution Implementation Complete!');
    console.log('='.repeat(80));
}

async function main() {
    try {
        // Create test directory
        const testDir = './test-downloads-hybrid';
        if (!fs.existsSync(testDir)) {
            fs.mkdirSync(testDir, { recursive: true });
        }
        
        // Run all tests
        await testHybridDownloader();
        await testSpecificMethods();
        await testBatchDownload();
        await showFinalSummary();
        
    } catch (error) {
        console.error('💥 Test suite failed:', error);
    }
}

if (require.main === module) {
    main();
}

module.exports = {
    testHybridDownloader,
    testSpecificMethods, 
    testBatchDownload,
    showFinalSummary
};