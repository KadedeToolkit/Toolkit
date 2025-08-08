const FacebookDownloader = require('./facebook-downloader');
const path = require('path');
const fs = require('fs');

// Test Facebook Photo Download
async function testFacebookPhotoDownload() {
  console.log('=== Testing Facebook Photo Download ===\n');
  
  const downloader = new FacebookDownloader({
    downloadPath: path.join(__dirname, 'downloads')
  });
  
  // Test URL - using a simpler public Facebook photo URL
  const testUrls = [
    'https://www.facebook.com/photo/?fbid=122151191456619248&set=pb.61568577460888.-2207520000',
    'https://www.facebook.com/photo.php?fbid=122151191456619248&set=pb.61568577460888.-2207520000',
    'https://m.facebook.com/photo.php?fbid=122151191456619248&set=pb.61568577460888.-2207520000'
  ];
  
  for (const url of testUrls) {
    console.log(`\n--- Testing URL: ${url} ---`);
    
    try {
      // Test 1: Check if URL is supported
      console.log('1. Checking URL support...');
      const isSupported = downloader.isSupported(url);
      console.log(`   Supported: ${isSupported}`);
      
      if (!isSupported) {
        console.log('   ❌ URL not supported, skipping...');
        continue;
      }
      
      // Test 2: Get content type
      console.log('2. Getting content type...');
      const contentType = downloader.getContentType(url);
      console.log(`   Content Type: ${contentType}`);
      
      // Test 3: Check if it's a photo URL
      console.log('3. Checking if photo URL...');
      const isPhoto = downloader.isPhotoUrl(url);
      console.log(`   Is Photo: ${isPhoto}`);
      
      if (!isPhoto) {
        console.log('   ❌ Not detected as photo URL, skipping...');
        continue;
      }
      
      // Test 4: Extract photo info
      console.log('4. Extracting photo info...');
      try {
        const photoInfo = await downloader.getContentInfo(url);
        console.log('   ✅ Photo info extracted successfully:');
        console.log(`   - Type: ${photoInfo.type}`);
        console.log(`   - Title: ${photoInfo.title || 'N/A'}`);
        console.log(`   - Download URL: ${photoInfo.downloadUrl ? 'Available' : 'Not available'}`);
        console.log(`   - Format: ${photoInfo.format || 'N/A'}`);
        
        if (photoInfo.downloadUrl) {
          // Test 5: Download photo
          console.log('5. Downloading photo...');
          
          // Set up progress listener
          downloader.on('progress', (data) => {
            if (data.progress && data.progress.percent) {
              console.log(`   Progress: ${data.progress.percent.toFixed(1)}%`);
            }
          });
          
          const result = await downloader.downloadPhoto(url, {
            customFilename: `test_photo_${Date.now()}.jpg`
          });
          
          console.log('   ✅ Photo downloaded successfully!');
          console.log(`   - File path: ${result.filePath}`);
          
          // Check if file exists
          if (fs.existsSync(result.filePath)) {
            const stats = fs.statSync(result.filePath);
            console.log(`   - File size: ${(stats.size / 1024).toFixed(2)} KB`);
          }
          
        } else {
          console.log('   ❌ No download URL available');
        }
        
      } catch (infoError) {
        console.log(`   ❌ Failed to extract photo info: ${infoError.message}`);
      }
      
    } catch (error) {
      console.log(`   ❌ Test failed: ${error.message}`);
    }
  }
}

// Test Auto Download (detects content type automatically)
async function testAutoDownload() {
  console.log('\n\n=== Testing Auto Download ===\n');
  
  const downloader = new FacebookDownloader({
    downloadPath: path.join(__dirname, 'downloads')
  });
  
  const url = 'https://www.facebook.com/photo/?fbid=122151191456619248&set=pb.61568577460888.-2207520000';
  
  try {
    console.log(`Testing auto download for: ${url}`);
    
    const result = await downloader.downloadAuto(url, {
      customFilename: `auto_download_${Date.now()}`
    });
    
    console.log('✅ Auto download completed!');
    console.log(`File path: ${result.filePath || result.outputPath}`);
    
  } catch (error) {
    console.log(`❌ Auto download failed: ${error.message}`);
  }
}

// Test with different photo URL formats
async function testDifferentPhotoFormats() {
  console.log('\n\n=== Testing Different Photo URL Formats ===\n');
  
  const downloader = new FacebookDownloader({
    downloadPath: path.join(__dirname, 'downloads')
  });
  
  const photoUrls = [
    'https://www.facebook.com/photo/?fbid=122151191456619248&set=pb.61568577460888.-2207520000',
    'https://www.facebook.com/photo.php?fbid=122151191456619248',
    'https://m.facebook.com/photo.php?fbid=122151191456619248',
    'https://www.facebook.com/photo/?fbid=122151191456619248',
    'https://facebook.com/photo/?fbid=122151191456619248'
  ];
  
  for (const url of photoUrls) {
    console.log(`\nTesting: ${url}`);
    
    const isPhoto = downloader.isPhotoUrl(url);
    const isSupported = downloader.isSupported(url);
    const contentType = downloader.getContentType(url);
    
    console.log(`  - Is Photo: ${isPhoto}`);
    console.log(`  - Is Supported: ${isSupported}`);
    console.log(`  - Content Type: ${contentType}`);
  }
}

// Main test function
async function runTests() {
  try {
    // Create downloads directory if it doesn't exist
    const downloadsDir = path.join(__dirname, 'downloads');
    if (!fs.existsSync(downloadsDir)) {
      fs.mkdirSync(downloadsDir, { recursive: true });
      console.log(`Created downloads directory: ${downloadsDir}\n`);
    }
    
    await testDifferentPhotoFormats();
    await testFacebookPhotoDownload();
    await testAutoDownload();
    
    console.log('\n=== All tests completed ===');
    
  } catch (error) {
    console.error('Test suite failed:', error);
  }
}

// Run the tests
if (require.main === module) {
  runTests();
}

module.exports = {
  testFacebookPhotoDownload,
  testAutoDownload,
  testDifferentPhotoFormats,
  runTests
};