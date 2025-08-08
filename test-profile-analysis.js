const path = require('path');
const fs = require('fs');

// Setup global Logger
global.Logger = {
  info: (msg, ...args) => console.log(`[INFO] ${msg}`, ...args),
  warn: (msg, ...args) => console.warn(`[WARN] ${msg}`, ...args),
  error: (msg, ...args) => console.error(`[ERROR] ${msg}`, ...args),
  debug: (msg, ...args) => console.log(`[DEBUG] ${msg}`, ...args)
};

// Import the Instagram downloader module
const InstagramDownloaderModule = require('./modules/instagram-downloader/index.js');

async function testProfileAnalysis() {
  try {
    console.log('=== Starting Profile Analysis Test ===');
    
    const module = new InstagramDownloaderModule();
    await module.initialize();
    
    // Test with Cristiano Ronaldo's profile
    const profileUrl = 'https://www.instagram.com/cristiano/';
    const options = {
      contentLimit: 50,
      timeFilter: 'all',
      contentType: 'all'
    };
    
    console.log(`Testing profile: ${profileUrl}`);
    console.log(`Options:`, options);
    
    const result = await module.scrapeProfile(profileUrl, options);
    
    console.log('=== Analysis Results ===');
    console.log(`Content Count: ${result.contentCount}`);
    console.log(`Posts Array Length: ${result.posts ? result.posts.length : 'undefined'}`);
    console.log(`Preview Posts Length: ${result.previewPosts ? result.previewPosts.length : 'undefined'}`);
    console.log(`Total Posts Found: ${result.totalPostsFound || 'undefined'}`);
    console.log(`Actual Posts Found: ${result.actualPostsFound || 'undefined'}`);
    
    if (result.posts && result.posts.length > 0) {
      console.log('\n=== Sample Posts ===');
      result.posts.slice(0, 3).forEach((post, index) => {
        console.log(`Post ${index + 1}: ${post.shortcode} - ${post.caption ? post.caption.substring(0, 50) + '...' : 'No caption'}`);
      });
    }
    
    console.log('=== Test Completed ===');
    
  } catch (error) {
    console.error('Test failed:', error.message);
    console.error('Stack trace:', error.stack);
  }
}

// Run the test
testProfileAnalysis();