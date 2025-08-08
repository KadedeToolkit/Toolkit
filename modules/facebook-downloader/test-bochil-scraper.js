const { facebookdl } = require('@bochilteam/scraper-facebook');
const path = require('path');
const fs = require('fs');

async function testBochilScraper() {
    console.log('=== Testing @bochilteam/scraper-facebook ===\n');
    
    // Test URLs
    const testUrls = [
        'https://www.facebook.com/photo/?fbid=122104737268199648&set=a.122104737268199648',
        'https://www.facebook.com/photo.php?fbid=122104737268199648&set=a.122104737268199648',
        'https://fb.watch/9WktuN9j-z/', // Video example from docs
        'https://www.facebook.com/watch/?v=1234567890' // Generic video URL
    ];
    
    for (const url of testUrls) {
        console.log(`\n--- Testing URL: ${url} ---`);
        
        try {
            console.log('Attempting to extract content info...');
            const result = await facebookdl(url);
            
            console.log('✅ Success! Content info extracted:');
            console.log('Result structure:', {
                hasThumbnail: !!result.thumbnail,
                hasDuration: !!result.duration,
                videoQualities: result.video ? result.video.length : 0,
                audioQualities: result.audio ? result.audio.length : 0
            });
            
            if (result.thumbnail) {
                console.log('Thumbnail URL:', result.thumbnail);
            }
            
            if (result.video && result.video.length > 0) {
                console.log('Available video qualities:');
                result.video.forEach((video, index) => {
                    console.log(`  ${index + 1}. ${video.quality}`);
                });
                
                // Test download function
                console.log('\nTesting download function...');
                const firstVideo = result.video[0];
                if (typeof firstVideo.download === 'function') {
                    console.log('✅ Download function is available');
                    
                    // Try to get download info without actually downloading
                    try {
                        console.log('Getting download stream info...');
                        // Note: We're not actually downloading to avoid large files
                        console.log('Download function type:', typeof firstVideo.download);
                    } catch (downloadError) {
                        console.log('❌ Download test failed:', downloadError.message);
                    }
                } else {
                    console.log('❌ Download function not available');
                }
            }
            
            if (result.audio && result.audio.length > 0) {
                console.log('Available audio qualities:');
                result.audio.forEach((audio, index) => {
                    console.log(`  ${index + 1}. ${audio.quality}`);
                });
            }
            
        } catch (error) {
            console.log('❌ Failed to extract content info:');
            console.log('Error:', error.message);
            
            if (error.message.includes('private') || error.message.includes('restricted')) {
                console.log('💡 This might be a private or restricted content');
            }
            
            if (error.message.includes('not found') || error.message.includes('404')) {
                console.log('💡 Content might not exist or URL is invalid');
            }
        }
        
        console.log('\n' + '='.repeat(50));
    }
}

async function testPhotoSpecific() {
    console.log('\n\n=== Testing Photo-Specific URLs ===\n');
    
    const photoUrls = [
        'https://www.facebook.com/photo/?fbid=122104737268199648',
        'https://www.facebook.com/photo.php?fbid=122104737268199648',
        'https://www.facebook.com/photo/?fbid=122104737268199648&set=pcb.122104737268199648'
    ];
    
    for (const url of photoUrls) {
        console.log(`\n--- Testing Photo URL: ${url} ---`);
        
        try {
            const result = await facebookdl(url);
            
            console.log('✅ Photo extraction successful!');
            
            if (result.thumbnail) {
                console.log('Photo URL found:', result.thumbnail);
                
                // Check if it's a high-quality image
                if (result.thumbnail.includes('_o.') || result.thumbnail.includes('_s2048x2048')) {
                    console.log('✅ High-quality image detected');
                } else {
                    console.log('ℹ️ Standard quality image');
                }
            } else {
                console.log('❌ No photo URL found in result');
            }
            
        } catch (error) {
            console.log('❌ Photo extraction failed:', error.message);
        }
    }
}

async function main() {
    try {
        await testBochilScraper();
        await testPhotoSpecific();
        
        console.log('\n\n=== Summary ===');
        console.log('✅ @bochilteam/scraper-facebook testing completed');
        console.log('💡 This package seems to focus more on video content');
        console.log('💡 For photos, it might return thumbnail URLs');
        console.log('💡 Consider integrating this with existing facebook-downloader.js');
        
    } catch (error) {
        console.error('❌ Test failed:', error);
    }
}

if (require.main === module) {
    main();
}

module.exports = { testBochilScraper, testPhotoSpecific };