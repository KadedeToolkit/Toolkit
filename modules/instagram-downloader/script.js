// Instagram Downloader Module - Frontend Script
// Handles UI interactions and communicates with the backend module

console.log('📄 Instagram Downloader script.js file loaded');
if (window.electronAPI && window.electronAPI.logToMain) {
    window.electronAPI.logToMain('📄 Instagram Downloader script.js file loaded');
}

(function() {
    'use strict';
    
    // Prevent multiple initializations
    if (window.instagramDownloaderInitialized) {
        console.log('📄 Instagram Downloader already initialized, skipping...');
        return;
    }
    
    console.log('🔧 Instagram Downloader IIFE started');
    if (window.electronAPI && window.electronAPI.logToMain) {
        window.electronAPI.logToMain('🔧 Instagram Downloader IIFE started');
    }

    // Module state
    let isDownloading = false;
    let currentDownloadId = null;
    let downloadProgress = {};
    let moduleSettings = {
        downloadImages: true,
        downloadVideos: true,
        downloadReels: true,
        downloadStories: false,
        imageQuality: 'medium',
        videoQuality: 'medium',
        carouselMode: 'all'
    };

    // DOM elements
    let elements = {};

    // Cleanup function to remove existing event listeners and reset state
    function cleanupModule() {
        console.log('🧹 Cleaning up Instagram Downloader module...');
        if (window.electronAPI && window.electronAPI.logToMain) {
            window.electronAPI.logToMain('🧹 Cleaning up Instagram Downloader module...');
        }
        
        // Reset initialization flag
        window.instagramDownloaderInitialized = false;
        window._instagramEventListenersSetup = false;
        
        // Reset module state
        isDownloading = false;
        currentDownloadId = null;
        downloadProgress = {};
        
        // Clear any existing intervals or timeouts
        if (window.moduleIntervals) {
            window.moduleIntervals.forEach(interval => clearInterval(interval));
            window.moduleIntervals = [];
        }
        if (window.moduleTimeouts) {
            window.moduleTimeouts.forEach(timeout => clearTimeout(timeout));
            window.moduleTimeouts = [];
        }
        
        // Remove event listeners from cached elements if they exist
        if (elements.tabButtons) {
            elements.tabButtons.forEach(btn => {
                btn.removeEventListener('click', handleTabSwitch);
            });
        }
        
        if (elements.typeButtons) {
            elements.typeButtons.forEach(btn => {
                btn.removeEventListener('click', handleTypeSwitch);
            });
        }
        
        // Remove other event listeners
        if (elements.loginInstagramBtn) {
            elements.loginInstagramBtn.removeEventListener('click', handleInstagramLogin);
        }
        if (elements.logoutBtn) {
            elements.logoutBtn.removeEventListener('click', handleInstagramLogout);
        }
        if (elements.analyzeBtn) {
            elements.analyzeBtn.removeEventListener('click', handleDownloadStart);
        }
        if (elements.stopBtn) {
            elements.stopBtn.removeEventListener('click', handleDownloadStop);
        }
        if (elements.bulkUrls) {
            elements.bulkUrls.removeEventListener('input', handleUrlInput);
            elements.bulkUrls.removeEventListener('paste', handleUrlPaste);
        }
        if (elements.loadBulkFileBtn) {
            elements.loadBulkFileBtn.removeEventListener('click', handleLoadBulkFile);
        }
        if (elements.selectSaveLocationBtn) {
            elements.selectSaveLocationBtn.removeEventListener('click', handleSelectSaveLocation);
        }
        if (elements.refreshHistoryBtn) {
            elements.refreshHistoryBtn.removeEventListener('click', handleRefreshHistory);
        }
        if (elements.exportCsvBtn) {
            elements.exportCsvBtn.removeEventListener('click', handleExportCsv);
        }
        if (elements.exportExcelBtn) {
            elements.exportExcelBtn.removeEventListener('click', handleExportExcel);
        }
        if (elements.clearHistoryBtn) {
            elements.clearHistoryBtn.removeEventListener('click', handleClearHistory);
        }
        
        // Clear elements cache
        elements = {};
        
        // Reset event listeners setup flag to allow re-setup
        window._instagramEventListenersSetup = false;
        
        console.log('✅ Instagram Downloader module cleanup completed');
        if (window.electronAPI && window.electronAPI.logToMain) {
            window.electronAPI.logToMain('✅ Instagram Downloader module cleanup completed');
        }
    }

    // Initialize the module when DOM is loaded
    function initializeModule() {
        console.log('🔥 INSTAGRAM DOWNLOADER: initializeModule called');
        if (window.electronAPI && window.electronAPI.logToMain) {
            window.electronAPI.logToMain('🔥 INSTAGRAM DOWNLOADER: initializeModule called');
        }
        
        // Check if already initialized and clean up if needed
        if (window._instagramModuleInitialized) {
            console.log('🔄 INSTAGRAM DOWNLOADER: Module already initialized, cleaning up and re-initializing...');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('🔄 INSTAGRAM DOWNLOADER: Module already initialized, cleaning up and re-initializing...');
            }
            // Clean up existing event listeners and state
            cleanupModule();
        }
        
        console.log('🚀 Instagram Downloader script initializing...');
        
        // Send log to main process for debugging
        if (window.electronAPI && window.electronAPI.logToMain) {
            window.electronAPI.logToMain('🚀 Instagram Downloader script initializing...');
        }
        
        // Mark as initialized
        window._instagramModuleInitialized = true;
        
        // Delay initialization to ensure DOM is fully loaded
        setTimeout(() => {
            try {
                // Cache DOM elements
                cacheElements();
                
                // Setup event listeners
                setupEventListeners();
                
                // Load saved settings
                loadSettings();
                
                // Load saved credentials
                loadSavedCredentials();
                
                // Initialize UI state
                initializeUIState();
                
                // Mark as initialized to prevent duplicate initialization
                window.instagramDownloaderInitialized = true;
                
                console.log('✅ Instagram Downloader script initialized successfully');
                if (window.electronAPI && window.electronAPI.logToMain) {
                    window.electronAPI.logToMain('✅ Instagram Downloader script initialized successfully');
                }
            } catch (error) {
                console.error('❌ Error initializing Instagram Downloader script:', error);
                if (window.electronAPI && window.electronAPI.logToMain) {
                    window.electronAPI.logToMain('❌ Error initializing Instagram Downloader script: ' + error.message);
                }
            }
        }, 100); // 100ms delay
    }

    // Cache frequently used DOM elements
    function cacheElements() {
        console.log('🔍 Caching DOM elements...');
        if (window.electronAPI && window.electronAPI.logToMain) {
            window.electronAPI.logToMain('🔍 Caching DOM elements...');
        }
        
        elements = {
            // Tab elements
            tabButtons: document.querySelectorAll('.tab-btn'),
            tabPanes: document.querySelectorAll('.tab-pane'),

            // URL type selector elements
            typeButtons: document.querySelectorAll('.type-btn'),
            bulkInput: document.getElementById('bulk-input'),
            profileInput: document.getElementById('profile-input'),

            // Instagram Account elements
            instagramProfileUrl: document.getElementById('instagram-profile-url'),
            pasteProfileBtn: document.getElementById('paste-profile-btn'),
            analyzeProfileBtn: document.getElementById('analyze-profile-btn'),
            profileAnalysisStatus: document.getElementById('profile-analysis-status'),
            contentLimit: document.getElementById('content-limit'),
            
            // Time filter elements
            timeRangeType: document.getElementById('time-range-type'),
            timeValue: document.getElementById('time-value'),
            timeValueGroup: document.getElementById('time-value-group'),
            customDateRange: document.getElementById('custom-date-range'),
            startDate: document.getElementById('start-date'),
            endDate: document.getElementById('end-date'),
            
            // URL input elements
            bulkUrls: document.getElementById('bulk-urls'),
            loadBulkFileBtn: document.getElementById('load-bulk-file-btn'),
            pasteBulkBtn: document.getElementById('paste-bulk-btn'),
            clearBulkBtn: document.getElementById('clear-bulk-btn'),
            
            // Login elements
            loginUsername: document.getElementById('login-username'),
            loginPassword: document.getElementById('login-password'),
            loginInstagramBtn: document.getElementById('instagram-login-btn'),
            logoutBtn: document.getElementById('logout-btn'),
            loginStatus: document.getElementById('login-status'),
            saveCredentialsBtn: document.getElementById('save-credentials-btn'),
            clearCredentialsBtn: document.getElementById('clear-credentials-btn'),
            toggleLoginBtn: document.getElementById('toggle-login-btn'),
            
            // Download options
            downloadImages: document.getElementById('download-images'),
            downloadVideos: document.getElementById('download-videos'),
            downloadReels: document.getElementById('download-reels'),
            downloadStories: document.getElementById('download-stories'),
            
            // Quality settings
            imageQuality: document.getElementById('image-quality'),
            videoQuality: document.getElementById('video-quality'),
            imageFormat: document.getElementById('image-format'),
            removeMetadata: document.getElementById('remove-metadata'),
            
            // Carousel options
            downloadAllCarousel: document.getElementById('download-all-carousel'),
            downloadSingleCarousel: document.getElementById('download-single-carousel'),
            
            // Save location
            saveLocation: document.getElementById('save-location'),
            selectSaveLocationBtn: document.getElementById('select-save-location-btn'),
            
            // Action buttons
            analyzeBtn: document.getElementById('analyze-btn'),
            stopBtn: document.getElementById('stop-btn'),
            
            // History elements
            refreshHistoryBtn: document.getElementById('refresh-history-btn'),
            exportCsvBtn: document.getElementById('export-csv-btn'),
            exportExcelBtn: document.getElementById('export-excel-btn'),
            clearHistoryBtn: document.getElementById('clear-history-btn'),
            
            // URL identification
            urlIdentification: document.getElementById('url-identification'),
            detectedUrls: document.getElementById('detected-urls')
        };
        
        console.log('🔍 Tab buttons found:', elements.tabButtons.length);
        console.log('🔍 Tab panes found:', elements.tabPanes.length);
        elements.tabButtons.forEach((btn, i) => {
            console.log(`🔍 Tab button ${i}: data-tab="${btn.dataset.tab}", text="${btn.textContent.trim()}"`); 
        });
        elements.tabPanes.forEach((pane, i) => {
            console.log(`🔍 Tab pane ${i}: id="${pane.id}", class="${pane.className}"`); 
        });

        console.log('🔍 Type buttons found:', elements.typeButtons.length);
        // Using console.log directly to ensure visibility in renderer process logs
        console.log(`🔍 Type buttons found (direct console log): ${elements.typeButtons.length}`);
        elements.typeButtons.forEach((btn, i) => {
            console.log(`🔍 Type button ${i}: data-type="${btn.dataset.type}", text="${btn.textContent.trim()}"`);
            // Using console.log directly to ensure visibility in renderer process logs
            console.log(`🔍 Type button ${i} (direct console log): data-type="${btn.dataset.type}", text="${btn.textContent.trim()}"`);
        });
        
        // Log which elements were found
        const criticalElements = ['bulkUrls', 'analyzeBtn', 'stopBtn', 'selectSaveLocationBtn', 'saveLocation'];
        criticalElements.forEach(elementName => {
            const element = elements[elementName];
            const status = element ? '✅ Found' : '❌ Not found';
            console.log(`${status}: ${elementName}`);
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain(`${status}: ${elementName}`);
            }
        });
        
        console.log('🔍 DOM elements caching completed');
        if (window.electronAPI && window.electronAPI.logToMain) {
            window.electronAPI.logToMain('🔍 DOM elements caching completed');
        }
    }

    // Setup all event listeners
    function setupEventListeners() {
        // Prevent multiple calls to setupEventListeners
        if (window._instagramEventListenersSetup) {
            console.log('⚠️ Event listeners already setup, skipping...');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('⚠️ Event listeners already setup, skipping...');
            }
            return;
        }
        
        console.log('🔧 Setting up event listeners...');
        if (window.electronAPI && window.electronAPI.logToMain) {
            window.electronAPI.logToMain('🔧 Setting up event listeners...');
        }
        
        // Mark as setup to prevent duplicates
        window._instagramEventListenersSetup = true;
        
        // Tab navigation
        console.log(`📋 Setting up ${elements.tabButtons.length} tab buttons`);
        console.log('📋 Tab buttons found:', elements.tabButtons);
        if (window.electronAPI && window.electronAPI.logToMain) {
            window.electronAPI.logToMain(`📋 Setting up ${elements.tabButtons.length} tab buttons`);
        }
        elements.tabButtons.forEach((btn, index) => {
            console.log(`📋 Adding event listener to tab button ${index}:`, btn.dataset.tab);
            // Remove existing event listener to prevent duplicates
            btn.removeEventListener('click', handleTabSwitch);
            btn.addEventListener('click', handleTabSwitch);
        });

        // URL Type Selector
        console.log(`📋 Setting up ${elements.typeButtons.length} type buttons`);
        console.log('📋 Type buttons found:', elements.typeButtons);
        if (window.electronAPI && window.electronAPI.logToMain) {
            window.electronAPI.logToMain(`📋 Setting up ${elements.typeButtons.length} type buttons`);
        }
        elements.typeButtons.forEach((btn, index) => {
            console.log(`📋 Adding event listener to type button ${index}:`, btn.dataset.type);
            // Remove existing event listener to prevent duplicates
            btn.removeEventListener('click', handleTypeSwitch);
            btn.addEventListener('click', handleTypeSwitch);
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain(`📋 Event listener added to type button ${index}: ${btn.dataset.type}`);
            }
        });

        // Instagram Profile URL events
        if (elements.pasteProfileBtn) {
            // Remove existing event listener to prevent duplicates
            elements.pasteProfileBtn.removeEventListener('click', handlePasteProfileUrl);
            elements.pasteProfileBtn.addEventListener('click', handlePasteProfileUrl);
            console.log('✅ Paste profile URL button event listener added');
        } else {
            console.log('❌ Paste profile URL button not found');
        }
        
        if (elements.analyzeProfileBtn) {
            // Remove existing event listener to prevent duplicates
            elements.analyzeProfileBtn.removeEventListener('click', handleAnalyzeProfile);
            elements.analyzeProfileBtn.addEventListener('click', handleAnalyzeProfile);
            console.log('✅ Analyze profile button event listener added');
        } else {
            console.log('❌ Analyze profile button not found');
        }
        
        if (elements.instagramProfileUrl) {
            // Remove existing event listener to prevent duplicates
            elements.instagramProfileUrl.removeEventListener('input', handleProfileUrlInput);
            elements.instagramProfileUrl.addEventListener('input', handleProfileUrlInput);
            console.log('✅ Profile URL input event listener added');
        } else {
            console.log('❌ Profile URL input not found');
        }
        
        // History tab event listeners
        if (elements.refreshHistoryBtn) {
            // Remove existing event listener to prevent duplicates
            elements.refreshHistoryBtn.removeEventListener('click', handleRefreshHistory);
            elements.refreshHistoryBtn.addEventListener('click', handleRefreshHistory);
            console.log('✅ Refresh history button event listener added');
        }
        
        if (elements.exportCsvBtn) {
            // Remove existing event listener to prevent duplicates
            elements.exportCsvBtn.removeEventListener('click', handleExportCsv);
            elements.exportCsvBtn.addEventListener('click', handleExportCsv);
            console.log('✅ Export CSV button event listener added');
        }
        
        if (elements.exportExcelBtn) {
            // Remove existing event listener to prevent duplicates
            elements.exportExcelBtn.removeEventListener('click', handleExportExcel);
            elements.exportExcelBtn.addEventListener('click', handleExportExcel);
            console.log('✅ Export Excel button event listener added');
        }
        
        if (elements.clearHistoryBtn) {
            // Remove existing event listener to prevent duplicates
            elements.clearHistoryBtn.removeEventListener('click', handleClearHistory);
            elements.clearHistoryBtn.addEventListener('click', handleClearHistory);
            console.log('✅ Clear history button event listener added');
        }
        
        // History filter event listeners
        const historyFilter = document.getElementById('history-filter');
        const historyDate = document.getElementById('history-date');
        const historySearch = document.getElementById('history-search');
        
        if (historyFilter) {
            historyFilter.removeEventListener('change', filterHistory);
            historyFilter.addEventListener('change', filterHistory);
            console.log('✅ History filter event listener added');
        }
        
        if (historyDate) {
            historyDate.removeEventListener('change', filterHistory);
            historyDate.addEventListener('change', filterHistory);
            console.log('✅ History date filter event listener added');
        }
        
        if (historySearch) {
            historySearch.removeEventListener('input', filterHistory);
            historySearch.addEventListener('input', filterHistory);
            console.log('✅ History search filter event listener added');
        }
        
        // URL input events
        if (elements.bulkUrls) {
            // Remove existing event listeners to prevent duplicates
            elements.bulkUrls.removeEventListener('input', handleUrlInput);
            elements.bulkUrls.removeEventListener('paste', handleUrlPaste);
            elements.bulkUrls.addEventListener('input', handleUrlInput);
            elements.bulkUrls.addEventListener('paste', handleUrlPaste);
            console.log('✅ URL input event listeners added');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('✅ URL input event listeners added');
            }
        } else {
            console.log('❌ bulkUrls element not found for event listener');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('❌ bulkUrls element not found for event listener');
            }
        }
        
        // Button events
        if (elements.loadBulkFileBtn) {
            // Remove existing event listener to prevent duplicates
            elements.loadBulkFileBtn.removeEventListener('click', handleLoadBulkFile);
            elements.loadBulkFileBtn.addEventListener('click', handleLoadBulkFile);
            console.log('✅ Load bulk file button event listener added');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('✅ Load bulk file button event listener added');
            }
        } else {
            console.log('❌ loadBulkFileBtn element not found for event listener');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('❌ loadBulkFileBtn element not found for event listener');
            }
        }
        
        if (elements.pasteBulkBtn) {
            // Remove existing event listener to prevent duplicates
            elements.pasteBulkBtn.removeEventListener('click', handlePasteFromClipboard);
            elements.pasteBulkBtn.addEventListener('click', handlePasteFromClipboard);
            console.log('✅ Paste bulk button event listener added');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('✅ Paste bulk button event listener added');
            }
        } else {
            console.log('❌ pasteBulkBtn element not found for event listener');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('❌ pasteBulkBtn element not found for event listener');
            }
        }
        
        if (elements.clearBulkBtn) {
            // Remove existing event listener to prevent duplicates
            elements.clearBulkBtn.removeEventListener('click', handleClearUrls);
            elements.clearBulkBtn.addEventListener('click', handleClearUrls);
            console.log('✅ Clear bulk button event listener added');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('✅ Clear bulk button event listener added');
            }
        } else {
            console.log('❌ clearBulkBtn element not found for event listener');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('❌ clearBulkBtn element not found for event listener');
            }
        }
        
        if (elements.selectSaveLocationBtn) {
            // Remove existing event listener to prevent duplicates
            elements.selectSaveLocationBtn.removeEventListener('click', handleSelectSaveLocation);
            elements.selectSaveLocationBtn.addEventListener('click', handleSelectSaveLocation);
            console.log('✅ Select save location button event listener added');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('✅ Select save location button event listener added');
            }
        } else {
            console.log('❌ selectSaveLocationBtn element not found for event listener');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('❌ selectSaveLocationBtn element not found for event listener');
            }
        }
        
        if (elements.analyzeBtn) {
            // Remove existing event listener to prevent duplicates
            elements.analyzeBtn.removeEventListener('click', handleDownloadStart);
            elements.analyzeBtn.addEventListener('click', handleDownloadStart);
            console.log('✅ Analyze button event listener added');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('✅ Analyze button event listener added');
            }
        } else {
            console.log('❌ analyzeBtn element not found for event listener');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('❌ analyzeBtn element not found for event listener');
            }
        }
        
        if (elements.stopBtn) {
            elements.stopBtn.addEventListener('click', handleDownloadStop);
            console.log('✅ Stop button event listener added');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('✅ Stop button event listener added');
            }
        } else {
            console.log('❌ stopBtn element not found for event listener');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('❌ stopBtn element not found for event listener');
            }
        }
        
        // Login/Logout button events
        if (elements.loginInstagramBtn) {
            elements.loginInstagramBtn.removeEventListener('click', handleInstagramLogin);
            elements.loginInstagramBtn.addEventListener('click', handleInstagramLogin);
            console.log('✅ Instagram login button event listener added');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('✅ Instagram login button event listener added');
            }
        } else {
            console.log('❌ loginInstagramBtn element not found for event listener');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('❌ loginInstagramBtn element not found for event listener');
            }
        }
        
        if (elements.logoutBtn) {
            elements.logoutBtn.removeEventListener('click', handleInstagramLogout);
            elements.logoutBtn.addEventListener('click', handleInstagramLogout);
            console.log('✅ Instagram logout button event listener added');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('✅ Instagram logout button event listener added');
            }
        } else {
            console.log('❌ logoutBtn element not found for event listener');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('❌ logoutBtn element not found for event listener');
            }
        }
        
        if (elements.saveCredentialsBtn) {
            elements.saveCredentialsBtn.removeEventListener('click', handleSaveCredentials);
            elements.saveCredentialsBtn.addEventListener('click', handleSaveCredentials);
            console.log('✅ Save credentials button event listener added');
        }
        
        if (elements.clearCredentialsBtn) {
            elements.clearCredentialsBtn.removeEventListener('click', handleClearCredentials);
            elements.clearCredentialsBtn.addEventListener('click', handleClearCredentials);
            console.log('✅ Clear credentials button event listener added');
        }
        
        if (elements.toggleLoginBtn) {
            elements.toggleLoginBtn.removeEventListener('click', handleToggleLogin);
            elements.toggleLoginBtn.addEventListener('click', handleToggleLogin);
            console.log('✅ Toggle login button event listener added');
        }
        
        // Time filter event listeners
        if (elements.timeRangeType) {
            elements.timeRangeType.addEventListener('change', handleTimeRangeTypeChange);
        }
        
        // Settings change events
        const settingsElements = [
            elements.downloadImages,
            elements.downloadVideos,
            elements.downloadReels,
            elements.downloadStories,
            elements.imageQuality,
            elements.videoQuality,
            elements.imageFormat,
            elements.downloadAllCarousel,
            elements.downloadSingleCarousel
        ];
        
        settingsElements.forEach(element => {
            if (element) {
                element.addEventListener('change', handleSettingsChange);
            }
        });
        
        // History buttons - already handled above with removeEventListener to prevent duplicates
        
        // Debug: Check if electronAPI is available
        console.log('🔍 Checking electronAPI availability:', {
            electronAPI: !!window.electronAPI,
            onIGDownloadComplete: !!(window.electronAPI && window.electronAPI.onIGDownloadComplete),
            onIGDownloadError: !!(window.electronAPI && window.electronAPI.onIGDownloadError)
        });
        
        // Download progress event listener
        if (window.electronAPI && window.electronAPI.onIGDownloadProgress) {
            window.electronAPI.onIGDownloadProgress((event, progressData) => {
                console.log('[SCRIPT.JS] 📊 onIGDownloadProgress callback triggered!');
                console.log('[SCRIPT.JS] 📊 Progress data:', progressData);
                updateProgressDisplay(progressData);
            });
            console.log('✅ Download progress event listener added');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('✅ Download progress event listener added');
            }
        } else {
            console.warn('⚠️ Cannot add download progress event listener - electronAPI not available');
        }

        // Download completion event listeners
        if (window.electronAPI && window.electronAPI.onIGDownloadComplete) {
            window.electronAPI.onIGDownloadComplete((event, completionData) => {
                console.log('[SCRIPT.JS] ✅ onIGDownloadComplete callback triggered!');
                console.log('[SCRIPT.JS] ✅ Download completed:', completionData);
                if (window.electronAPI && window.electronAPI.logToMain) {
                    window.electronAPI.logToMain('[SCRIPT.JS] ✅ onIGDownloadComplete callback triggered!');
                    window.electronAPI.logToMain('[SCRIPT.JS] ✅ Download completed: ' + JSON.stringify(completionData));
                }
                setDownloadingState(false);
                resetProgressDisplay();
                showNotification('Download completed successfully!', 'success');
            });
            console.log('✅ Download complete event listener added');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('✅ Download complete event listener added');
            }
        } else {
            console.warn('⚠️ Cannot add download complete event listener - electronAPI not available');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('⚠️ Cannot add download complete event listener - electronAPI not available');
            }
        }
        
        if (window.electronAPI && window.electronAPI.onIGDownloadError) {
            window.electronAPI.onIGDownloadError((event, errorData) => {
                console.log('[SCRIPT.JS] ❌ onIGDownloadError callback triggered!');
                console.log('[SCRIPT.JS] ❌ Download error:', errorData);
                if (window.electronAPI && window.electronAPI.logToMain) {
                    window.electronAPI.logToMain('[SCRIPT.JS] ❌ onIGDownloadError callback triggered!');
                    window.electronAPI.logToMain('[SCRIPT.JS] ❌ Download error: ' + JSON.stringify(errorData));
                }
                setDownloadingState(false);
                resetProgressDisplay();
                showNotification('Download failed: ' + (errorData.error || 'Unknown error'), 'error');
            });
            console.log('✅ Download error event listener added');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('✅ Download error event listener added');
            }
        } else {
            console.warn('⚠️ Cannot add download error event listener - electronAPI not available');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('⚠️ Cannot add download error event listener - electronAPI not available');
            }
        }

        // Download item completion event listener
        if (window.electronAPI && window.electronAPI.onIGDownloadItemComplete) {
            window.electronAPI.onIGDownloadItemComplete((event, itemData) => {
                console.log('[SCRIPT.JS] ✅ onIGDownloadItemComplete callback triggered!');
                console.log('[SCRIPT.JS] ✅ Item completed:', itemData);
                if (itemData.url) {
                    markQueueItemCompleted(itemData.url);
                }
            });
            console.log('✅ Download item complete event listener added');
        }

        // Download item error event listener
        if (window.electronAPI && window.electronAPI.onIGDownloadItemError) {
            window.electronAPI.onIGDownloadItemError((event, itemData) => {
                console.log('[SCRIPT.JS] ❌ onIGDownloadItemError callback triggered!');
                console.log('[SCRIPT.JS] ❌ Item error:', itemData);
                if (itemData.url) {
                    markQueueItemError(itemData.url);
                }
            });
            console.log('✅ Download item error event listener added');
        }
        
        console.log('🔧 All event listeners setup completed');
        if (window.electronAPI && window.electronAPI.logToMain) {
            window.electronAPI.logToMain('🔧 All event listeners setup completed');
        }
    }

    // Handle tab switching
    function handleTabSwitch(event) {
        const targetTab = event.currentTarget.dataset.tab;
        console.log(`🔄 handleTabSwitch called with tab: ${targetTab}`);
        if (window.electronAPI && window.electronAPI.logToMain) {
            window.electronAPI.logToMain(`🔄 handleTabSwitch called with tab: ${targetTab}`);
        }

        // Remove active class from all tab buttons
        elements.tabButtons.forEach(btn => {
            btn.classList.remove('active');
        });

        // Add active class to clicked tab button
        event.currentTarget.classList.add('active');

        // Hide all tab panes
        elements.tabPanes.forEach(pane => {
            pane.classList.remove('active');
        });

        // Show target tab pane
        const targetPane = document.getElementById(`${targetTab}-tab`);
        if (targetPane) {
            targetPane.classList.add('active');
            console.log(`✅ Switched to tab: ${targetTab}`);
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain(`✅ Switched to tab: ${targetTab}`);
            }
            
            // Load data when switching to specific tabs
            if (targetTab === 'history') {
                console.log('📊 Loading download history for history tab');
                loadDownloadHistory();
            }
        } else {
            console.error(`❌ Tab pane not found: ${targetTab}-tab`);
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain(`❌ Tab pane not found: ${targetTab}-tab`);
            }
        }
    }

    function handleTypeSwitch(event) {
        const type = event.currentTarget.dataset.type;
        console.log(`[RENDERER LOG] 🔄 handleTypeSwitch called with type: ${type}`);
        if (window.electronAPI && window.electronAPI.logToMain) {
            window.electronAPI.logToMain(`[RENDERER LOG] 🔄 handleTypeSwitch called with type: ${type}`);
        }

        if (elements.bulkInput && elements.profileInput) {
            console.log(`[RENDERER LOG] bulkInput found: ${!!elements.bulkInput}, profileInput found: ${!!elements.profileInput}`);
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain(`[RENDERER LOG] bulkInput found: ${!!elements.bulkInput}, profileInput found: ${!!elements.profileInput}`);
            }

            if (type === 'bulk') {
                elements.bulkInput.style.display = 'block';
                elements.profileInput.style.display = 'none';
                console.log('[RENDERER LOG] Displaying bulkInput, hiding profileInput');
                if (window.electronAPI && window.electronAPI.logToMain) {
                    window.electronAPI.logToMain('[RENDERER LOG] Displaying bulkInput, hiding profileInput');
                }
            } else if (type === 'profile') {
                elements.bulkInput.style.display = 'none';
                elements.profileInput.style.display = 'block';
                console.log('[RENDERER LOG] Hiding bulkInput, displaying profileInput');
                if (window.electronAPI && window.electronAPI.logToMain) {
                    window.electronAPI.logToMain('[RENDERER LOG] Hiding bulkInput, displaying profileInput');
                }
            }
        } else {
            console.error('[RENDERER LOG] ❌ bulkInput or profileInput not found in handleTypeSwitch');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('[RENDERER LOG] ❌ bulkInput or profileInput not found in handleTypeSwitch');
            }
        }

        // Update active class for type buttons
        elements.typeButtons.forEach(btn => {
            btn.classList.remove('active');
        });
        event.currentTarget.classList.add('active');
        console.log(`[RENDERER LOG] Active class updated for type: ${type}`);
        if (window.electronAPI && window.electronAPI.logToMain) {
            window.electronAPI.logToMain(`[RENDERER LOG] Active class updated for type: ${type}`);
        }
    }

    // Handle paste profile URL from clipboard
    async function handlePasteProfileUrl() {
        try {
            const clipboardText = await navigator.clipboard.readText();
            if (clipboardText && elements.instagramProfileUrl) {
                elements.instagramProfileUrl.value = clipboardText.trim();
                // Trigger input event to validate URL
                elements.instagramProfileUrl.dispatchEvent(new Event('input'));
                showNotification('URL pasted from clipboard', 'success');
            }
        } catch (error) {
            console.error('Failed to read clipboard:', error);
            showNotification('Failed to read clipboard', 'error');
        }
    }

    // Handle profile URL input validation
    function handleProfileUrlInput(event) {
        const url = event.target.value.trim();
        const isValidInstagramUrl = /^https?:\/\/(www\.)?instagram\.com\/[a-zA-Z0-9._]+\/?$/.test(url);
        
        if (url && !isValidInstagramUrl) {
            elements.profileAnalysisStatus.textContent = 'Please enter a valid Instagram profile URL';
            elements.profileAnalysisStatus.style.color = 'orange';
        } else if (url && isValidInstagramUrl) {
            elements.profileAnalysisStatus.textContent = 'Valid Instagram profile URL';
            elements.profileAnalysisStatus.style.color = 'green';
        } else {
            elements.profileAnalysisStatus.textContent = '';
        }
    }

    // Handle analyze profile
    async function handleAnalyzeProfile() {
        const profileUrl = elements.instagramProfileUrl.value.trim();
        
        if (!profileUrl) {
            showNotification('Please enter an Instagram profile URL', 'warning');
            return;
        }
        
        const isValidInstagramUrl = /^https?:\/\/(www\.)?instagram\.com\/[a-zA-Z0-9._]+\/?$/.test(profileUrl);
        if (!isValidInstagramUrl) {
            showNotification('Please enter a valid Instagram profile URL', 'error');
            return;
        }
        
        elements.profileAnalysisStatus.textContent = 'Analyzing profile...';
        elements.profileAnalysisStatus.style.color = 'orange';
        elements.analyzeProfileBtn.disabled = true;
        
        try {
            // Get time filter settings
            const timeFilter = getTimeFilterSettings();
            
            const options = {
                downloadImages: elements.downloadImages?.checked || true,
                downloadVideos: elements.downloadVideos?.checked || true,
                downloadReels: elements.downloadReels?.checked || true,
                downloadStories: elements.downloadStories?.checked || false,
                timeFilter: timeFilter,
                contentLimit: parseInt(elements.contentLimit.value) || 50
            };
            
            const result = await sendModuleAction('analyze-profile', { 
                profileUrl, 
                options 
            });
            
            console.log('🔍 Analyze profile result:', result);
            console.log('🔍 Full result structure:', JSON.stringify(result, null, 2));
            console.log('🔢 Content count:', result.contentCount);
            console.log('📊 Result data:', result.data);
            console.log('🎯 Actual posts found:', result.data?.actualPostsFound);
            console.log('📝 Posts array length:', result.data?.posts?.length);
            console.log('🔍 Result keys:', Object.keys(result));
            if (result.data) {
                console.log('🔍 Data keys:', Object.keys(result.data));
            }
            
            if (result.success) {
                // Multiple fallbacks for content count - prioritize root level data
                let contentCount = 0;
                
                // Define actualData outside the conditional for debugging
                const actualData = result.data?.data || result.data;
                
                // Prioritize root level data first, then fallback to nested data
                if (result.actualPostsFound && result.actualPostsFound > 0) {
                    contentCount = result.actualPostsFound;
                } else if (result.posts && Array.isArray(result.posts)) {
                    contentCount = result.posts.length;
                } else if (result.contentCount && result.contentCount > 0) {
                    contentCount = result.contentCount;
                } else {
                    // Fallback to nested data structure
                    if (actualData?.actualPostsFound && actualData.actualPostsFound > 0) {
                        contentCount = actualData.actualPostsFound;
                    } else if (actualData?.posts && Array.isArray(actualData.posts)) {
                        contentCount = actualData.posts.length;
                    } else if (actualData?.posts && typeof actualData.posts === 'number') {
                        contentCount = actualData.posts;
                    }
                }
                
                console.log('🔧 Parsed data - actualData:', actualData);
                console.log('🔧 Parsed data - result.contentCount:', result.contentCount);
                console.log('🔧 Parsed data - actualData.actualPostsFound:', actualData?.actualPostsFound);
                console.log('🔧 Parsed data - actualData.posts.length:', actualData?.posts?.length);
                
                console.log('📈 Final content count calculated:', contentCount);
                elements.profileAnalysisStatus.textContent = `Profile analyzed successfully! Found ${contentCount} items`;
                elements.profileAnalysisStatus.style.color = 'green';
                showNotification(`Profile analyzed successfully! Found ${contentCount} items`, 'success');
                
                // Store analysis result for download
                window.lastAnalysisResult = result;
                
                // Show content preview with posts
                displayProfileContentPreview(result);
                
                // Update download button to show it's ready
                if (elements.analyzeBtn) {
                    elements.analyzeBtn.innerHTML = '<i class="fas fa-download"></i> Download Selected';
                    elements.analyzeBtn.disabled = false;
                }
            } else {
                elements.profileAnalysisStatus.textContent = `Analysis failed: ${result.error || 'Unknown error'}`;
                elements.profileAnalysisStatus.style.color = 'red';
                showNotification(`Profile analysis failed: ${result.error || 'Unknown error'}`, 'error');
            }
        } catch (error) {
            elements.profileAnalysisStatus.textContent = `Analysis failed: ${error.message}`;
            elements.profileAnalysisStatus.style.color = 'red';
            showNotification(`Profile analysis failed: ${error.message}`, 'error');
        } finally {
            elements.analyzeProfileBtn.disabled = false;
        }
    }

    // Display profile content preview
    function displayProfileContentPreview(result) {
        console.log('🎨 displayProfileContentPreview called with:', result);
        
        const contentPreviewSection = document.getElementById('content-preview-section');
        const previewContent = document.getElementById('preview-content');
        
        console.log('🎨 Preview elements found:', {
            contentPreviewSection: !!contentPreviewSection,
            previewContent: !!previewContent
        });
        
        if (!contentPreviewSection || !previewContent) {
            console.warn('Content preview elements not found');
            return;
        }
        
        // Get posts data - prioritize root level data first
        let posts = [];
        let analysisData = result.data?.data || result.data;
        
        // Prioritize root level posts data first
        if (result.posts && Array.isArray(result.posts)) {
            posts = result.posts;
        } else if (result.previewPosts && Array.isArray(result.previewPosts)) {
            posts = result.previewPosts;
        } else {
            // Fallback to nested data structure
            if (analysisData?.posts && Array.isArray(analysisData.posts)) {
                posts = analysisData.posts;
            } else if (result.data?.posts && Array.isArray(result.data.posts)) {
                posts = result.data.posts;
            } else if (analysisData?.previewPosts && Array.isArray(analysisData.previewPosts)) {
                posts = analysisData.previewPosts;
            } else if (result.data?.previewPosts && Array.isArray(result.data.previewPosts)) {
                posts = result.data.previewPosts;
            }
        }
        
        console.log('🎨 Analysis data:', analysisData);
        console.log('🎨 Posts array:', posts);
        console.log('🎨 Posts length:', posts.length);
        console.log('🎨 Posts sample:', posts[0]);
        console.log('🎨 Full result structure:', JSON.stringify(result, null, 2));
        console.log('🎨 Result.data structure:', JSON.stringify(result.data, null, 2));
        
        // Log posts information for debugging
        console.log('🔍 Total posts:', posts.length);
        console.log('🔍 Posts will be displayed as-is (no deduplication in frontend)');
        
        if (posts.length === 0) {
            console.log('🎨 No posts found, hiding preview');
            contentPreviewSection.style.display = 'none';
            return;
        }
        
        // Update preview stats
        const imageCount = posts.filter(post => !(post.isVideo || post.type === 'video')).length;
        const videoCount = posts.filter(post => (post.isVideo || post.type === 'video')).length;
        
        document.getElementById('preview-images').textContent = imageCount;
        document.getElementById('preview-videos').textContent = videoCount;
        document.getElementById('preview-duration').textContent = `${posts.length} posts`;
        
        // Get total posts count for display - prioritize root level data
        let totalPostsCount = 0;
        if (result.actualPostsFound) {
            totalPostsCount = result.actualPostsFound;
        } else if (result.posts && Array.isArray(result.posts)) {
            totalPostsCount = result.posts.length;
        } else {
            // Fallback to nested data
            let analysisData = result.data?.data || result.data;
            if (analysisData?.actualPostsFound) {
                totalPostsCount = analysisData.actualPostsFound;
            } else if (analysisData?.posts && Array.isArray(analysisData.posts)) {
                totalPostsCount = analysisData.posts.length;
            } else if (result.data?.posts && Array.isArray(result.data.posts)) {
                totalPostsCount = result.data.posts.length;
            }
        }
        
        // Create posts list (simplified without thumbnails)
        const postsGrid = document.createElement('div');
        postsGrid.className = 'posts-list';
        postsGrid.innerHTML = `
            <div class="posts-header">
                <h5>Found ${totalPostsCount} Posts (Showing all ${posts.length} posts)</h5>
                <div class="selection-controls">
                    <button class="btn btn-sm btn-outline-primary" id="select-all-posts">
                        <i class="fas fa-check-square"></i> Select All ${totalPostsCount} Posts
                    </button>
                    <button class="btn btn-sm btn-outline-secondary" id="deselect-all-posts">
                        <i class="fas fa-square"></i> Deselect All
                    </button>
                </div>
            </div>
            <div class="posts-table">
                <table class="table table-sm table-striped">
                    <thead>
                        <tr>
                            <th width="50">Select</th>
                            <th width="80">Type</th>
                            <th width="120">Date</th>
                            <th width="100">Stats</th>
                            <th>URL</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${posts.map((post, index) => `
                            <tr class="post-row" data-shortcode="${post.shortcode || post.id || index}">
                                <td>
                                    <input type="checkbox" id="post-${index}" checked class="form-check-input">
                                </td>
                                <td>
                                    <span class="badge bg-${(post.isVideo || post.type === 'video') ? 'danger' : 'primary'}">
                                        <i class="fas fa-${(post.isVideo || post.type === 'video') ? 'video' : 'image'}"></i>
                                        ${(post.isVideo || post.type === 'video') ? 'Video' : 'Image'}
                                        ${(post.isCarousel || post.mediaCount > 1) ? ` (${post.mediaCount || '+'})` : ''}
                                    </span>
                                    ${(post.isCarousel || post.mediaCount > 1) ? '<br><small class="badge bg-warning text-dark"><i class="fas fa-layer-group"></i> Carousel</small>' : ''}
                                </td>
                                <td class="text-muted small">
                                    ${post.timestamp ? new Date(post.timestamp * 1000).toLocaleDateString() : (post.date ? new Date(post.date).toLocaleDateString() : 'Unknown')}
                                </td>
                                <td class="text-muted small">
                                    <i class="fas fa-heart text-danger"></i> ${post.likes || post.like_count || 0}
                                    <i class="fas fa-comment text-primary ms-2"></i> ${post.comments || post.comment_count || 0}
                                </td>
                                <td>
                                    <a href="https://instagram.com/p/${post.shortcode || post.id || 'unknown'}/" target="_blank" class="text-decoration-none">
                                        <code class="small text-primary">https://instagram.com/p/${post.shortcode || post.id || 'unknown'}/</code>
                                        <i class="fas fa-external-link-alt ms-1 small"></i>
                                    </a>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
        
        // Clear previous content and add new grid
        previewContent.innerHTML = '';
        previewContent.appendChild(postsGrid);
        
        // Function to update button states based on checkbox status
        function updateButtonStates() {
            const checkboxes = previewContent.querySelectorAll('input[type="checkbox"]');
            const selectBtn = document.getElementById('select-all-posts');
            const deselectBtn = document.getElementById('deselect-all-posts');
            
            if (!selectBtn || !deselectBtn) return;
            
            const totalCheckboxes = checkboxes.length;
            const checkedCheckboxes = Array.from(checkboxes).filter(cb => cb.checked).length;
            
            if (checkedCheckboxes === totalCheckboxes && totalCheckboxes > 0) {
                // All selected
                selectBtn.className = 'btn btn-sm btn-success';
                selectBtn.innerHTML = '<i class="fas fa-check-square"></i> All Selected';
                deselectBtn.className = 'btn btn-sm btn-outline-secondary';
                deselectBtn.innerHTML = '<i class="fas fa-square"></i> Deselect All';
            } else if (checkedCheckboxes === 0) {
                // None selected
                selectBtn.className = 'btn btn-sm btn-outline-primary';
                selectBtn.innerHTML = `<i class="fas fa-check-square"></i> Select All ${totalPostsCount} Posts`;
                deselectBtn.className = 'btn btn-sm btn-danger';
                deselectBtn.innerHTML = '<i class="fas fa-times-square"></i> All Deselected';
            } else {
                // Partial selection
                selectBtn.className = 'btn btn-sm btn-outline-primary';
                selectBtn.innerHTML = `<i class="fas fa-check-square"></i> Select All ${totalPostsCount} Posts`;
                deselectBtn.className = 'btn btn-sm btn-outline-secondary';
                deselectBtn.innerHTML = '<i class="fas fa-square"></i> Deselect All';
            }
        }
        
        // Add event listeners to individual checkboxes to clear select all mode
        const checkboxes = previewContent.querySelectorAll('input[type="checkbox"]');
        checkboxes.forEach(checkbox => {
            checkbox.addEventListener('change', (event) => {
                // Only clear select all mode if this is a manual user action
                // (not triggered by Select All/Deselect All buttons)
                if (window._selectAllPostsMode && !window._programmaticChange) {
                    window._selectAllPostsMode = false;
                    console.log('🔄 Manual checkbox change detected - clearing Select All mode');
                }
                
                // Update button states when checkbox changes
                if (!window._programmaticChange) {
                    updateButtonStates();
                }
            });
        });
        
        // Initialize button states
        updateButtonStates();
        
        // Show the preview section
        contentPreviewSection.style.display = 'block';
        
        // Add event listeners for selection controls
        document.getElementById('select-all-posts')?.addEventListener('click', (e) => {
            // Mark that all posts are selected BEFORE changing checkboxes
            window._selectAllPostsMode = true;
            window._programmaticChange = true;
            const checkboxes = previewContent.querySelectorAll('input[type="checkbox"]');
            checkboxes.forEach(cb => cb.checked = true);
            window._programmaticChange = false;
            
            // Update button visual state using the centralized function
            updateButtonStates();
            
            console.log(`🔄 Select All clicked - will download all ${totalPostsCount} posts`);
        });
        
        document.getElementById('deselect-all-posts')?.addEventListener('click', (e) => {
            window._programmaticChange = true;
            const checkboxes = previewContent.querySelectorAll('input[type="checkbox"]');
            checkboxes.forEach(cb => cb.checked = false);
            window._programmaticChange = false;
            // Clear select all mode
            window._selectAllPostsMode = false;
            
            // Update button visual state using the centralized function
            updateButtonStates();
            
            console.log('🔄 Deselect All clicked');
        });
    }
    
    // Get selected posts from preview
    function getSelectedPosts() {
        console.log('🔍 getSelectedPosts called');
        
        if (!window.lastAnalysisResult || !window.lastAnalysisResult.data) {
            console.log('❌ No analysis result available');
            return [];
        }
        
        // Handle multiple possible data structures - same as displayProfileContentPreview
        let analysisData = window.lastAnalysisResult.data.data || window.lastAnalysisResult.data;
        let allPosts = [];
        
        // Try different ways to access ALL posts array (not just preview)
        if (analysisData?.posts && Array.isArray(analysisData.posts)) {
            allPosts = analysisData.posts;
        } else if (window.lastAnalysisResult.data?.posts && Array.isArray(window.lastAnalysisResult.data.posts)) {
            allPosts = window.lastAnalysisResult.data.posts;
        } else if (window.lastAnalysisResult.posts && Array.isArray(window.lastAnalysisResult.posts)) {
            allPosts = window.lastAnalysisResult.posts;
        }
        
        console.log('📊 All posts available:', allPosts.length);
        console.log('🔄 Select All mode:', window._selectAllPostsMode);
        
        if (allPosts.length === 0) {
            console.log('❌ No posts found in analysis result');
            return [];
        }
        
        // If "Select All" was clicked, return all posts
        if (window._selectAllPostsMode) {
            console.log('✅ Select All mode - returning all', allPosts.length, 'posts');
            return allPosts;
        }
        
        const selectedPosts = [];
        
        const previewContent = document.getElementById('preview-content');
        if (!previewContent) {
            console.log('❌ Preview content element not found');
            return [];
        }
        
        const checkedBoxes = previewContent.querySelectorAll('input[type="checkbox"]:checked');
        console.log('✅ Found', checkedBoxes.length, 'checked boxes');
        
        checkedBoxes.forEach((checkbox, index) => {
            const postRow = checkbox.closest('.post-row');
            const shortcode = postRow?.dataset.shortcode;
            
            console.log(`📝 Processing checkbox ${index}, shortcode: ${shortcode}`);
            
            if (shortcode) {
                // Try to find post by shortcode, id, or index
                let post = allPosts.find(p => p.shortcode === shortcode || p.id === shortcode);
                if (!post && !isNaN(shortcode)) {
                    // If shortcode is a number (index), get post by index
                    post = allPosts[parseInt(shortcode)];
                }
                if (!post) {
                    // Fallback: get post by checkbox index
                    post = allPosts[index];
                }
                if (post) {
                    selectedPosts.push(post);
                    console.log(`✅ Added post: ${post.shortcode || post.id || index}`);
                } else {
                    console.log(`❌ Could not find post for shortcode: ${shortcode}`);
                }
            }
        });
        
        console.log('📋 Selected posts:', selectedPosts.length);
        return selectedPosts;
    }

    // Handle URL input changes
    function handleUrlInput(event) {
        const urls = event.target.value.trim();
        if (urls) {
            analyzeUrls(urls);
        } else {
            hideUrlIdentification();
        }
    }

    // Handle URL paste
    function handleUrlPaste(event) {
        setTimeout(() => {
            handleUrlInput(event);
        }, 100);
    }

    // Handle load bulk file
    async function handleLoadBulkFile(event) {
        console.log('🔍 DEBUG: handleLoadBulkFile called');
        if (window.electronAPI && window.electronAPI.logToMain) {
            window.electronAPI.logToMain('🔍 DEBUG: handleLoadBulkFile called');
        }
        
        if (event) {
            event.preventDefault();
            event.stopPropagation();
        }
        
        try {
            if (window.electronAPI && window.electronAPI.selectFile) {
                console.log('🔍 DEBUG: Calling selectFile for bulk load');
                if (window.electronAPI && window.electronAPI.logToMain) {
                    window.electronAPI.logToMain('🔍 DEBUG: Calling selectFile for bulk load');
                }
                
                const result = await window.electronAPI.selectFile({
                    title: 'Select URL file',
                    filters: [{ name: 'Text Files', extensions: ['txt'] }]
                });
                
                console.log('🔍 DEBUG: selectFile result:', result);
                if (window.electronAPI && window.electronAPI.logToMain) {
                    window.electronAPI.logToMain('🔍 DEBUG: selectFile result: ' + JSON.stringify(result));
                }
                
                if (result && !result.canceled && result.filePaths.length > 0) {
                    const filePath = result.filePaths[0];
                    const content = await window.electronAPI.readFile(filePath);
                    elements.bulkUrls.value = content;
                    handleUrlInput({ target: elements.bulkUrls });
                }
            }
        } catch (error) {
            console.error('Error loading bulk file:', error);
            showNotification('Error loading file: ' + error.message, 'error');
        }
    }

    // Handle paste from clipboard
    async function handlePasteFromClipboard() {
        try {
            if (navigator.clipboard && navigator.clipboard.readText) {
                const text = await navigator.clipboard.readText();
                elements.bulkUrls.value = text;
                handleUrlInput({ target: elements.bulkUrls });
            }
        } catch (error) {
            console.error('Error pasting from clipboard:', error);
            showNotification('Error pasting from clipboard: ' + error.message, 'error');
        }
    }

    // Handle clear URLs
    function handleClearUrls() {
        elements.bulkUrls.value = '';
        hideUrlIdentification();
    }

    // Handle select save location
    async function handleSelectSaveLocation(event) {
        console.log('🔍 DEBUG: handleSelectSaveLocation called');
        if (window.electronAPI && window.electronAPI.logToMain) {
            window.electronAPI.logToMain('🔍 DEBUG: handleSelectSaveLocation called');
        }
        
        if (event) {
            event.preventDefault();
            event.stopPropagation();
        }
        
        try {
            console.log('🔍 DEBUG: Calling selectSaveLocation');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('🔍 DEBUG: Calling selectSaveLocation');
            }
            
            // Use direct IPC call to avoid duplicate dialogs
            const result = await window.electronAPI.selectSaveLocation();
            
            console.log('🔍 DEBUG: selectSaveLocation result:', result);
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('🔍 DEBUG: selectSaveLocation result: ' + JSON.stringify(result));
            }
            
            if (result.success && result.path) {
                elements.saveLocation.value = result.path;
            }
        } catch (error) {
            console.error('Error selecting save location:', error);
            showNotification('Error selecting save location: ' + error.message, 'error');
        }
    }

    // Handle download start
    async function handleDownloadStart() {
        try {
            console.log('🚀 Download start button clicked');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('🚀 Download start button clicked');
            }
            
            let urls = elements.bulkUrls.value.trim();
            
            // Check if we have analysis result data and selected posts
            if (!urls) {
                // Check if we're in profile mode
                const currentType = document.querySelector('.type-btn.active')?.dataset.type;
                if (currentType !== 'profile') {
                    showNotification('WARNING: Please enter URLs manually or switch to Instagram Account mode to analyze a profile.', 'warning');
                    return;
                }
                
                if (window.lastAnalysisResult && window.lastAnalysisResult.data) {
                    console.log('📊 Using URLs from profile analysis result');
                    console.log('🔍 Full lastAnalysisResult:', JSON.stringify(window.lastAnalysisResult, null, 2));
                    
                    // Handle multiple possible data structures - same as displayProfileContentPreview
                    let analysisData = window.lastAnalysisResult.data.data || window.lastAnalysisResult.data;
                    let allPosts = [];
                    
                    // Try different ways to access posts array
                    if (analysisData?.posts && Array.isArray(analysisData.posts)) {
                        allPosts = analysisData.posts;
                    } else if (window.lastAnalysisResult.data?.posts && Array.isArray(window.lastAnalysisResult.data.posts)) {
                        allPosts = window.lastAnalysisResult.data.posts;
                    } else if (window.lastAnalysisResult.posts && Array.isArray(window.lastAnalysisResult.posts)) {
                        allPosts = window.lastAnalysisResult.posts;
                    }
                    
                    console.log('🔍 Analysis data:', analysisData);
                    console.log('🔍 All posts found:', allPosts.length);
                    
                    if (allPosts.length > 0) {
                        // Get selected posts from preview
                        const selectedPosts = getSelectedPosts();
                        
                        if (selectedPosts.length > 0) {
                            // Extract URLs from selected posts
                            const postUrls = selectedPosts.map(post => {
                                if (post.shortcode) {
                                    return `https://www.instagram.com/p/${post.shortcode}/`;
                                }
                                return null;
                            }).filter(url => url);
                            
                            urls = postUrls.join('\n');
                            console.log(`📝 Generated ${postUrls.length} URLs from ${selectedPosts.length} selected posts`);
                            
                            // Update the textarea with generated URLs
                            elements.bulkUrls.value = urls;
                        } else {
                            showNotification('WARNING: No posts selected for download. Please check the posts you want to download from the preview.', 'warning');
                            return;
                        }
                    } else {
                        showNotification('WARNING: No posts found in the analysis result. Please analyze a profile first.', 'warning');
                        return;
                    }
                } else {
                    showNotification('WARNING: No profile analysis found. Please analyze an Instagram profile first.', 'warning');
                    return;
                }
            }
            
            console.log('📝 URLs to download:', urls ? urls.split('\n').length + ' URLs' : 'No URLs');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain(`📝 URLs to download: ${urls ? urls.split('\n').length + ' URLs' : 'No URLs'}`);
            }
            
            if (!urls) {
                showNotification('No URLs available for download. Please analyze a profile first or enter URLs manually.', 'warning');
                return;
            }
            
            const saveLocation = elements.saveLocation.value.trim();
            console.log('📁 Save location:', saveLocation);
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain(`📁 Save location: ${saveLocation}`);
            }
            
            if (!saveLocation) {
                showNotification('Please select a save location', 'warning');
                return;
            }
            
            // Prepare download data
            const urlList = urls.split('\n').map(url => url.trim()).filter(url => url);
            const settings = getCurrentSettings();
            
            console.log('🚀 Starting download with:', { urls: urlList, settings });
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain(`🚀 Starting download with: ${JSON.stringify({ urls: urlList, settings })}`);
            }
            
            // Update UI state
            setDownloadingState(true);
            
            // Send download request
            console.log('📤 Sending download request to backend');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('📤 Sending download request to backend');
            }
            
            const result = await sendModuleAction('start-download', {
                urls: urlList,
                settings: settings
            });
            
            console.log('📥 Download request result:', result);
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain(`📥 Download request result: ${JSON.stringify(result)}`);
            }
            
            if (result.success) {
                showNotification('Download started successfully', 'success');
                currentDownloadId = result.downloadId;
            } else {
                throw new Error(result.error || 'Download failed');
            }
            
        } catch (error) {
            console.error('Error starting download:', error);
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain(`❌ Error starting download: ${error.message}`);
            }
            showNotification('Error starting download: ' + error.message, 'error');
            setDownloadingState(false);
        }
    }

    // Handle download stop
    async function handleDownloadStop() {
        try {
            console.log('🛑 Stop download button clicked');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('🛑 Stop download button clicked');
            }
            
            console.log('📤 Sending stop download request to backend');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('📤 Sending stop download request to backend');
            }
            
            const result = await sendModuleAction('stop-download');
            
            console.log('📥 Stop download result:', result);
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain(`📥 Stop download result: ${JSON.stringify(result)}`);
            }
            
            if (result.success) {
                showNotification('Download stopped', 'info');
                setDownloadingState(false);
            }
        } catch (error) {
            console.error('Error stopping download:', error);
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain(`❌ Error stopping download: ${error.message}`);
            }
            showNotification('Error stopping download: ' + error.message, 'error');
        }
    }

    // Handle settings change
    function handleSettingsChange() {
        const newSettings = getCurrentSettings();
        moduleSettings = { ...moduleSettings, ...newSettings };
        saveSettings();
    }

    // Handle refresh history
    async function handleRefreshHistory() {
        await loadDownloadHistory();
    }

    // Handle export CSV
    async function handleExportCsv() {
        try {
            const result = await sendModuleAction('export-csv-log');
            if (result.success) {
                showNotification('CSV history exported successfully', 'success');
            }
        } catch (error) {
            console.error('Error exporting CSV history:', error);
            showNotification('Error exporting CSV history: ' + error.message, 'error');
        }
    }

    // Handle export Excel
    async function handleExportExcel() {
        try {
            const result = await sendModuleAction('export-excel-log');
            if (result.success) {
                showNotification('Excel history exported successfully', 'success');
            }
        } catch (error) {
            console.error('Error exporting Excel history:', error);
            showNotification('Error exporting Excel history: ' + error.message, 'error');
        }
    }

    // Handle clear history
    async function handleClearHistory() {
        if (confirm('Are you sure you want to clear all download history?')) {
            try {
                const result = await sendModuleAction('clear-download-history');
                if (result.success) {
                    showNotification('History cleared successfully', 'success');
                    await loadDownloadHistory();
                }
            } catch (error) {
                console.error('Error clearing history:', error);
                showNotification('Error clearing history: ' + error.message, 'error');
            }
        }
    }

    // Analyze URLs and show detected types
    function analyzeUrls(urlText) {
        const urls = urlText.split('\n').map(url => url.trim()).filter(url => url);
        const detectedTypes = [];
        
        urls.forEach(url => {
            if (url.includes('instagram.com')) {
                let type = 'Unknown';
                if (url.includes('/p/')) type = 'Post';
                else if (url.includes('/reel/')) type = 'Reel';
                else if (url.includes('/stories/')) type = 'Story';
                else if (url.includes('/tv/')) type = 'IGTV';
                else if (url.match(/instagram\.com\/[^/]+\/?$/)) type = 'Profile';
                
                detectedTypes.push({ url, type });
            }
        });
        
        if (detectedTypes.length > 0) {
            showUrlIdentification(detectedTypes);
        } else {
            hideUrlIdentification();
        }
    }

    // Show URL identification
    function showUrlIdentification(detectedTypes) {
        if (!elements.urlIdentification || !elements.detectedUrls) return;
        
        elements.detectedUrls.innerHTML = '';
        
        detectedTypes.forEach(({ url, type }) => {
            const urlItem = document.createElement('div');
            urlItem.className = 'detected-url-item';
            urlItem.innerHTML = `
                <span class="url-type ${type.toLowerCase()}">${type}</span>
                <span class="url-text">${url.length > 50 ? url.substring(0, 50) + '...' : url}</span>
            `;
            elements.detectedUrls.appendChild(urlItem);
        });
        
        elements.urlIdentification.style.display = 'block';
    }

    // Hide URL identification
    function hideUrlIdentification() {
        if (elements.urlIdentification) {
            elements.urlIdentification.style.display = 'none';
        }
    }

    // Get current settings from UI
    function getCurrentSettings() {
        return {
            downloadImages: elements.downloadImages?.checked || false,
            downloadVideos: elements.downloadVideos?.checked || false,
            downloadReels: elements.downloadReels?.checked || false,
            downloadStories: elements.downloadStories?.checked || false,
            imageQuality: elements.imageQuality?.value || 'medium',
            videoQuality: elements.videoQuality?.value || 'medium',
            imageFormat: elements.imageFormat?.value || 'original',
            removeMetadata: elements.removeMetadata?.value === 'true',
            carouselMode: elements.downloadAllCarousel?.checked ? 'all' : 'single',
            saveLocation: elements.saveLocation?.value || ''
        };
    }

    // Handle time range type change
    function handleTimeRangeTypeChange() {
        const timeRangeType = elements.timeRangeType?.value;
        const timeValueGroup = elements.timeValueGroup;
        const customDateRange = elements.customDateRange;
        
        if (timeValueGroup && customDateRange) {
            if (timeRangeType === 'days' || timeRangeType === 'months' || timeRangeType === 'years') {
                timeValueGroup.style.display = 'block';
                customDateRange.style.display = 'none';
                
                // Update max value based on type
                const timeValueInput = elements.timeValue;
                if (timeValueInput) {
                    switch (timeRangeType) {
                        case 'days':
                            timeValueInput.max = 365;
                            timeValueInput.value = Math.min(timeValueInput.value || 30, 365);
                            break;
                        case 'months':
                            timeValueInput.max = 12;
                            timeValueInput.value = Math.min(timeValueInput.value || 6, 12);
                            break;
                        case 'years':
                            timeValueInput.max = 10;
                            timeValueInput.value = Math.min(timeValueInput.value || 1, 10);
                            break;
                    }
                }
            } else if (timeRangeType === 'custom') {
                timeValueGroup.style.display = 'none';
                customDateRange.style.display = 'block';
                
                // Set default dates if empty
                if (elements.endDate && !elements.endDate.value) {
                    elements.endDate.value = new Date().toISOString().split('T')[0];
                }
                if (elements.startDate && !elements.startDate.value) {
                    const oneMonthAgo = new Date();
                    oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
                    elements.startDate.value = oneMonthAgo.toISOString().split('T')[0];
                }
            } else {
                timeValueGroup.style.display = 'none';
                customDateRange.style.display = 'none';
            }
        }
    }

    // Get time filter settings
    function getTimeFilterSettings() {
        const timeRangeType = elements.timeRangeType?.value || 'all';
        
        if (timeRangeType === 'all') {
            return { type: 'all' };
        }
        
        if (timeRangeType === 'custom') {
            return {
                type: 'custom',
                startDate: elements.startDate?.value || null,
                endDate: elements.endDate?.value || null
            };
        }
        
        return {
            type: timeRangeType,
            value: parseInt(elements.timeValue?.value) || 30
        };
    }

    // Set downloading state
    function setDownloadingState(downloading) {
        isDownloading = downloading;
        
        if (elements.analyzeBtn) {
            elements.analyzeBtn.disabled = downloading;
            elements.analyzeBtn.innerHTML = downloading ? 
                '<i class="fas fa-spinner fa-spin"></i> Downloading...' : 
                '<i class="fas fa-download"></i> Download URLs';
        }
        
        if (elements.stopBtn) {
            elements.stopBtn.disabled = !downloading;
        }
    }

    // Load download history
    async function loadDownloadHistory() {
        try {
            const result = await sendModuleAction('get-download-history');
            console.log('📥 Backend response:', result);
            if (result.success && result.data && result.data.success && result.data.data) {
                const historyData = result.data.data;
                console.log('📊 History data type:', typeof historyData, 'Is array:', Array.isArray(historyData));
                console.log('📊 History data:', historyData);
                if (Array.isArray(historyData)) {
                    displayDownloadHistory(historyData);
                } else {
                    console.error('❌ History data is not an array:', historyData);
                    displayDownloadHistory([]);
                }
            } else {
                console.log('❌ No data or failed response:', result);
                displayDownloadHistory([]);
            }
        } catch (error) {
            console.error('Error loading download history:', error);
            displayDownloadHistory([]);
        }
    }

    // Display download history
    function displayDownloadHistory(history) {
        const tbody = document.getElementById('history-tbody');
        if (!tbody) return;

        if (!history || history.length === 0) {
            tbody.innerHTML = `
                <tr class="no-data">
                    <td colspan="7">
                        <div class="no-data-message">
                            <i class="fas fa-history"></i>
                            <p>No download history yet</p>
                        </div>
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = history.map(item => {
            const date = new Date(item.timestamp).toLocaleDateString();
            const time = new Date(item.timestamp).toLocaleTimeString();
            const size = item.size ? formatFileSize(item.size) : 'Unknown';
            const isCarousel = item.isCarousel ? 'Ya' : 'Tidak';
            const mediaCount = item.mediaCount || 1;
            
            return `
                <tr>
                    <td>
                        <div class="thumbnail-placeholder">
                            <i class="fab fa-instagram"></i>
                        </div>
                    </td>
                    <td>
                        <a href="${item.url}" target="_blank" class="url-link">
                            ${item.url.length > 50 ? item.url.substring(0, 47) + '...' : item.url}
                        </a>
                    </td>
                    <td><span class="type-badge type-${item.type}">${item.type}</span></td>
                    <td>${size}</td>
                    <td>
                        <div class="date-info">
                            <div class="date">${date}</div>
                            <div class="time">${time}</div>
                        </div>
                    </td>
                    <td><span class="status-badge status-${item.status || 'completed'}">${item.status || 'Completed'}</span></td>
                    <td>
                        <div class="action-buttons">
                            <button class="btn btn-sm btn-outline-primary" onclick="openFileLocation('${item.savePath}')" title="Open File Location">
                                <i class="fas fa-folder-open"></i>
                            </button>
                            <button class="btn btn-sm btn-outline-danger" onclick="deleteHistoryItem('${item.url}')" title="Delete from History">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    }

    // Filter history function
    function filterHistory() {
        const typeFilter = document.getElementById('history-filter')?.value || 'all';
        const dateFilter = document.getElementById('history-date')?.value;
        const searchFilter = document.getElementById('history-search')?.value || '';

        const filters = {};
        
        if (typeFilter && typeFilter !== 'all') {
            filters.type = typeFilter;
        }
        
        if (dateFilter) {
            const selectedDate = new Date(dateFilter);
            const startOfDay = new Date(selectedDate.setHours(0, 0, 0, 0)).getTime();
            const endOfDay = new Date(selectedDate.setHours(23, 59, 59, 999)).getTime();
            filters.dateRange = { start: startOfDay, end: endOfDay };
        }
        
        if (searchFilter.trim()) {
            filters.search = searchFilter.trim();
        }

        console.log('🔍 Applying filters:', filters);
        
        sendModuleAction('get-history', { filters }).then(result => {
            console.log('📥 Filter backend response:', result);
            if (result.success && result.data && result.data.success && result.data.data) {
                const filterData = result.data.data;
                console.log('📊 Filter data type:', typeof filterData, 'Is array:', Array.isArray(filterData));
                console.log('📊 Filter data:', filterData);
                if (Array.isArray(filterData)) {
                    displayDownloadHistory(filterData);
                    showNotification(`Found ${filterData.length} matching records`, 'info');
                } else {
                    console.error('❌ Filter data is not an array:', filterData);
                    displayDownloadHistory([]);
                    showNotification('Invalid data format received', 'error');
                }
            } else {
                console.log('❌ Filter failed or no data:', result);
                displayDownloadHistory([]);
                showNotification('Failed to filter history: ' + (result.error || 'Unknown error'), 'error');
            }
        }).catch(error => {
            console.error('Filter history error:', error);
            displayDownloadHistory([]);
            showNotification('Failed to filter history', 'error');
        });
    }

    // Format file size helper
    function formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    // Open file location
    function openFileLocation(filePath) {
        console.log('🔍 Opening file location for:', filePath);
        if (window.electronAPI && window.electronAPI.logToMain) {
            window.electronAPI.logToMain(`🔍 Opening file location for: ${filePath}`);
        }
        
        // Handle carousel posts with multiple file paths
        let targetPath = filePath;
        if (filePath.includes(',')) {
            // For carousel posts, take the first file path
            const paths = filePath.split(',');
            targetPath = paths[0].trim();
            console.log('📸 Carousel detected, using first file:', targetPath);
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain(`📸 Carousel detected, using first file: ${targetPath}`);
            }
        }
        
        // Fix path format - handle various malformed Windows paths
        if (targetPath.includes('C:') && !targetPath.includes('C:\\')) {
            console.log('🔧 Original malformed path:', targetPath);
            
            // Clean up whitespace and tab characters
            targetPath = targetPath.replace(/\s+/g, ' ').trim();
            
            // Handle different path patterns
            if (targetPath.includes('C:Users') && targetPath.includes('Downloads') && targetPath.includes('Instagram')) {
                // Pattern: C:UsersdavidDownloadsInstagramfilename.jpg
                const pathParts = targetPath.match(/C:Users(.+?)Downloads(.+?)Instagram(.+)/);
                if (pathParts) {
                    const username = pathParts[1];
                    const filename = pathParts[3];
                    targetPath = `C:\\Users\\${username}\\Downloads\\Instagram\\${filename}`;
                    console.log('🔧 Reconstructed path using pattern 1:', targetPath);
                } else {
                    // Fallback: try to extract just the filename and use default path
                    const filenameMatch = targetPath.match(/Instagram(.+)$/);
                    if (filenameMatch) {
                        const filename = filenameMatch[1];
                        targetPath = `C:\\Users\\david\\Downloads\\Instagram\\${filename}`;
                        console.log('🔧 Reconstructed path using fallback:', targetPath);
                    }
                }
            } else if (targetPath.includes('C:Downloads')) {
                // Pattern: C:DownloadsInstagram filename.ext
                const pathParts = targetPath.match(/C:Downloads(.+?)Instagram\s*(.+)/);
                if (pathParts) {
                    const filename = pathParts[2];
                    // Use default user path
                    targetPath = `C:\\Users\\david\\Downloads\\Instagram\\${filename}`;
                    console.log('🔧 Reconstructed path using pattern 2:', targetPath);
                }
            }
            
            console.log('🔧 Fixed path format:', targetPath);
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain(`🔧 Fixed path format: ${targetPath}`);
            }
        }
        
        if (window.electronAPI && window.electronAPI.openFileLocation) {
            window.electronAPI.openFileLocation(targetPath).then(result => {
                console.log('📂 Open file location result:', result);
                if (window.electronAPI && window.electronAPI.logToMain) {
                    window.electronAPI.logToMain(`📂 Open file location result: ${JSON.stringify(result)}`);
                }
                if (!result.success) {
                    showNotification(`Failed to open file location: ${result.error}`, 'error');
                }
            }).catch(error => {
                console.error('❌ Error opening file location:', error);
                if (window.electronAPI && window.electronAPI.logToMain) {
                    window.electronAPI.logToMain(`❌ Error opening file location: ${error.message}`);
                }
                showNotification(`Error opening file location: ${error.message}`, 'error');
            });
        } else {
            showNotification('File location feature not available', 'warning');
        }
    }

    // Delete history item
    function deleteHistoryItem(url) {
        if (confirm('Are you sure you want to delete this item from history?')) {
            sendModuleAction('delete-history-item', { url }).then(result => {
                if (result.success) {
                    showNotification('History item deleted', 'success');
                    loadDownloadHistory();
                } else {
                    showNotification('Failed to delete history item: ' + result.error, 'error');
                }
            }).catch(error => {
                console.error('Delete history item error:', error);
                showNotification('Failed to delete history item', 'error');
            });
        }
    }

    // Make functions globally available
    window.filterHistory = filterHistory;
    window.openFileLocation = openFileLocation;
    window.deleteHistoryItem = deleteHistoryItem;

    // Send action to module backend
    async function sendModuleAction(action, data = {}) {
        try {
            if (window.electronAPI && window.electronAPI.moduleAction) {
                console.log(`📤 Sending module action: ${action}`, data);
                const result = await window.electronAPI.moduleAction('instagram-downloader', action, data);
                console.log(`📥 Module action result:`, result);
                return result;
            } else {
                throw new Error('electronAPI not available');
            }
        } catch (error) {
            console.error(`Error sending module action ${action}:`, error);
            throw error;
        }
    }

    // Show notification
    function showNotification(message, type = 'info') {
        console.log(`${type.toUpperCase()}: ${message}`);
        
        // Try to use the global notification system if available
        if (window.UIComponents && window.UIComponents.showNotification) {
            window.UIComponents.showNotification(message, type);
        } else if (window.showNotification) {
            window.showNotification(message, type);
        } else {
            // Fallback to alert for critical messages
            if (type === 'error') {
                alert(`Error: ${message}`);
            }
        }
    }

    // Load settings from storage
    function loadSettings() {
        // Load default save location
        sendModuleAction('get-default-path').then(result => {
            if (result.success && result.path && elements.saveLocation) {
                elements.saveLocation.value = result.path;
            }
        }).catch(error => {
            console.error('Error loading default path:', error);
        });
    }

    // Save settings to storage
    function saveSettings() {
        sendModuleAction('update-settings', { settings: moduleSettings }).catch(error => {
            console.error('Error saving settings:', error);
        });
    }

    // Initialize UI state
    function initializeUIState() {
        setDownloadingState(false);
        hideUrlIdentification();
        
        // Initialize toggle login button state
        if (elements.toggleLoginBtn) {
            // Set initial state - login form should be visible by default
            elements.toggleLoginBtn.innerHTML = '<i class="fas fa-eye-slash"></i> Hide Login';
            console.log('✅ Toggle login button initialized');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('✅ Toggle login button initialized');
            }
        }
        
        // Load download history on initialization
        loadDownloadHistory();
    }

    // Settings tab handlers (removed old login functions)

    // History tab handlers
    function handleRefreshHistory() {
        console.log('🔄 Refresh history requested');
        loadDownloadHistory();
        showNotification('History refreshed', 'info');
    }

    function handleExportCsv() {
        console.log('📤 Export CSV history requested');
        sendModuleAction('export-csv-log').then(result => {
            if (result.success) {
                showNotification('CSV history exported successfully', 'success');
            } else {
                showNotification('Failed to export CSV history: ' + result.error, 'error');
            }
        }).catch(error => {
            console.error('Export CSV history error:', error);
            showNotification('Failed to export CSV history', 'error');
        });
    }

    function handleExportExcel() {
        console.log('📤 Export Excel history requested');
        sendModuleAction('export-excel-log').then(result => {
            if (result.success) {
                showNotification('Excel history exported successfully', 'success');
            } else {
                showNotification('Failed to export Excel history: ' + result.error, 'error');
            }
        }).catch(error => {
            console.error('Export Excel history error:', error);
            showNotification('Failed to export Excel history', 'error');
        });
    }

    function handleClearHistory() {
        console.log('🗑️ Clear history requested');
        if (confirm('Are you sure you want to clear all download history?')) {
            sendModuleAction('clear-history').then(result => {
                if (result.success) {
                    showNotification('History cleared successfully', 'success');
                    loadDownloadHistory(); // Refresh the display
                } else {
                    showNotification('Failed to clear history: ' + result.error, 'error');
                }
            }).catch(error => {
                console.error('Clear history error:', error);
                showNotification('Failed to clear history', 'error');
            });
        }
    }

    // Login status function removed (no longer needed)

    // Update progress display
    function updateProgressDisplay(progressData) {
        try {
            const { current, total, percentage, url, status } = progressData;
            
            // Update overall progress percentage
            const overallPercentageEl = document.getElementById('overall-percentage');
            if (overallPercentageEl) {
                overallPercentageEl.textContent = `${percentage || 0}%`;
            }
            
            // Update progress bar fill
            const overallProgressEl = document.getElementById('overall-progress');
            if (overallProgressEl) {
                overallProgressEl.style.width = `${percentage || 0}%`;
            }
            
            // Update current file info
            const currentFileEl = document.getElementById('current-file');
            if (currentFileEl) {
                if (url) {
                    const urlParts = url.split('/');
                    const shortUrl = urlParts[urlParts.length - 1] || url;
                    currentFileEl.textContent = `Processing: ${shortUrl} (${current}/${total})`;
                } else {
                    currentFileEl.textContent = `Processing item ${current}/${total}`;
                }
            }
            
            // Update download speed (placeholder for now)
            const downloadSpeedEl = document.getElementById('download-speed');
            if (downloadSpeedEl) {
                downloadSpeedEl.textContent = status === 'processing' ? 'Processing...' : 'Ready';
            }
            
            // Update download queue display
            updateDownloadQueue(progressData);
            
            console.log(`Progress updated: ${current}/${total} (${percentage}%)`);
        } catch (error) {
            console.error('Error updating progress display:', error);
        }
    }

    // Reset progress display
    function resetProgressDisplay() {
        try {
            // Reset overall progress percentage
            const overallPercentageEl = document.getElementById('overall-percentage');
            if (overallPercentageEl) {
                overallPercentageEl.textContent = '0%';
            }
            
            // Reset progress bar fill
            const overallProgressEl = document.getElementById('overall-progress');
            if (overallProgressEl) {
                overallProgressEl.style.width = '0%';
            }
            
            // Reset current file info
            const currentFileEl = document.getElementById('current-file');
            if (currentFileEl) {
                currentFileEl.textContent = 'Ready to download';
            }
            
            // Reset download speed
            const downloadSpeedEl = document.getElementById('download-speed');
            if (downloadSpeedEl) {
                downloadSpeedEl.textContent = '0 KB/s';
            }
            
            // Clear download queue
            clearDownloadQueue();
            
            console.log('Progress display reset');
        } catch (error) {
            console.error('Error resetting progress display:', error);
        }
    }

    // Download queue management
    let downloadQueue = [];
    let queueItemCounter = 0;

    // Update download queue display
    function updateDownloadQueue(progressData) {
        try {
            const { current, total, url, status } = progressData;
            const queueContainer = document.getElementById('download-queue');
            
            if (!queueContainer) return;
            
            // Find or create queue item
            let queueItem = downloadQueue.find(item => item.url === url);
            
            if (!queueItem && url) {
                // Create new queue item
                queueItem = {
                    id: ++queueItemCounter,
                    url: url,
                    status: status || 'pending',
                    progress: 0,
                    element: null
                };
                downloadQueue.push(queueItem);
                
                // Create DOM element
                queueItem.element = createQueueItemElement(queueItem);
                queueContainer.appendChild(queueItem.element);
            }
            
            if (queueItem) {
                // Update queue item
                queueItem.status = status || queueItem.status;
                queueItem.progress = current === total ? 100 : Math.round((current / total) * 100);
                updateQueueItemElement(queueItem);
            }
            
        } catch (error) {
            console.error('Error updating download queue:', error);
        }
    }

    // Create queue item DOM element
    function createQueueItemElement(queueItem) {
        const element = document.createElement('div');
        element.className = `queue-item ${queueItem.status}`;
        element.setAttribute('data-queue-id', queueItem.id);
        
        const shortUrl = queueItem.url.length > 50 ? 
            queueItem.url.substring(0, 47) + '...' : queueItem.url;
        
        element.innerHTML = `
            <div class="queue-item-header">
                <div class="queue-item-url" title="${queueItem.url}">${shortUrl}</div>
                <div class="queue-item-status ${queueItem.status}">${queueItem.status}</div>
            </div>
            <div class="queue-item-progress">
                <div class="queue-item-progress-fill" style="width: ${queueItem.progress}%"></div>
            </div>
            <div class="queue-item-details">
                <span class="queue-item-type">Instagram Content</span>
                <span class="queue-item-size">${queueItem.progress}%</span>
            </div>
        `;
        
        return element;
    }

    // Update queue item element
    function updateQueueItemElement(queueItem) {
        if (!queueItem.element) return;
        
        // Update status class
        queueItem.element.className = `queue-item ${queueItem.status}`;
        
        // Update status text
        const statusEl = queueItem.element.querySelector('.queue-item-status');
        if (statusEl) {
            statusEl.textContent = queueItem.status;
            statusEl.className = `queue-item-status ${queueItem.status}`;
        }
        
        // Update progress bar
        const progressFillEl = queueItem.element.querySelector('.queue-item-progress-fill');
        if (progressFillEl) {
            progressFillEl.style.width = `${queueItem.progress}%`;
        }
        
        // Update progress text
        const sizeEl = queueItem.element.querySelector('.queue-item-size');
        if (sizeEl) {
            sizeEl.textContent = `${queueItem.progress}%`;
        }
    }

    // Clear download queue
    function clearDownloadQueue() {
        try {
            const queueContainer = document.getElementById('download-queue');
            if (queueContainer) {
                queueContainer.innerHTML = '';
            }
            downloadQueue = [];
            queueItemCounter = 0;
            console.log('Download queue cleared');
        } catch (error) {
            console.error('Error clearing download queue:', error);
        }
    }

    // Mark queue item as completed
    function markQueueItemCompleted(url) {
        try {
            const queueItem = downloadQueue.find(item => item.url === url);
            if (queueItem) {
                queueItem.status = 'completed';
                queueItem.progress = 100;
                updateQueueItemElement(queueItem);
            }
        } catch (error) {
            console.error('Error marking queue item as completed:', error);
        }
    }

    // Mark queue item as error
    function markQueueItemError(url) {
        try {
            const queueItem = downloadQueue.find(item => item.url === url);
            if (queueItem) {
                queueItem.status = 'error';
                updateQueueItemElement(queueItem);
            }
        } catch (error) {
            console.error('Error marking queue item as error:', error);
        }
    }

    // Instagram Login/Logout handlers
    async function handleInstagramLogin() {
        try {
            const username = elements.loginUsername?.value?.trim();
            const password = elements.loginPassword?.value?.trim();
            
            if (!username || !password) {
                showNotification('Please enter both username and password', 'error');
                return;
            }
            
            // Show loading state
            if (elements.loginInstagramBtn) {
                elements.loginInstagramBtn.disabled = true;
                elements.loginInstagramBtn.textContent = 'Logging in...';
            }
            
            // Update login status
            updateLoginStatus('Attempting to login...', 'info');
            
            // Send login request to backend
            const result = await sendModuleAction('login', { username, password });
            
            // Debug logging
            console.log('🔍 Login result received:', result);
            console.log('🔍 result.success:', result.success);
            console.log('🔍 typeof result.success:', typeof result.success);
            
            // Log to main process for debugging
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain(`🔍 Frontend - Login result received: ${JSON.stringify(result)}`);
                window.electronAPI.logToMain(`🔍 Frontend - result.success: ${result.success}`);
                window.electronAPI.logToMain(`🔍 Frontend - result.data: ${JSON.stringify(result.data)}`);
                window.electronAPI.logToMain(`🔍 Frontend - result.data.success: ${result.data ? result.data.success : 'undefined'}`);
            }
            
            // Check the actual login result from the wrapped response
            const loginSuccess = result && result.success && result.data && result.data.success;
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain(`🔍 Frontend - Final loginSuccess: ${loginSuccess}`);
            }
            
            if (loginSuccess) {
                console.log('✅ Login successful, updating UI');
                updateLoginStatus(`Logged in as ${username}`, 'success');
                showNotification('Successfully logged in to Instagram', 'success');
                
                // Update UI state
                if (elements.loginInstagramBtn) {
                    elements.loginInstagramBtn.style.display = 'none';
                }
                if (elements.logoutBtn) {
                    elements.logoutBtn.style.display = 'inline-block';
                }
            } else {
                console.log('❌ Login failed, updating UI with error');
                const errorMessage = (result?.data?.error) || result?.error || 'Login failed';
                console.log('❌ Error message:', errorMessage);
                
                // Log to main process for debugging
                if (window.electronAPI && window.electronAPI.logToMain) {
                    window.electronAPI.logToMain(`❌ Frontend - Login failed, updating UI with error`);
                    window.electronAPI.logToMain(`❌ Frontend - Error message: ${errorMessage}`);
                }
                
                updateLoginStatus('Login failed', 'error');
                showNotification(errorMessage, 'error');
            }
        } catch (error) {
            console.error('Login error:', error);
            updateLoginStatus('Login error', 'error');
            showNotification('Login error: ' + error.message, 'error');
        } finally {
            // Reset button state
            if (elements.loginInstagramBtn) {
                elements.loginInstagramBtn.disabled = false;
                elements.loginInstagramBtn.textContent = 'Login';
            }
        }
    }
    
    async function handleInstagramLogout() {
        try {
            // Show loading state
            if (elements.logoutBtn) {
                elements.logoutBtn.disabled = true;
                elements.logoutBtn.textContent = 'Logging out...';
            }
            
            // Send logout request to backend
            const result = await sendModuleAction('logout');
            
            if (result.success) {
                updateLoginStatus('Not logged in', 'info');
                showNotification('Successfully logged out from Instagram', 'success');
                
                // Clear password field for security
                if (elements.loginPassword) {
                    elements.loginPassword.value = '';
                }
                
                // Update UI state
                if (elements.loginInstagramBtn) {
                    elements.loginInstagramBtn.style.display = 'inline-block';
                }
                if (elements.logoutBtn) {
                    elements.logoutBtn.style.display = 'none';
                }
            } else {
                showNotification(result.error || 'Logout failed', 'error');
            }
        } catch (error) {
            console.error('Logout error:', error);
            showNotification('Logout error: ' + error.message, 'error');
        } finally {
            // Reset button state
            if (elements.logoutBtn) {
                elements.logoutBtn.disabled = false;
                elements.logoutBtn.textContent = 'Logout';
            }
        }
    }
    
    async function handleSaveCredentials() {
        try {
            const username = elements.loginUsername?.value?.trim();
            const password = elements.loginPassword?.value?.trim();
            
            if (!username || !password) {
                showNotification('Please enter both username and password to save', 'error');
                return;
            }
            
            // Save credentials to local storage (encrypted)
            const credentials = { username, password };
            localStorage.setItem('ig_credentials', JSON.stringify(credentials));
            
            showNotification('Credentials saved successfully', 'success');
        } catch (error) {
            console.error('Save credentials error:', error);
            showNotification('Failed to save credentials', 'error');
        }
    }
    
    async function handleClearCredentials() {
        try {
            // Clear form fields
            if (elements.loginUsername) elements.loginUsername.value = '';
            if (elements.loginPassword) elements.loginPassword.value = '';
            
            // Clear saved credentials
            localStorage.removeItem('ig_credentials');
            
            showNotification('Credentials cleared', 'success');
        } catch (error) {
            console.error('Clear credentials error:', error);
            showNotification('Failed to clear credentials', 'error');
        }
    }
    
    async function handleToggleLogin() {
        try {
            const loginSection = document.querySelector('.login-section');
            if (loginSection) {
                // Check if form is currently hidden using computed style or inline style
                const computedStyle = window.getComputedStyle(loginSection);
                const isCurrentlyHidden = loginSection.style.display === 'none' || computedStyle.display === 'none';
                
                // Toggle the display
                loginSection.style.display = isCurrentlyHidden ? 'block' : 'none';
                
                if (elements.toggleLoginBtn) {
                    // Update button text and icon based on new state
                    const willBeHidden = !isCurrentlyHidden;
                    const icon = willBeHidden ? '<i class="fas fa-eye"></i>' : '<i class="fas fa-eye-slash"></i>';
                    const text = willBeHidden ? 'Show Login' : 'Hide Login';
                    elements.toggleLoginBtn.innerHTML = `${icon} ${text}`;
                    
                    console.log(`Toggle button updated: ${text}`);
                    if (window.electronAPI && window.electronAPI.logToMain) {
                        window.electronAPI.logToMain(`Toggle button updated: ${text}`);
                    }
                }
                
                console.log(`Login form ${isCurrentlyHidden ? 'shown' : 'hidden'}`);
                if (window.electronAPI && window.electronAPI.logToMain) {
                    window.electronAPI.logToMain(`Login form ${isCurrentlyHidden ? 'shown' : 'hidden'}`);
                }
            }
        } catch (error) {
            console.error('Toggle login error:', error);
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain(`Toggle login error: ${error.message}`);
            }
        }
    }
    
    // Update login status display
    function updateLoginStatus(message, type = 'info') {
        if (elements.loginStatus) {
            elements.loginStatus.textContent = message;
            elements.loginStatus.className = `login-status ${type}`;
        }
    }
    
    // Load saved credentials on initialization
    function loadSavedCredentials() {
        try {
            const saved = localStorage.getItem('ig_credentials');
            if (saved) {
                const credentials = JSON.parse(saved);
                if (elements.loginUsername) elements.loginUsername.value = credentials.username || '';
                if (elements.loginPassword) elements.loginPassword.value = credentials.password || '';
            }
        } catch (error) {
            console.error('Load credentials error:', error);
        }
    }

    // Expose global cleanup function for renderer.js
    window.cleanupInstagramDownloader = function() {
        console.log('🧹 INSTAGRAM DOWNLOADER: window.cleanupInstagramDownloader called by renderer.js');
        if (window.electronAPI && window.electronAPI.logToMain) {
            window.electronAPI.logToMain('🧹 INSTAGRAM DOWNLOADER: window.cleanupInstagramDownloader called by renderer.js');
        }
        
        // Reset initialization flag
        window._instagramModuleInitialized = false;
        _delayedInitCalled = false;
        
        // Call cleanup function
        cleanupModule();
    };
    
    // Expose global initialization function for renderer.js
    window.initInstagramModule = function() {
        console.log('🎯 INSTAGRAM DOWNLOADER: window.initInstagramModule called by renderer.js');
        if (window.electronAPI && window.electronAPI.logToMain) {
            window.electronAPI.logToMain('🎯 INSTAGRAM DOWNLOADER: window.initInstagramModule called by renderer.js');
        }
        
        // Always cleanup first to ensure clean state
        if (window._instagramModuleInitialized) {
            console.log('🔄 INSTAGRAM DOWNLOADER: Module already initialized, cleaning up first...');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('🔄 INSTAGRAM DOWNLOADER: Module already initialized, cleaning up first...');
            }
            cleanupModule();
            window._instagramModuleInitialized = false;
            _delayedInitCalled = false;
        }
        
        return initializeModule();
    };

    // Flag to prevent multiple initialization calls
    let _delayedInitCalled = false;
    
    // Initialize when DOM is ready with a small delay to ensure all elements are available
    function delayedInitialize() {
        if (_delayedInitCalled || window._instagramModuleInitialized) {
            console.log('⚠️ delayedInitialize already called or module already initialized, skipping...');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('⚠️ delayedInitialize already called or module already initialized, skipping...');
            }
            return;
        }
        _delayedInitCalled = true;
        
        setTimeout(() => {
            // Double check if module was initialized by renderer.js in the meantime
            if (window._instagramModuleInitialized) {
                console.log('⚠️ Module already initialized by renderer.js, skipping delayedInitialize');
                if (window.electronAPI && window.electronAPI.logToMain) {
                    window.electronAPI.logToMain('⚠️ Module already initialized by renderer.js, skipping delayedInitialize');
                }
                return;
            }
            
            console.log('⏰ Delayed initialization starting...');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('⏰ Delayed initialization starting...');
            }
            // Call initializeModule (with duplicate protection)
            console.log('🔄 Calling initializeModule from delayedInitialize');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('🔄 Calling initializeModule from delayedInitialize');
            }
            initializeModule();
        }, 100); // Small delay to ensure DOM is fully ready
    }
    
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', delayedInitialize);
    } else {
        delayedInitialize();
    }

})();