// Test script untuk menguji download foto Facebook
// Testing with a simpler Facebook photo URL format

const FacebookDownloader = require('./modules/facebook-downloader/facebook-downloader.js');
const path = require('path');
const fs = require('fs');

async function testFacebookPhotoDownload() {
    console.log('=== Test Facebook Photo Download ===');
    
    // Test dengan beberapa format URL foto Facebook
    const testUrls = [
        'https://www.facebook.com/photo/?fbid=122151191456619248&set=pb.61568577460888.-2207520000',
        // Tambahkan URL foto Facebook publik lainnya jika diperlukan
    ];
    
    for (const testUrl of testUrls) {
        console.log('\n' + '='.repeat(60));
        console.log('Testing URL:', testUrl);
        console.log('='.repeat(60));
        
        try {
            const downloader = new FacebookDownloader();
            
            // Test deteksi URL foto
            console.log('\n1. Testing photo URL detection...');
            const isPhoto = downloader.isPhotoUrl(testUrl);
            console.log('Is photo URL:', isPhoto ? '✅ Yes' : '❌ No');
            
            if (!isPhoto) {
                console.log('⚠️  URL not detected as photo, skipping...');
                continue;
            }
            
            // Test ekstraksi photo ID
            console.log('\n2. Testing photo ID extraction...');
            const photoId = downloader.extractPhotoId(testUrl);
            console.log('Photo ID:', photoId || 'Not found');
            
            // Test ekstraksi informasi foto
            console.log('\n3. Testing photo info extraction...');
            const photoInfo = await downloader.extractVideoInfo(testUrl);
            console.log('Photo info result:', {
                success: !!photoInfo,
                type: photoInfo?.type,
                id: photoInfo?.id,
                title: photoInfo?.title,
                downloadUrl: photoInfo?.downloadUrl ? 'Found' : 'Not found'
            });
            
            if (photoInfo && photoInfo.downloadUrl) {
                console.log('✅ Photo info extraction successful');
                console.log('- Type:', photoInfo.type);
                console.log('- Title:', photoInfo.title);
                console.log('- Download URL found:', photoInfo.downloadUrl.substring(0, 100) + '...');
                
                // Test download
                console.log('\n4. Testing photo download...');
                const downloadPath = path.join(__dirname, 'downloads', 'test');
                
                // Pastikan folder ada
                if (!fs.existsSync(downloadPath)) {
                    fs.mkdirSync(downloadPath, { recursive: true });
                }
                
                const downloadResult = await downloader.downloadFile(
                    photoInfo.downloadUrl,
                    path.join(downloadPath, `facebook_test_photo_${photoId || Date.now()}.jpg`)
                );
                
                console.log('Download result:', {
                    success: downloadResult.success,
                    filePath: downloadResult.filePath,
                    fileSize: downloadResult.fileSize
                });
                
                if (downloadResult.success) {
                    console.log('✅ Photo download successful');
                    console.log('- File path:', downloadResult.filePath);
                    console.log('- File size:', downloadResult.fileSize, 'bytes');
                } else {
                    console.log('❌ Photo download failed:', downloadResult.error);
                }
            } else {
                console.log('❌ Photo info extraction failed - no download URL found');
            }
            
        } catch (error) {
            console.error('❌ Test failed with error:', error.message);
            
            // Tampilkan informasi debug tambahan
            if (error.message.includes('private') || error.message.includes('authentication')) {
                console.log('\n💡 Tips:');
                console.log('- Pastikan foto Facebook bersifat publik');
                console.log('- Coba dengan URL foto dari halaman Facebook publik');
                console.log('- Beberapa foto mungkin memerlukan login Facebook');
            }
        }
    }
}

// Test tambahan untuk memeriksa pattern URL
function testUrlPatterns() {
    console.log('\n' + '='.repeat(60));
    console.log('Testing URL Pattern Detection');
    console.log('='.repeat(60));
    
    const downloader = new FacebookDownloader();
    const testUrls = [
        'https://www.facebook.com/photo/?fbid=122151191456619248&set=pb.61568577460888.-2207520000',
        'https://www.facebook.com/photo.php?fbid=123456789',
        'https://www.facebook.com/photos/123456789',
        'https://www.facebook.com/watch?v=123456789', // video URL
        'https://www.facebook.com/videos/123456789'   // video URL
    ];
    
    testUrls.forEach(url => {
        const isPhoto = downloader.isPhotoUrl(url);
        const isValid = downloader.isValidFacebookUrl(url);
        console.log(`${url}`);
        console.log(`  - Valid FB URL: ${isValid ? '✅' : '❌'}`);
        console.log(`  - Photo URL: ${isPhoto ? '✅' : '❌'}`);
        console.log('');
    });
}

// Jalankan test
async function runAllTests() {
    try {
        await testFacebookPhotoDownload();
        testUrlPatterns();
        console.log('\n=== All Tests Completed ===');
    } catch (error) {
        console.error('Test suite error:', error);
    }
}

runAllTests();