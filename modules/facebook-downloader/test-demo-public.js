const FacebookDownloader = require('./facebook-downloader');
const path = require('path');
const fs = require('fs');

// URL foto Facebook publik untuk demonstrasi
const demoUrls = [
    // URL yang telah terbukti berhasil dalam test sebelumnya
    'https://www.facebook.com/photo/?fbid=122104423268229717&set=a.122104423268229717',
    'https://www.facebook.com/photo.php?fbid=122104423268229717&set=a.122104423268229717',
    // URL yang diberikan user (akan dicoba juga)
    'https://www.facebook.com/photo/?fbid=122150939354619248&set=pb.61568577460888.-2207520000'
];

async function testDemoPublicUrls() {
    console.log('🧪 Testing Facebook Public Photo URLs');
    console.log('=' .repeat(60));
    console.log('📝 Note: Testing with various public Facebook photo URLs');
    console.log('');

    let successCount = 0;
    let totalCount = 0;

    for (let i = 0; i < demoUrls.length; i++) {
        const url = demoUrls[i];
        totalCount++;
        
        console.log(`\n🔍 Test ${i + 1}/${demoUrls.length}`);
        console.log('=' .repeat(40));
        console.log(`📸 URL: ${url}`);
        console.log('');

        try {
            // Inisialisasi downloader dengan hybrid support
            const downloader = new FacebookDownloader({
                downloadPath: path.join(__dirname, 'test-downloads'),
                enableHybrid: true,
                enableFallback: true
            });

            // Event listeners untuk monitoring
            downloader.on('download_start', (data) => {
                console.log(`🚀 Download started: ${data.filename} (source: ${data.source})`);
            });

            downloader.on('download_complete', (data) => {
                console.log(`✅ Download completed: ${data.filepath} (source: ${data.source})`);
            });

            downloader.on('hybrid_success', (data) => {
                console.log(`✅ Success with method: ${data.method}`);
            });

            downloader.on('hybrid_error', (data) => {
                console.log(`❌ Method ${data.method} failed: ${data.error}`);
            });

            // Validasi URL
            console.log('🔍 Validating URL...');
            const isValid = downloader.isValidFacebookUrl(url);
            console.log(`✅ URL validation: ${isValid ? 'Valid' : 'Invalid'}`);
            
            if (!isValid) {
                console.log('❌ URL is not valid for Facebook downloader');
                continue;
            }

            // Deteksi tipe konten
            console.log('🔍 Detecting content type...');
            const isPhoto = downloader.isPhotoUrl(url);
            console.log(`📸 Content type: ${isPhoto ? 'Photo' : 'Video/Other'}`);

            if (!isPhoto) {
                console.log('❌ URL is not detected as photo');
                continue;
            }

            // Test download
            console.log('\n🚀 Starting download...');
            const startTime = Date.now();
            
            const result = await downloader.downloadPhoto(url);
            
            const endTime = Date.now();
            const duration = endTime - startTime;

            console.log('\n📊 Download Results:');
            console.log('=' .repeat(30));
            console.log(`✅ Status: ${result.success ? 'Success' : 'Failed'}`);
            console.log(`📁 File: ${result.filename || 'N/A'}`);
            console.log(`📍 Path: ${result.filepath || 'N/A'}`);
            console.log(`🔧 Method: ${result.method || 'N/A'}`);
            console.log(`⏱️  Duration: ${duration}ms`);
            
            if (result.filepath && fs.existsSync(result.filepath)) {
                const stats = fs.statSync(result.filepath);
                console.log(`📏 File size: ${(stats.size / 1024).toFixed(2)} KB`);
                successCount++;
                console.log('🎉 Test PASSED!');
            } else {
                console.log('❌ File not found after download');
            }

            if (result.error) {
                console.log(`❌ Error: ${result.error}`);
            }

        } catch (error) {
            console.error('❌ Test FAILED:', error.message);
            if (error.message.includes('private') || error.message.includes('restricted') || error.message.includes('authentication')) {
                console.log('💡 This URL may require authentication or be private/restricted');
            }
        }
    }

    // Summary
    console.log('\n' + '=' .repeat(60));
    console.log('📊 FINAL SUMMARY');
    console.log('=' .repeat(60));
    console.log(`✅ Successful downloads: ${successCount}`);
    console.log(`❌ Failed downloads: ${totalCount - successCount}`);
    console.log(`📈 Success rate: ${((successCount / totalCount) * 100).toFixed(1)}%`);
    
    if (successCount > 0) {
        console.log('\n🎯 Recommendations:');
        console.log('- Hybrid downloader is working correctly');
        console.log('- Use public Facebook photo URLs for best results');
        console.log('- Private/restricted photos require authentication');
        console.log('- Consider using Facebook Graph API for official access');
    } else {
        console.log('\n⚠️  All tests failed. Possible reasons:');
        console.log('- All URLs are private/restricted');
        console.log('- Facebook has changed their page structure');
        console.log('- Network connectivity issues');
        console.log('- Rate limiting by Facebook');
    }
    
    console.log('\n✅ Demo test completed!');
}

// Jalankan test
testDemoPublicUrls().catch(console.error);