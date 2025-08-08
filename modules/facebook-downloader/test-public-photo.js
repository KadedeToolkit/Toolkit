const FacebookDownloader = require('./facebook-downloader');
const path = require('path');
const fs = require('fs');

// Test with more accessible Facebook photo URLs
async function testPublicFacebookPhoto() {
  console.log('=== Testing Public Facebook Photo Download ===\n');
  
  const downloader = new FacebookDownloader({
    downloadPath: path.join(__dirname, 'downloads')
  });
  
  // Try different types of Facebook URLs that might be more accessible
  const testUrls = [
    // Try a different format - Facebook page photo
    'https://www.facebook.com/photo.php?fbid=10150146071791729&set=a.10150146071786729.343665.6815841728&type=3',
    // Try another format
    'https://www.facebook.com/photo/?fbid=10150146071791729&set=a.10150146071786729.343665.6815841728',
    // Try mobile version
    'https://m.facebook.com/photo.php?fbid=10150146071791729&set=a.10150146071786729.343665.6815841728'
  ];
  
  for (const url of testUrls) {
    console.log(`\n--- Testing URL: ${url} ---`);
    
    try {
      // Test URL detection
      console.log('1. Testing URL detection...');
      const isSupported = downloader.isSupported(url);
      const isPhoto = downloader.isPhotoUrl(url);
      const contentType = downloader.getContentType(url);
      
      console.log(`   - Supported: ${isSupported}`);
      console.log(`   - Is Photo: ${isPhoto}`);
      console.log(`   - Content Type: ${contentType}`);
      
      if (!isSupported || !isPhoto) {
        console.log('   ❌ URL not supported as photo, skipping...');
        continue;
      }
      
      // Test photo info extraction
      console.log('2. Testing photo info extraction...');
      try {
        const photoInfo = await downloader.getContentInfo(url);
        console.log('   ✅ Photo info extracted:');
        console.log(`   - Type: ${photoInfo.type}`);
        console.log(`   - Title: ${photoInfo.title || 'N/A'}`);
        console.log(`   - Download URL: ${photoInfo.downloadUrl ? 'Available' : 'Not available'}`);
        
        if (photoInfo.downloadUrl) {
          console.log('3. Testing photo download...');
          
          const result = await downloader.downloadPhoto(url, {
            customFilename: `public_test_${Date.now()}.jpg`
          });
          
          console.log('   ✅ Photo downloaded successfully!');
          console.log(`   - File: ${result.filePath}`);
          
          if (fs.existsSync(result.filePath)) {
            const stats = fs.statSync(result.filePath);
            console.log(`   - Size: ${(stats.size / 1024).toFixed(2)} KB`);
          }
        }
        
      } catch (infoError) {
        console.log(`   ❌ Photo info extraction failed: ${infoError.message}`);
      }
      
    } catch (error) {
      console.log(`   ❌ Test failed: ${error.message}`);
    }
  }
}

// Test the photo URL detection patterns
async function testPhotoUrlPatterns() {
  console.log('\n\n=== Testing Photo URL Pattern Detection ===\n');
  
  const downloader = new FacebookDownloader();
  
  const testPatterns = [
    'https://www.facebook.com/photo/?fbid=123456789',
    'https://www.facebook.com/photo.php?fbid=123456789',
    'https://m.facebook.com/photo.php?fbid=123456789',
    'https://facebook.com/photo/?fbid=123456789',
    'https://www.facebook.com/photo/?fbid=123456789&set=a.123456789',
    'https://www.facebook.com/photo.php?fbid=123456789&set=a.123456789&type=3',
    'https://www.facebook.com/video/123456789', // Should not be detected as photo
    'https://www.facebook.com/watch/?v=123456789', // Should not be detected as photo
    'https://www.facebook.com/posts/123456789', // Should not be detected as photo
    'https://www.facebook.com/photo/?fbid=122151191456619248&set=pb.61568577460888.-2207520000'
  ];
  
  console.log('Testing photo URL pattern detection:');
  testPatterns.forEach(url => {
    const isPhoto = downloader.isPhotoUrl(url);
    const isSupported = downloader.isSupported(url);
    const contentType = downloader.getContentType(url);
    
    console.log(`\n${url}`);
    console.log(`  - Is Photo: ${isPhoto}`);
    console.log(`  - Is Supported: ${isSupported}`);
    console.log(`  - Content Type: ${contentType}`);
  });
}

// Test photo ID extraction
async function testPhotoIdExtraction() {
  console.log('\n\n=== Testing Photo ID Extraction ===\n');
  
  const downloader = new FacebookDownloader();
  
  const testUrls = [
    'https://www.facebook.com/photo/?fbid=123456789',
    'https://www.facebook.com/photo.php?fbid=987654321',
    'https://m.facebook.com/photo.php?fbid=555666777',
    'https://www.facebook.com/photo/?fbid=122151191456619248&set=pb.61568577460888.-2207520000',
    'https://www.facebook.com/photo.php?fbid=10150146071791729&set=a.10150146071786729.343665.6815841728&type=3'
  ];
  
  console.log('Testing photo ID extraction:');
  testUrls.forEach(url => {
    const photoId = downloader.extractPhotoId(url);
    console.log(`\n${url}`);
    console.log(`  - Extracted ID: ${photoId || 'Not found'}`);
  });
}

// Test with a simulated successful photo extraction
async function testPhotoDownloadFlow() {
  console.log('\n\n=== Testing Photo Download Flow ===\n');
  
  const downloader = new FacebookDownloader({
    downloadPath: path.join(__dirname, 'downloads')
  });
  
  // Test the complete flow with URL validation
  const testUrl = 'https://www.facebook.com/photo/?fbid=122151191456619248&set=pb.61568577460888.-2207520000';
  
  console.log(`Testing complete flow for: ${testUrl}`);
  
  try {
    // Step 1: Validate URL
    console.log('\n1. URL Validation:');
    console.log(`   - Valid Facebook URL: ${downloader.isValidFacebookUrl(testUrl)}`);
    console.log(`   - Is Photo URL: ${downloader.isPhotoUrl(testUrl)}`);
    console.log(`   - Is Supported: ${downloader.isSupported(testUrl)}`);
    
    // Step 2: Extract Photo ID
    console.log('\n2. Photo ID Extraction:');
    const photoId = downloader.extractPhotoId(testUrl);
    console.log(`   - Photo ID: ${photoId}`);
    
    // Step 3: Attempt info extraction (will likely fail due to privacy)
    console.log('\n3. Photo Info Extraction:');
    try {
      const photoInfo = await downloader.extractPhotoInfo(testUrl);
      console.log('   ✅ Success!');
      console.log(`   - Type: ${photoInfo.type}`);
      console.log(`   - Download URL: ${photoInfo.downloadUrl ? 'Available' : 'Not available'}`);
    } catch (error) {
      console.log(`   ❌ Failed: ${error.message}`);
      console.log('   This is expected for private/restricted photos.');
    }
    
  } catch (error) {
    console.log(`❌ Flow test failed: ${error.message}`);
  }
}

// Main test runner
async function runAllTests() {
  try {
    // Create downloads directory
    const downloadsDir = path.join(__dirname, 'downloads');
    if (!fs.existsSync(downloadsDir)) {
      fs.mkdirSync(downloadsDir, { recursive: true });
      console.log(`Created downloads directory: ${downloadsDir}\n`);
    }
    
    await testPhotoUrlPatterns();
    await testPhotoIdExtraction();
    await testPhotoDownloadFlow();
    await testPublicFacebookPhoto();
    
    console.log('\n\n=== Summary ===');
    console.log('✅ Facebook photo downloader has been enhanced with:');
    console.log('   - Photo URL detection and validation');
    console.log('   - Photo ID extraction from various URL formats');
    console.log('   - Photo info extraction with HTML scraping');
    console.log('   - Dedicated photo download method');
    console.log('   - Auto-detection of content type (photo vs video)');
    console.log('   - Enhanced error handling for private/restricted content');
    console.log('');
    console.log('⚠️  Note: Photo downloads may fail for private/restricted content.');
    console.log('   This is expected behavior due to Facebook\'s privacy settings.');
    
  } catch (error) {
    console.error('Test suite failed:', error);
  }
}

// Run tests if this file is executed directly
if (require.main === module) {
  runAllTests();
}

module.exports = {
  testPublicFacebookPhoto,
  testPhotoUrlPatterns,
  testPhotoIdExtraction,
  testPhotoDownloadFlow,
  runAllTests
};