const FacebookDownloader = require('./facebook-downloader');
const path = require('path');
const fs = require('fs');

// URL foto Facebook publik yang diberikan user
const publicPhotoUrl = 'https://www.facebook.com/photo/?fbid=122150939354619248&set=pb.61568577460888.-2207520000';

async function testPublicUrl() {
    console.log('🧪 Testing Facebook Public Photo URL');
    console.log('=' .repeat(60));
    console.log(`📸 URL: ${publicPhotoUrl}`);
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
        const isValid = downloader.isValidFacebookUrl(publicPhotoUrl);
        console.log(`✅ URL validation: ${isValid ? 'Valid' : 'Invalid'}`);
        
        if (!isValid) {
            console.log('❌ URL is not valid for Facebook downloader');
            return;
        }

        // Deteksi tipe konten
        console.log('🔍 Detecting content type...');
        const isPhoto = downloader.isPhotoUrl(publicPhotoUrl);
        console.log(`📸 Content type: ${isPhoto ? 'Photo' : 'Video/Other'}`);

        // Test download
        console.log('\n🚀 Starting download...');
        const startTime = Date.now();
        
        const result = await downloader.downloadPhoto(publicPhotoUrl);
        
        const endTime = Date.now();
        const duration = endTime - startTime;

        console.log('\n📊 Download Results:');
        console.log('=' .repeat(40));
        console.log(`✅ Status: ${result.success ? 'Success' : 'Failed'}`);
        console.log(`📁 File: ${result.filename || 'N/A'}`);
        console.log(`📍 Path: ${result.filepath || 'N/A'}`);
        console.log(`🔧 Method: ${result.method || 'N/A'}`);
        console.log(`⏱️  Duration: ${duration}ms`);
        
        if (result.filepath && fs.existsSync(result.filepath)) {
            const stats = fs.statSync(result.filepath);
            console.log(`📏 File size: ${(stats.size / 1024).toFixed(2)} KB`);
        }

        if (result.error) {
            console.log(`❌ Error: ${result.error}`);
        }

        console.log('\n🎯 Test completed!');
        
    } catch (error) {
        console.error('❌ Test failed:', error.message);
        console.error('Stack trace:', error.stack);
    }
}

// Jalankan test
testPublicUrl().catch(console.error);