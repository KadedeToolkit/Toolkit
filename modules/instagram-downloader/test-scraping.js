// Test script untuk menguji fungsi scraping Instagram

// Setup global Logger SEBELUM import module
global.Logger = {
  info: (...args) => console.log('[INFO]', ...args),
  warn: (...args) => console.warn('[WARN]', ...args),
  error: (...args) => console.error('[ERROR]', ...args),
  debug: (...args) => console.log('[DEBUG]', ...args)
};

const InstagramDownloaderModule = require('./index.js');

async function testScraping() {
  try {
    console.log('🚀 Starting Instagram scraping test...');
    
    const downloader = new InstagramDownloaderModule();
    await downloader.initialize();
    
    const url = 'https://www.instagram.com/cristiano/';
    console.log(`📱 Testing scraping for: ${url}`);
    
    // Test dengan maxPosts yang lebih besar untuk mendapatkan semua post
    const result = await downloader.scrapeProfilePostsWithPagination('cristiano', null, 'all', 5000);
    
    console.log('✅ Scraping completed!');
    console.log(`📊 Total posts found: ${result.length}`);
    
    // Tampilkan beberapa post pertama
    if (result.length > 0) {
      console.log('\n📝 First few posts:');
      result.slice(0, 5).forEach((post, index) => {
        console.log(`${index + 1}. ${post.shortcode} - ${post.type} - ${new Date(post.timestamp * 1000).toISOString()}`);
      });
    }
    
    // Check for duplicates
    const shortcodes = result.map(p => p.shortcode);
    const uniqueShortcodes = new Set(shortcodes);
    const duplicates = shortcodes.length - uniqueShortcodes.size;
    
    console.log(`\n🔍 Duplicate analysis:`);
    console.log(`Total posts: ${result.length}`);
    console.log(`Unique shortcodes: ${uniqueShortcodes.size}`);
    console.log(`Duplicates found: ${duplicates}`);
    
    if (duplicates > 0) {
      console.log('❌ ISSUE: Duplicates detected!');
    } else {
      console.log('✅ No duplicates found!');
    }
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    console.error(error.stack);
  }
}

// Run the test
testScraping();