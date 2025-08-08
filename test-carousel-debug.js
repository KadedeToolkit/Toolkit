const FacebookPuppeteerDownloader = require('./modules/facebook-downloader/facebook-downloader-puppeteer');
const path = require('path');

async function testCarouselDebug() {
    const downloader = new FacebookPuppeteerDownloader();
    
    try {
        console.log('🚀 Starting carousel debug test...');
        await downloader.initialize();
        
        const testUrl = 'https://www.facebook.com/photo.php?fbid=3996450783951115&set=pb.100007586983052.-2207520000&type=3';
        const downloadPath = path.join(__dirname, 'test-downloads');
        
        console.log(`📥 Testing URL: ${testUrl}`);
        console.log(`📁 Download path: ${downloadPath}`);
        
        const result = await downloader.downloadPhoto(testUrl, downloadPath);
        
        console.log('\n=== TEST RESULTS ===');
        console.log('Success:', result.success);
        console.log('Is Carousel:', result.isCarousel);
        console.log('Media Count:', result.mediaCount);
        console.log('Files Downloaded:', result.files ? result.files.length : 0);
        
        if (result.files) {
            console.log('\n📁 Downloaded Files:');
            result.files.forEach((file, index) => {
                console.log(`  ${index + 1}. ${file.filename} (${(file.fileSize / 1024 / 1024).toFixed(2)} MB)`);
            });
        }
        
    } catch (error) {
        console.error('❌ Test failed:', error.message);
        console.error('Stack:', error.stack);
    } finally {
        await downloader.close();
        console.log('🔚 Test completed');
    }
}

// Run the test
testCarouselDebug().catch(console.error);