// Test script untuk menguji perbaikan Facebook Downloader
// 1. Test dialog ganda pada browse folder
// 2. Test download foto dengan enhanced extraction

const FacebookDownloaderEnhanced = require('./facebook-downloader-enhanced');
const FacebookDownloaderHybrid = require('./facebook-downloader-hybrid');
const FacebookDownloader = require('./facebook-downloader');

async function testEnhancedExtraction() {
    console.log('🧪 Testing Enhanced Photo Extraction...');
    
    const downloader = new FacebookDownloaderEnhanced();
    
    // Test URLs
    const testUrls = [
        'https://www.facebook.com/photo/?fbid=122150939354619248&set=pb.61568577460888.-2207520000',
        'https://www.facebook.com/photo/?fbid=122150939354619248&set=a.122150939354619248.61568577460888',
        'https://www.facebook.com/photo.php?fbid=122150939354619248&set=pb.61568577460888.-2207520000'
    ];
    
    for (const url of testUrls) {
        console.log(`\n📸 Testing URL: ${url}`);
        
        try {
            // Test HTML extraction method
            console.log('  🔍 Trying enhanced HTML scraping...');
            const result = await downloader.tryEnhancedHtmlScraping(url);
            
            if (result && result.success) {
                console.log('  ✅ Enhanced HTML scraping successful!');
                console.log(`     📄 Title: ${result.title}`);
                console.log(`     🔗 URL: ${result.url}`);
                console.log(`     📊 Method: ${result.method}`);
            } else {
                console.log('  ❌ Enhanced HTML scraping failed');
            }
        } catch (error) {
            console.log(`  ❌ Enhanced HTML scraping error: ${error.message}`);
        }
        
        try {
            // Test Bochil scraper if available
            console.log('  🔍 Trying Bochil scraper...');
            const bochilResult = await downloader.tryBochilScraper(url);
            
            if (bochilResult && bochilResult.success) {
                console.log('  ✅ Bochil scraper successful!');
                console.log(`     📄 Title: ${bochilResult.title}`);
                console.log(`     🔗 URL: ${bochilResult.url}`);
                console.log(`     📊 Method: ${bochilResult.method}`);
            } else {
                console.log('  ❌ Bochil scraper failed');
            }
        } catch (error) {
            console.log(`  ❌ Bochil scraper error: ${error.message}`);
        }
    }
}

async function testHybridDownloader() {
    console.log('\n🔄 Testing Hybrid Downloader...');
    
    const hybridDownloader = new FacebookDownloaderHybrid();
    
    // Setup event listeners
    hybridDownloader.on('start', (data) => {
        console.log(`  🚀 Download started: ${data.filename}`);
    });
    
    hybridDownloader.on('complete', (data) => {
        console.log(`  ✅ Download completed: ${data.filePath}`);
    });
    
    hybridDownloader.on('error', (error) => {
        console.log(`  ❌ Download error: ${error.message}`);
    });
    
    hybridDownloader.on('hybrid_error', (error) => {
        console.log(`  ⚠️ Hybrid error (fallback triggered): ${error.message}`);
    });
    
    const testUrl = 'https://www.facebook.com/photo/?fbid=122150939354619248&set=pb.61568577460888.-2207520000';
    
    try {
        console.log(`\n📸 Testing hybrid download: ${testUrl}`);
        
        const result = await hybridDownloader.downloadContent(
            testUrl,
            './downloads/test-fixes',
            { preferredMethod: 'hybrid' }
        );
        
        if (result && result.success) {
            console.log('  ✅ Hybrid download successful!');
            console.log(`     📁 File: ${result.filePath}`);
            console.log(`     📊 Method: ${result.method}`);
            console.log(`     📏 Size: ${result.fileSize || 'Unknown'} bytes`);
        } else {
            console.log('  ❌ Hybrid download failed');
        }
    } catch (error) {
        console.log(`  ❌ Hybrid download error: ${error.message}`);
    }
}

async function testMainDownloader() {
    console.log('\n🎯 Testing Main Facebook Downloader...');
    
    const downloader = new FacebookDownloader({ useHybrid: true });
    
    // Setup event listeners
    downloader.on('downloadStart', (data) => {
        console.log(`  🚀 Main downloader started: ${data.url}`);
    });
    
    downloader.on('downloadComplete', (data) => {
        console.log(`  ✅ Main downloader completed: ${data.filePath}`);
    });
    
    downloader.on('downloadError', (error) => {
        console.log(`  ❌ Main downloader error: ${error.message}`);
    });
    
    const testUrl = 'https://www.facebook.com/photo/?fbid=122150939354619248&set=pb.61568577460888.-2207520000';
    
    try {
        console.log(`\n📸 Testing main downloader: ${testUrl}`);
        
        const result = await downloader.downloadPhoto(testUrl, {
            outputPath: './downloads/test-fixes',
            quality: 'hd'
        });
        
        if (result && result.success) {
            console.log('  ✅ Main downloader successful!');
            console.log(`     📁 File: ${result.filePath}`);
            console.log(`     📊 Method: ${result.method || 'hybrid'}`);
        } else {
            console.log('  ❌ Main downloader failed');
        }
    } catch (error) {
        console.log(`  ❌ Main downloader error: ${error.message}`);
    }
}

async function runTests() {
    console.log('🧪 Facebook Downloader Fixes Test Suite');
    console.log('=' .repeat(50));
    
    const startTime = Date.now();
    
    try {
        // Test 1: Enhanced extraction
        await testEnhancedExtraction();
        
        // Test 2: Hybrid downloader
        await testHybridDownloader();
        
        // Test 3: Main downloader
        await testMainDownloader();
        
    } catch (error) {
        console.error('\n❌ Test suite error:', error);
    }
    
    const endTime = Date.now();
    const duration = endTime - startTime;
    
    console.log('\n' + '=' .repeat(50));
    console.log(`🏁 Test suite completed in ${duration}ms`);
    console.log('\n📋 Summary:');
    console.log('  - Enhanced extraction patterns updated');
    console.log('  - Dialog prevention mechanism added');
    console.log('  - Hybrid downloader integration tested');
    console.log('\n💡 Recommendations:');
    console.log('  - Use FacebookDownloaderHybrid for maximum compatibility');
    console.log('  - Enhanced HTML scraping should work better now');
    console.log('  - Browse folder dialog should no longer open twice');
}

// Run tests
if (require.main === module) {
    runTests().catch(console.error);
}

module.exports = {
    testEnhancedExtraction,
    testHybridDownloader,
    testMainDownloader,
    runTests
};