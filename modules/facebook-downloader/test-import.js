// Test import of enhanced and hybrid downloaders
console.log('Testing imports...');

try {
    console.log('1. Testing FacebookDownloaderEnhanced import...');
    const FacebookDownloaderEnhanced = require('./facebook-downloader-enhanced');
    console.log('✅ FacebookDownloaderEnhanced imported successfully');
    
    const enhanced = new FacebookDownloaderEnhanced();
    console.log('✅ FacebookDownloaderEnhanced instance created successfully');
    
} catch (error) {
    console.log('❌ FacebookDownloaderEnhanced import failed:', error.message);
    console.log('Stack:', error.stack);
}

try {
    console.log('\n2. Testing FacebookDownloaderHybrid import...');
    const FacebookDownloaderHybrid = require('./facebook-downloader-hybrid');
    console.log('✅ FacebookDownloaderHybrid imported successfully');
    
    const hybrid = new FacebookDownloaderHybrid();
    console.log('✅ FacebookDownloaderHybrid instance created successfully');
    
} catch (error) {
    console.log('❌ FacebookDownloaderHybrid import failed:', error.message);
    console.log('Stack:', error.stack);
}

try {
    console.log('\n3. Testing main FacebookDownloader with hybrid support...');
    const FacebookDownloader = require('./facebook-downloader');
    console.log('✅ FacebookDownloader imported successfully');
    
    const downloader = new FacebookDownloader({ useHybrid: true });
    console.log('✅ FacebookDownloader with hybrid support created successfully');
    
    if (downloader.hybridDownloader) {
        console.log('✅ Hybrid downloader is available and initialized');
    } else {
        console.log('⚠️ Hybrid downloader is not available');
    }
    
} catch (error) {
    console.log('❌ FacebookDownloader import/initialization failed:', error.message);
    console.log('Stack:', error.stack);
}

console.log('\n🧪 Import test completed!');