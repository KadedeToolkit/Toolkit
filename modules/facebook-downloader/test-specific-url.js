const FacebookDownloader = require('./facebook-downloader');
const path = require('path');
const fs = require('fs');

// The specific failing URL from user's log
const failingUrl = 'https://www.facebook.com/photo/?fbid=122150939354619248&set=pb.61568577460888.-2207520000';

async function testSpecificUrl() {
    console.log('🎯 Testing Specific Failing URL from User Log');
    console.log('=' .repeat(60));
    console.log(`URL: ${failingUrl}\n`);
    
    const downloadPath = path.join(__dirname, 'test-downloads');
    
    // Ensure download directory exists
    if (!fs.existsSync(downloadPath)) {
        fs.mkdirSync(downloadPath, { recursive: true });
    }
    
    // Check Puppeteer availability
    let puppeteerAvailable = false;
    try {
        require('puppeteer');
        require('puppeteer-extra');
        require('puppeteer-extra-plugin-stealth');
        puppeteerAvailable = true;
        console.log('✅ Puppeteer dependencies: Available');
    } catch (error) {
        console.log('❌ Puppeteer dependencies: Missing');
        console.log(`   Error: ${error.message}`);
        console.log('💡 Install with: npm install puppeteer puppeteer-extra puppeteer-extra-plugin-stealth');
    }
    console.log('');
    
    // Test 1: Traditional method only
    console.log('📋 Test 1: Traditional Method Only');
    console.log('-' .repeat(40));
    
    try {
        const downloader1 = new FacebookDownloader({
            downloadPath: downloadPath,
            usePuppeteer: false
        });
        
        console.log('🚀 Attempting traditional download...');
        const result1 = await downloader1.downloadContent(failingUrl, {
            quality: 'best',
            contentType: 'auto'
        });
        
        console.log(`Result: ${result1.success ? '✅ Success' : '❌ Failed'}`);
        if (result1.success) {
            console.log(`  📁 File: ${result1.filePath}`);
            console.log(`  📊 Method: ${result1.downloadMethod || 'traditional'}`);
        } else {
            console.log(`  ❌ Error: ${result1.error}`);
        }
        
        await downloader1.cleanup();
        
    } catch (error) {
        console.log(`❌ Exception: ${error.message}`);
    }
    
    console.log('');
    
    // Test 2: Puppeteer method (if available)
    if (puppeteerAvailable) {
        console.log('📋 Test 2: Puppeteer Method');
        console.log('-' .repeat(40));
        
        try {
            const downloader2 = new FacebookDownloader({
                downloadPath: downloadPath,
                usePuppeteer: true
            });
            
            console.log('🎭 Attempting Puppeteer download...');
            const result2 = await downloader2.downloadContent(failingUrl, {
                quality: 'best',
                contentType: 'auto',
                usePuppeteer: true
            });
            
            console.log(`Result: ${result2.success ? '✅ Success' : '❌ Failed'}`);
            if (result2.success) {
                console.log(`  📁 File: ${result2.filePath}`);
                console.log(`  📊 Method: ${result2.downloadMethod || 'puppeteer'}`);
            } else {
                console.log(`  ❌ Error: ${result2.error}`);
            }
            
            await downloader2.cleanup();
            
        } catch (error) {
            console.log(`❌ Exception: ${error.message}`);
        }
        
        console.log('');
    }
    
    // Test 3: Auto-fallback (Traditional → Puppeteer)
    if (puppeteerAvailable) {
        console.log('📋 Test 3: Auto-Fallback (Traditional → Puppeteer)');
        console.log('-' .repeat(40));
        
        try {
            const downloader3 = new FacebookDownloader({
                downloadPath: downloadPath,
                usePuppeteer: false // Start with traditional, auto-fallback to Puppeteer
            });
            
            console.log('🔄 Attempting auto-fallback download...');
            console.log('   Step 1: Traditional method first');
            console.log('   Step 2: Auto-fallback to Puppeteer if traditional fails');
            
            const result3 = await downloader3.downloadContent(failingUrl, {
                quality: 'best',
                contentType: 'auto'
            });
            
            console.log(`Result: ${result3.success ? '✅ Success' : '❌ Failed'}`);
            if (result3.success) {
                console.log(`  📁 File: ${result3.filePath}`);
                console.log(`  📊 Method: ${result3.downloadMethod || 'unknown'}`);
            } else {
                console.log(`  ❌ Error: ${result3.error}`);
            }
            
            await downloader3.cleanup();
            
        } catch (error) {
            console.log(`❌ Exception: ${error.message}`);
        }
    }
    
    console.log('');
    console.log('🏁 Specific URL test completed!');
    
    // Summary
    console.log('');
    console.log('📊 Summary');
    console.log('=' .repeat(60));
    console.log('This test specifically targets the URL that failed in your log:');
    console.log(`${failingUrl}`);
    console.log('');
    console.log('Expected behavior:');
    console.log('1. Traditional method fails (as seen in your log)');
    console.log('2. Puppeteer method should have better success rate');
    console.log('3. Auto-fallback should try traditional first, then Puppeteer');
    console.log('');
    console.log('If all methods fail, the photo may be:');
    console.log('- Private or restricted');
    console.log('- Deleted or moved');
    console.log('- Requiring authentication');
    console.log('- Protected by Facebook\'s anti-scraping measures');
}

// Run the test
if (require.main === module) {
    testSpecificUrl().catch(console.error);
}

module.exports = { testSpecificUrl };