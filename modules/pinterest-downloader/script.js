// Pinterest Downloader UI Script

class PinterestDownloaderUI {
    constructor() {
        this.downloader = null;
        this.currentTab = 'download';
        this.isDownloading = false;
        this.downloadQueue = [];
        this.previewData = null;
        this.settings = {
            // Download settings
            downloadLocation: '',
            imageQuality: 'original',
            customFilenamePattern: '{title}_{id}_{date}',
            skipExisting: true,
            
            // General settings
            defaultDownloadLocation: '',
            concurrentDownloads: 3,
            requestTimeout: 30000,
            autoRetry: true,
            maxRetries: 3,
            
            // Advanced settings
            requestDelay: 1000,
            customUserAgent: '',
            enableLogging: true,
            saveMetadata: true
        };
        
        this.init();
    }

    async init() {
        try {
            console.log('🎯 DEBUG: Initializing Pinterest Downloader UI...');
            
            // Check if electronAPI is available
            if (!window.electronAPI) {
                throw new Error('Electron API not available');
            }
            
            // Initialize Pinterest downloader module via electronAPI
            console.log('🎯 DEBUG: Pinterest downloader module will be handled by main process');
            this.downloader = {
                // Placeholder object - actual operations will go through electronAPI
                initialized: true
            };
            
            // Setup event listeners
            this.setupEventListeners();
            this.setupProgressEventListeners();
            
            // Load settings and history
            await this.loadSettings();
            this.loadHistory();
            
            // Initialize UI state
            this.updateUI();
            
            // Initialize bulk URL info and button state
            this.updateBulkInfo();

            // Initialize with default tab
            this.switchTab('download');
            
            console.log('🎯 DEBUG: Pinterest Downloader UI initialized successfully');
        } catch (error) {
            console.error('🎯 DEBUG: Failed to initialize Pinterest Downloader UI:', error);
            this.showError('Failed to initialize Pinterest Downloader: ' + error.message);
        }
    }

    // Cleanup function to remove existing event listeners and reset state
    cleanup() {
        console.log('🧹 Cleaning up Pinterest Downloader module...');
        if (window.electronAPI && window.electronAPI.logToMain) {
            window.electronAPI.logToMain('🧹 Cleaning up Pinterest Downloader module...');
        }
        
        // Reset initialization flag
        window.pinterestDownloaderInitialized = false;
        window._pinterestEventListenersSetup = false;
        
        // Reset module state
        this.isDownloading = false;
        this.downloadQueue = [];
        this.previewData = null;
        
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
        const tabButtons = document.querySelectorAll('.tab-button');
        const typeButtons = document.querySelectorAll('.type-button');
        
        tabButtons.forEach(btn => {
            const newBtn = btn.cloneNode(true);
            btn.parentNode.replaceChild(newBtn, btn);
        });
        
        typeButtons.forEach(btn => {
            const newBtn = btn.cloneNode(true);
            btn.parentNode.replaceChild(newBtn, btn);
        });
        
        // Clean up stored event handlers to prevent memory leaks
        const elementsWithHandlers = document.querySelectorAll('[id]');
        elementsWithHandlers.forEach(element => {
            if (element._pinterestEventHandlers) {
                Object.keys(element._pinterestEventHandlers).forEach(event => {
                    element.removeEventListener(event, element._pinterestEventHandlers[event]);
                });
                delete element._pinterestEventHandlers;
            }
        });
        
        // Clear progress event listeners
        if (window.electronAPI && window.electronAPI.removePinterestEventListener) {
            window.electronAPI.removePinterestEventListener();
        }
        
        console.log('🧹 Pinterest Downloader module cleanup completed');
    }

    setupEventListeners() {
        // Tab navigation
        document.querySelectorAll('.tab-button').forEach(button => {
            button.addEventListener('click', (e) => {
                const tabId = e.target.dataset.tab;
                this.switchTab(tabId);
            });
        });

        // Input type selector
        document.querySelectorAll('.type-button').forEach(button => {
            button.addEventListener('click', (e) => {
                this.switchInputType(e.target.dataset.type);
            });
        });

        // URL input and controls - Single URL
        this.addEventListenerSafe('pasteBtn', 'click', () => this.pasteFromClipboard());
        this.addEventListenerSafe('clearSingleBtn', 'click', () => this.clearSingleUrl());
        this.addEventListenerSafe('analyzeBtn', 'click', () => this.analyzeUrl());
        this.addEventListenerSafe('singleUrl', 'keypress', (e) => {
            if (e.key === 'Enter') this.analyzeUrl();
        });

        // Bulk URL controls
        this.addEventListenerSafe('loadBulkFileBtn', 'click', () => this.loadUrlsFromFile());
        this.addEventListenerSafe('pasteBulkBtn', 'click', () => this.pasteBulkFromClipboard());
        this.addEventListenerSafe('clearBulkBtn', 'click', () => this.clearBulkUrls());
        this.addEventListenerSafe('bulkUrls', 'input', () => this.updateBulkInfo());
        this.addEventListenerSafe('analyzeBulkBtn', 'click', () => this.analyzeBulkUrls());

        // Download controls
        this.addEventListenerSafe('startDownloadBtn', 'click', () => this.startDownload());
        this.addEventListenerSafe('stopDownloadBtn', 'click', () => this.stopDownload());

        // Download Settings
        this.addEventListenerSafe('selectSaveLocationBtn', 'click', () => this.selectDownloadLocation());
        this.addEventListenerSafe('imageQuality', 'change', () => this.updateSettings());
        
        // Setup progress event listeners
        this.setupProgressEventListeners();

        this.addEventListenerSafe('skipExisting', 'change', () => this.updateSettings());

        // Settings tab
        this.addEventListenerSafe('selectDefaultLocationBtn', 'click', () => this.selectDefaultLocation());
        this.addEventListenerSafe('saveSettingsBtn', 'click', () => this.saveSettings());
        this.addEventListenerSafe('resetSettingsBtn', 'click', () => this.resetSettings());
        
        // New settings event listeners

        // History controls
        this.addEventListenerSafe('exportCsvBtn', 'click', () => this.exportHistory('csv'));
        this.addEventListenerSafe('exportExcelBtn', 'click', () => this.exportHistory('excel'));
        this.addEventListenerSafe('clearHistoryBtn', 'click', () => this.clearHistory());
        this.addEventListenerSafe('refreshHistoryBtn', 'click', () => this.refreshHistory());

        // History filters
        this.addEventListenerSafe('statusFilter', 'change', () => {
            console.log('📊 Status filter changed');
            this.filterHistory();
        });
        this.addEventListenerSafe('dateFrom', 'change', () => {
            console.log('📊 Date from filter changed');
            this.filterHistory();
        });
        this.addEventListenerSafe('dateTo', 'change', () => {
            console.log('📊 Date to filter changed');
            this.filterHistory();
        });
        this.addEventListenerSafe('historySearch', 'input', () => {
            console.log('📊 Search filter changed');
            this.filterHistory();
        });

        // Preview controls
        this.addEventListenerSafe('selectAllBtn', 'click', () => this.selectAllItems());
        this.addEventListenerSafe('deselectAllBtn', 'click', () => this.deselectAllItems());
        this.addEventListenerSafe('refreshPreviewBtn', 'click', () => this.refreshPreview());
    }
    
    addEventListenerSafe(elementId, event, handler) {
        const element = document.getElementById(elementId);
        if (element) {
            // Remove existing event listener if it exists to prevent duplicates
            if (element._pinterestEventHandlers && element._pinterestEventHandlers[event]) {
                element.removeEventListener(event, element._pinterestEventHandlers[event]);
            }
            
            // Store the handler reference for future removal
            if (!element._pinterestEventHandlers) {
                element._pinterestEventHandlers = {};
            }
            element._pinterestEventHandlers[event] = handler;
            
            // Add the new event listener
            element.addEventListener(event, handler);
        } else {
            console.warn(`Element with ID '${elementId}' not found, skipping event listener`);
        }
    }
    
    setupProgressEventListeners() {
        console.log('🎯 DEBUG: Setting up progress event listeners');
        
        // Setup progress event listeners for Pinterest downloader
        if (window.electronAPI && window.electronAPI.onPinterestDownloadProgress) {
            window.electronAPI.onPinterestDownloadProgress((event, progressData) => {
                console.log('🎯 DEBUG: Received progress event:', progressData);
                this.updateProgress(progressData);
            });
        }
        
        if (window.electronAPI && window.electronAPI.onPinterestDownloadComplete) {
            window.electronAPI.onPinterestDownloadComplete((event, completionData) => {
                console.log('🎯 DEBUG: Received complete event:', completionData);
                this.isDownloading = false;
                this.updateDownloadControls();
                this.showSuccess('Download completed successfully');
                
                // Hide progress section after completion
                const progressSection = document.getElementById('progressSection');
                if (progressSection) {
                    setTimeout(() => {
                        progressSection.style.display = 'none';
                    }, 3000);
                }
            });
        }
        
        if (window.electronAPI && window.electronAPI.onPinterestDownloadError) {
            window.electronAPI.onPinterestDownloadError((event, errorData) => {
                console.log('🎯 DEBUG: Received error event:', errorData);
                this.isDownloading = false;
                this.updateDownloadControls();
                this.showError('Download failed: ' + errorData.message);
            });
        }
        
        if (window.electronAPI && window.electronAPI.onPinterestDownloadItemComplete) {
            window.electronAPI.onPinterestDownloadItemComplete((event, itemData) => {
                console.log('🎯 DEBUG: Received item complete event:', itemData);
                this.onItemComplete(itemData);
            });
        }
        
        if (window.electronAPI && window.electronAPI.onPinterestDownloadItemError) {
            window.electronAPI.onPinterestDownloadItemError((event, itemData) => {
                console.log('🎯 DEBUG: Received item error event:', itemData);
                this.onItemError(itemData);
            });
        }
        
        console.log('🎯 DEBUG: Event listeners setup complete');
    }

    switchTab(tabId) {
        // Update tab buttons
        document.querySelectorAll('.tab-button').forEach(btn => {
            btn.classList.remove('active');
        });
        const tabButton = document.querySelector(`[data-tab="${tabId}"]`);
        if (tabButton) {
            tabButton.classList.add('active');
        }

        // Update tab panes
        document.querySelectorAll('.tab-pane').forEach(pane => {
            pane.classList.remove('active');
        });
        const tabPane = document.getElementById(`${tabId}-tab`);
        if (tabPane) {
            tabPane.classList.add('active');
        }

        this.currentTab = tabId;

        // Load tab-specific data
        if (tabId === 'history') {
            this.refreshHistory();
        }
    }

    switchInputType(type) {
        // Update type buttons
        document.querySelectorAll('.type-button').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-type="${type}"]`).classList.add('active');

        // Show/hide input containers
        document.getElementById('single-input').style.display = type === 'single' ? 'block' : 'none';
        document.getElementById('bulk-input').style.display = type === 'bulk' ? 'block' : 'none';
        
        // Update URL count for bulk
        if (type === 'bulk') {
            this.updateBulkInfo();
        }
    }

    async pasteFromClipboard() {
        try {
            const text = await navigator.clipboard.readText();
            document.getElementById('singleUrl').value = text;
            this.showSuccess('URL pasted from clipboard');
        } catch (error) {
            console.error('Failed to paste from clipboard:', error);
            this.showError('Failed to paste from clipboard');
        }
    }

    async pasteBulkFromClipboard() {
        try {
            const bulkUrlsElement = document.getElementById('bulkUrls');
            if (!bulkUrlsElement) {
                console.warn('🎯 DEBUG: bulkUrls element not found in pasteBulkFromClipboard');
                return;
            }
            
            const text = await navigator.clipboard.readText();
            const currentText = bulkUrlsElement.value;
            const newText = currentText ? currentText + '\n' + text : text;
            bulkUrlsElement.value = newText;
            this.updateBulkInfo();
            this.showSuccess('URLs pasted from clipboard');
        } catch (error) {
            console.error('Failed to paste from clipboard:', error);
            this.showError('Failed to paste from clipboard');
        }
    }

    clearSingleUrl() {
        const urlInput = document.getElementById('singleUrl');
        urlInput.value = '';
        urlInput.focus();
        
        // Clear any existing preview
        const contentPreview = document.getElementById('contentPreview');
        if (contentPreview) {
            contentPreview.style.display = 'none';
        }
        
        // Reset preview data
        this.previewData = null;
        
        this.showInfo('URL cleared');
    }

    async analyzeUrl() {
        const url = document.getElementById('singleUrl').value.trim();
        if (!url) {
            this.showError('Please enter a Pinterest URL');
            return;
        }

        if (!this.isValidPinterestUrl(url)) {
            this.showError('Please enter a valid Pinterest URL (e.g., pinterest.com/pin/123 or pin.it/abc)');
            return;
        }

        try {
            this.setLoading(true);
            document.getElementById('analyzeBtn').disabled = true;
            document.getElementById('analyzeBtn').textContent = 'Analyzing...';
            
            // Real Pinterest URL analysis
            const analysisResult = await this.fetchPinterestData(url);
            
            if (!analysisResult || !analysisResult.items || analysisResult.items.length === 0) {
                this.showError('No content found or unable to access Pinterest data');
                return;
            }
            
            this.previewData = analysisResult;
            this.updatePreview();
            this.showSuccess(`Found ${analysisResult.items.length} items to download`);
            
        } catch (error) {
            console.error('Error analyzing URL:', error);
            this.showError('Failed to analyze URL: ' + error.message);
        } finally {
            this.setLoading(false);
            document.getElementById('analyzeBtn').disabled = false;
            document.getElementById('analyzeBtn').textContent = 'Analyze';
        }
    }

    async fetchPinterestData(url) {
        try {
            // Use electronAPI to analyze URL through backend
            if (window.electronAPI && window.electronAPI.moduleAction) {
                const result = await window.electronAPI.moduleAction('pinterest-downloader', 'analyzeUrl', url);
                if (result && result.success) {
                    return {
                        success: true,
                        type: result.data.type || 'Pin',
                        title: result.data.title || 'Pinterest Content',
                        url: url,
                        items: result.data.items || [{
                            id: Date.now().toString(),
                            title: result.data.title || 'Pinterest Content',
                            imageUrl: result.data.imageUrl || '',
                            originalUrl: url,
                            description: result.data.description || '',
                            selected: true
                        }]
                    };
                } else {
                    throw new Error(result?.error || 'Failed to analyze URL');
                }
            } else {
                throw new Error('Electron API not available');
            }
        } catch (error) {
            console.error('Error fetching Pinterest data:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async fetchPinData(url) {
        try {
            // Extract pin ID from URL
            const pinId = this.extractPinId(url);
            if (!pinId) {
                throw new Error('Invalid pin URL');
            }

            // Fetch pin data using Pinterest's public API or scraping
            const response = await fetch(`https://www.pinterest.com/pin/${pinId}/`, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
                }
            });

            if (!response.ok) {
                throw new Error('Failed to fetch pin data');
            }

            const html = await response.text();
            const pinData = this.extractPinDataFromHTML(html);

            return {
                type: 'Pin',
                title: pinData.title || 'Pinterest Pin',
                url: url,
                items: [{
                    id: pinId,
                    title: pinData.title || 'Pinterest Pin',
                    imageUrl: pinData.imageUrl,
                    originalUrl: url,
                    description: pinData.description || '',
                    selected: true
                }]
            };
        } catch (error) {
            console.error('Error fetching pin data:', error);
            throw error;
        }
    }

    async fetchBoardData(url) {
        try {
            const response = await fetch(url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
                }
            });

            if (!response.ok) {
                throw new Error('Failed to fetch board data');
            }

            const html = await response.text();
            const boardData = this.extractBoardDataFromHTML(html);

            return {
                type: 'Board',
                title: boardData.title || 'Pinterest Board',
                url: url,
                items: boardData.pins || []
            };
        } catch (error) {
            console.error('Error fetching board data:', error);
            throw error;
        }
    }

    async fetchProfileData(url) {
        try {
            const response = await fetch(url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
                }
            });

            if (!response.ok) {
                throw new Error('Failed to fetch profile data');
            }

            const html = await response.text();
            const profileData = this.extractProfileDataFromHTML(html);

            return {
                type: 'Profile',
                title: profileData.title || 'Pinterest Profile',
                url: url,
                items: profileData.pins || []
            };
        } catch (error) {
            console.error('Error fetching profile data:', error);
            throw error;
        }
    }

    async fetchSearchData(url) {
        try {
            const response = await fetch(url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
                }
            });

            if (!response.ok) {
                throw new Error('Failed to fetch search data');
            }

            const html = await response.text();
            const searchData = this.extractSearchDataFromHTML(html);

            return {
                type: 'Search',
                title: searchData.title || 'Pinterest Search Results',
                url: url,
                items: searchData.pins || []
            };
        } catch (error) {
            console.error('Error fetching search data:', error);
            throw error;
        }
    }

    extractPinId(url) {
        // Extract pin ID from various Pinterest URL formats
        const patterns = [
            /\/pin\/(\d+)\/?/,
            /pin\.it\/([a-zA-Z0-9]+)/,
            /pinterest\.com\/pin\/(\d+)/
        ];

        for (const pattern of patterns) {
            const match = url.match(pattern);
            if (match) {
                return match[1];
            }
        }
        return null;
    }

    extractPinDataFromHTML(html) {
        try {
            // Try to extract data from Pinterest's embedded JSON
            const jsonMatch = html.match(/<script[^>]*data-test-id="initial-state"[^>]*>([^<]+)<\/script>/);
            if (jsonMatch) {
                const data = JSON.parse(jsonMatch[1]);
                const pinData = this.findPinInData(data);
                if (pinData) {
                    return {
                        title: pinData.title || pinData.description,
                        imageUrl: pinData.images?.orig?.url || pinData.images?.['736x']?.url,
                        description: pinData.description
                    };
                }
            }

            // Fallback to meta tags
            const titleMatch = html.match(/<meta property="og:title" content="([^"]+)"/);
            const imageMatch = html.match(/<meta property="og:image" content="([^"]+)"/);
            const descMatch = html.match(/<meta property="og:description" content="([^"]+)"/);

            return {
                title: titleMatch ? titleMatch[1] : 'Pinterest Pin',
                imageUrl: imageMatch ? imageMatch[1] : null,
                description: descMatch ? descMatch[1] : ''
            };
        } catch (error) {
            console.error('Error extracting pin data:', error);
            return {
                title: 'Pinterest Pin',
                imageUrl: null,
                description: ''
            };
        }
    }

    extractBoardDataFromHTML(html) {
        try {
            const jsonMatch = html.match(/<script[^>]*data-test-id="initial-state"[^>]*>([^<]+)<\/script>/);
            if (jsonMatch) {
                const data = JSON.parse(jsonMatch[1]);
                const boardData = this.findBoardInData(data);
                if (boardData) {
                    return {
                        title: boardData.name,
                        pins: this.extractPinsFromBoardData(boardData)
                    };
                }
            }

            // Fallback extraction
            const titleMatch = html.match(/<meta property="og:title" content="([^"]+)"/);
            return {
                title: titleMatch ? titleMatch[1] : 'Pinterest Board',
                pins: []
            };
        } catch (error) {
            console.error('Error extracting board data:', error);
            return {
                title: 'Pinterest Board',
                pins: []
            };
        }
    }

    extractProfileDataFromHTML(html) {
        try {
            const jsonMatch = html.match(/<script[^>]*data-test-id="initial-state"[^>]*>([^<]+)<\/script>/);
            if (jsonMatch) {
                const data = JSON.parse(jsonMatch[1]);
                const profileData = this.findProfileInData(data);
                if (profileData) {
                    return {
                        title: profileData.full_name || profileData.username,
                        pins: this.extractPinsFromProfileData(profileData)
                    };
                }
            }

            // Fallback extraction
            const titleMatch = html.match(/<meta property="og:title" content="([^"]+)"/);
            return {
                title: titleMatch ? titleMatch[1] : 'Pinterest Profile',
                pins: []
            };
        } catch (error) {
            console.error('Error extracting profile data:', error);
            return {
                title: 'Pinterest Profile',
                pins: []
            };
        }
    }

    extractSearchDataFromHTML(html) {
        try {
            const jsonMatch = html.match(/<script[^>]*data-test-id="initial-state"[^>]*>([^<]+)<\/script>/);
            if (jsonMatch) {
                const data = JSON.parse(jsonMatch[1]);
                const searchData = this.findSearchInData(data);
                if (searchData) {
                    return {
                        title: 'Search Results',
                        pins: this.extractPinsFromSearchData(searchData)
                    };
                }
            }

            return {
                title: 'Pinterest Search Results',
                pins: []
            };
        } catch (error) {
            console.error('Error extracting search data:', error);
            return {
                title: 'Pinterest Search Results',
                pins: []
            };
        }
    }

    findPinInData(data) {
        // Navigate through Pinterest's data structure to find pin data
        try {
            if (data.props && data.props.initialReduxState) {
                const pins = data.props.initialReduxState.pins;
                if (pins) {
                    const pinId = Object.keys(pins)[0];
                    return pins[pinId];
                }
            }
            return null;
        } catch (error) {
            return null;
        }
    }

    findBoardInData(data) {
        // Navigate through Pinterest's data structure to find board data
        try {
            if (data.props && data.props.initialReduxState) {
                const boards = data.props.initialReduxState.boards;
                if (boards) {
                    const boardId = Object.keys(boards)[0];
                    return boards[boardId];
                }
            }
            return null;
        } catch (error) {
            return null;
        }
    }

    findProfileInData(data) {
        // Navigate through Pinterest's data structure to find profile data
        try {
            if (data.props && data.props.initialReduxState) {
                const users = data.props.initialReduxState.users;
                if (users) {
                    const userId = Object.keys(users)[0];
                    return users[userId];
                }
            }
            return null;
        } catch (error) {
            return null;
        }
    }

    findSearchInData(data) {
        // Navigate through Pinterest's data structure to find search data
        try {
            if (data.props && data.props.initialReduxState) {
                return data.props.initialReduxState;
            }
            return null;
        } catch (error) {
            return null;
        }
    }

    extractPinsFromBoardData(boardData) {
        // Extract pins from board data structure
        const pins = [];
        try {
            if (boardData.pins && Array.isArray(boardData.pins)) {
                boardData.pins.forEach((pin, index) => {
                    pins.push({
                        id: pin.id || `pin_${index}`,
                        title: pin.title || pin.description || `Pin ${index + 1}`,
                        imageUrl: pin.images?.orig?.url || pin.images?.['736x']?.url,
                        originalUrl: `https://www.pinterest.com/pin/${pin.id}/`,
                        description: pin.description || '',
                        selected: true
                    });
                });
            }
        } catch (error) {
            console.error('Error extracting pins from board data:', error);
        }
        return pins;
    }

    extractPinsFromProfileData(profileData) {
        // Extract pins from profile data structure
        const pins = [];
        try {
            if (profileData.pins && Array.isArray(profileData.pins)) {
                profileData.pins.forEach((pin, index) => {
                    pins.push({
                        id: pin.id || `pin_${index}`,
                        title: pin.title || pin.description || `Pin ${index + 1}`,
                        imageUrl: pin.images?.orig?.url || pin.images?.['736x']?.url,
                        originalUrl: `https://www.pinterest.com/pin/${pin.id}/`,
                        description: pin.description || '',
                        selected: true
                    });
                });
            }
        } catch (error) {
            console.error('Error extracting pins from profile data:', error);
        }
        return pins;
    }

    extractPinsFromSearchData(searchData) {
        // Extract pins from search data structure
        const pins = [];
        try {
            if (searchData.pins) {
                Object.values(searchData.pins).forEach((pin, index) => {
                    pins.push({
                        id: pin.id || `pin_${index}`,
                        title: pin.title || pin.description || `Pin ${index + 1}`,
                        imageUrl: pin.images?.orig?.url || pin.images?.['736x']?.url,
                        originalUrl: `https://www.pinterest.com/pin/${pin.id}/`,
                        description: pin.description || '',
                        selected: true
                    });
                });
            }
        } catch (error) {
            console.error('Error extracting pins from search data:', error);
        }
        return pins;
    }

    isValidPinterestUrl(url) {
        // More flexible Pinterest URL validation
        const pinterestRegex = /^https?:\/\/(www\.)?(pinterest|pin)\.(com|co\.uk|ca|fr|de|it|es|pt|ru|jp|kr|com\.au|it|cl|mx|ph|nz|se|dk|no|fi|nl|be|ch|at|cz|pl|hu|ro|bg|hr|si|sk|lt|lv|ee|ie|gr|cy|mt|lu)\/.*$/i;
        return pinterestRegex.test(url) || url.includes('pinterest') || url.includes('pin.it');
    }

    detectUrlType(url) {
        if (url.includes('/pin/')) return 'Pin';
        if (url.includes('/board/')) return 'Board';
        if (url.includes('/search/')) return 'Search';
        if (url.match(/\/[^/]+\/?$/)) return 'Profile';
        return 'Unknown';
    }

    // updateBulkInfo function moved to line 1021 with proper null checking

    clearBulkUrls() {
        const bulkUrlsElement = document.getElementById('bulkUrls');
        if (bulkUrlsElement) {
            bulkUrlsElement.value = '';
            this.updateBulkInfo();
            
            // Clear any existing preview
            const contentPreview = document.getElementById('contentPreview');
            if (contentPreview) {
                contentPreview.style.display = 'none';
            }
            
            // Reset preview data
            this.previewData = null;
            
            this.showInfo('URLs cleared');
        } else {
            console.warn('🎯 DEBUG: bulkUrls element not found in clearBulkUrls');
        }
    }

    async loadUrlsFromFile() {
        try {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = '.txt,.csv';
            
            input.onchange = async (e) => {
                const file = e.target.files[0];
                if (file) {
                    const bulkUrlsElement = document.getElementById('bulkUrls');
                    if (!bulkUrlsElement) {
                        console.warn('🎯 DEBUG: bulkUrls element not found in loadUrlsFromFile');
                        return;
                    }
                    
                    const text = await file.text();
                    const urls = text.split('\n').filter(line => line.trim());
                    bulkUrlsElement.value = urls.join('\n');
                    this.updateBulkInfo();
                    this.showSuccess(`Loaded ${urls.length} URLs from file`);
                }
            };
            
            input.click();
        } catch (error) {
            console.error('Error loading file:', error);
            this.showError('Failed to load file');
        }
    }

    updateSettings() {
        // Update settings object with current UI values
        this.settings.imageQuality = document.getElementById('imageQuality').value;

        this.settings.skipExisting = document.getElementById('skipExisting').checked;
        
        // Auto-save settings
        this.saveSettingsToStorage();
    }

    async selectDownloadLocation() {
        try {
            if (window.electronAPI && window.electronAPI.selectDirectory) {
                const result = await window.electronAPI.selectDirectory();
                if (result && result.success && result.path) {
                    const selectedPath = result.path;
                    document.getElementById('saveLocation').value = selectedPath;
                    this.settings.downloadLocation = selectedPath;
                    this.showSuccess('Download location selected');
                }
            } else {
                // Fallback for web environment - use file input
                const input = document.createElement('input');
                input.type = 'file';
                input.webkitdirectory = true;
                input.style.display = 'none';
                
                input.onchange = (e) => {
                    if (e.target.files.length > 0) {
                        const path = e.target.files[0].webkitRelativePath.split('/')[0];
                        document.getElementById('saveLocation').value = path;
                        this.settings.downloadLocation = path;
                        this.showSuccess('Download location set');
                    }
                };
                
                document.body.appendChild(input);
                input.click();
                document.body.removeChild(input);
            }
        } catch (error) {
            console.error('Error selecting download location:', error);
            this.showError('Failed to select download location');
        }
    }

    async selectDefaultLocation() {
        try {
            if (window.electronAPI && window.electronAPI.selectDirectory) {
                const result = await window.electronAPI.selectDirectory();
                if (result && result.success && result.path) {
                    const selectedPath = result.path;
                    document.getElementById('defaultSaveLocation').value = selectedPath;
                    this.settings.defaultDownloadLocation = selectedPath;
                    this.showSuccess('Default download location selected');
                }
            } else {
                // Fallback for web environment - use file input
                const input = document.createElement('input');
                input.type = 'file';
                input.webkitdirectory = true;
                input.style.display = 'none';
                
                input.onchange = (e) => {
                    if (e.target.files.length > 0) {
                        const path = e.target.files[0].webkitRelativePath.split('/')[0];
                        document.getElementById('defaultSaveLocation').value = path;
                        this.settings.defaultDownloadLocation = path;
                        this.showSuccess('Default download location set');
                    }
                };
                
                document.body.appendChild(input);
                input.click();
                document.body.removeChild(input);
            }
        } catch (error) {
            console.error('Error selecting default location:', error);
            this.showError('Failed to select default location');
        }
    }

    // clearBulkUrls function already exists above with proper null checking

    async analyzeBulkUrls() {
        const bulkUrlsElement = document.getElementById('bulkUrls');
        if (!bulkUrlsElement) {
            console.warn('🎯 DEBUG: bulkUrls element not found in analyzeBulkUrls');
            this.showError('Bulk URLs input not found');
            return;
        }
        
        const urls = bulkUrlsElement.value
            .split('\n')
            .map(url => url.trim())
            .filter(url => url);

        if (urls.length === 0) {
            this.showError('Please enter some URLs');
            return;
        }

        try {
            this.setLoading(true);
            const results = [];
            let successCount = 0;
            
            for (const url of urls) {
                try {
                    if (!this.isValidPinterestUrl(url)) {
                        results.push({ success: false, error: 'Invalid Pinterest URL', url });
                        continue;
                    }
                    
                    const data = await this.fetchPinterestData(url);
                    if (data && data.success) {
                        results.push({ success: true, data: data, url });
                        successCount++;
                    } else {
                        results.push({ success: false, error: data?.error || 'Failed to fetch data', url });
                    }
                } catch (error) {
                    console.error('Error analyzing URL:', url, error);
                    results.push({ success: false, error: error.message, url });
                }
            }
            
            this.previewData = {
                type: 'bulk',
                results: results,
                successCount: successCount,
                totalCount: urls.length
            };
            
            this.updatePreview();
            this.showSuccess(`Analyzed ${results.length} URLs (${successCount} successful)`);
        } catch (error) {
            console.error('Error analyzing bulk URLs:', error);
            this.showError('Failed to analyze URLs');
        } finally {
            this.setLoading(false);
        }
    }

    updateBulkInfo() {
        const bulkUrlsElement = document.getElementById('bulkUrls');
        if (!bulkUrlsElement) {
            console.warn('🎯 DEBUG: bulkUrls element not found, skipping updateBulkInfo');
            return { total: 0, valid: 0, urls: [] };
        }
        
        const text = bulkUrlsElement.value.trim();
        const urls = text ? text.split('\n').filter(line => line.trim()) : [];
        const validUrls = urls.filter(url => this.isValidPinterestUrl(url.trim()));
        
        // Update URL count display
        const urlCountElement = document.getElementById('urlCount');
        if (urlCountElement) {
            urlCountElement.textContent = `${urls.length} URLs (${validUrls.length} valid)`;
        } else {
            // Fallback for older UI structure
            const bulkInfoElement = document.querySelector('.bulk-info');
            if (bulkInfoElement) {
                bulkInfoElement.textContent = `${urls.length} URLs (${validUrls.length} valid)`;
            }
        }
        
        // Enable/disable analyze button based on URL count
        const analyzeBulkBtn = document.getElementById('analyzeBulkBtn');
        if (analyzeBulkBtn) {
            analyzeBulkBtn.disabled = validUrls.length === 0;
            if (validUrls.length === 0) {
                analyzeBulkBtn.classList.add('disabled');
            } else {
                analyzeBulkBtn.classList.remove('disabled');
            }
        }
        
        return { total: urls.length, valid: validUrls.length, urls: validUrls };
    }

    updatePreview() {
        const previewSection = document.getElementById('contentPreview');
        const container = document.querySelector('.preview-content');
        const infoContainer = document.querySelector('.preview-info');
        
        if (!this.previewData) {
            if (previewSection) previewSection.style.display = 'none';
            if (container) container.innerHTML = '<div class="text-center p-lg">No content to preview</div>';
            if (infoContainer) infoContainer.innerHTML = '';
            return;
        }

        // Show preview section
        if (previewSection) previewSection.style.display = 'block';

        // Update preview info
        if (this.previewData.type === 'bulk') {
            const successful = this.previewData.results.filter(r => r.success).length;
            const total = this.previewData.results.length;
            
            if (infoContainer) {
                infoContainer.innerHTML = `
                    <div class="info-item">
                        <span class="info-label">Total URLs</span>
                        <span>${total}</span>
                    </div>
                    <div class="info-item">
                        <span class="info-label">Successful</span>
                        <span>${successful}</span>
                    </div>
                    <div class="info-item">
                        <span class="info-label">Failed</span>
                        <span>${total - successful}</span>
                    </div>
                `;
            }
        } else {
            if (infoContainer) {
                infoContainer.innerHTML = `
                    <div class="info-item">
                        <span class="info-label">Type</span>
                        <span>${this.previewData.type}</span>
                    </div>
                    <div class="info-item">
                        <span class="info-label">Title</span>
                        <span>${this.previewData.title || 'N/A'}</span>
                    </div>
                    <div class="info-item">
                        <span class="info-label">Items</span>
                        <span>${this.previewData.items ? this.previewData.items.length : 1}</span>
                    </div>
                `;
            }
        }

        // Update preview content
        this.renderPreviewContent();
        
        // Show download controls
        const downloadSettings = document.querySelector('.download-settings');
        const downloadControls = document.querySelector('.download-controls');
        if (downloadSettings) downloadSettings.style.display = 'block';
        if (downloadControls) downloadControls.style.display = 'block';
    }

    renderPreviewContent() {
        const container = document.querySelector('.preview-content');
        
        if (this.previewData.type === 'bulk') {
            // Render bulk results
            const html = this.previewData.results.map((result, index) => {
                if (result.success) {
                    return result.data.items ? result.data.items.map(item => this.createPreviewItem(item)).join('') : this.createPreviewItem(result.data);
                } else {
                    return `
                        <div class="preview-item error" data-index="${index}">
                            <span class="error-icon">❌</span>
                            <div class="item-info">
                                <h4>Failed to analyze</h4>
                                <p>${result.url}</p>
                                <small>${result.error}</small>
                            </div>
                        </div>
                    `;
                }
            }).join('');
            
            container.innerHTML = html;
        } else {
            // Render single item or collection
            if (this.previewData.items) {
                // Collection (board, user, search)
                const html = this.previewData.items.map(item => this.createPreviewItem(item)).join('');
                container.innerHTML = html;
            } else {
                // Single pin
                container.innerHTML = this.createPreviewItem(this.previewData);
            }
        }
    }

    createPreviewItem(item) {
        return `
            <div class="preview-item" data-id="${item.id}">
                <div class="preview-checkbox">
                    <input type="checkbox" id="item_${item.id}" ${item.selected ? 'checked' : ''}>
                </div>
                <div class="preview-image">
                    <div class="pinterest-icon">
                        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M12 0C5.373 0 0 5.372 0 12C0 17.084 3.163 21.426 7.627 23.174C7.522 22.225 7.427 20.769 7.669 19.733C7.887 18.796 9.076 13.768 9.076 13.768C9.076 13.768 8.717 13.049 8.717 11.986C8.717 10.318 9.684 9.072 10.888 9.072C11.911 9.072 12.406 9.841 12.406 10.762C12.406 11.791 11.751 13.33 11.412 14.757C11.129 15.951 12.011 16.926 13.189 16.926C15.322 16.926 16.961 14.677 16.961 11.431C16.961 8.558 14.897 6.549 11.949 6.549C8.535 6.549 6.531 9.11 6.531 11.756C6.531 12.787 6.928 13.894 7.424 14.494C7.522 14.613 7.536 14.718 7.507 14.837C7.448 15.066 7.28 15.722 7.246 15.859C7.198 16.037 7.079 16.085 6.899 16.003C5.438 15.311 4.534 13.108 4.534 11.717C4.534 7.922 7.241 4.41 12.292 4.41C16.309 4.41 19.438 7.257 19.438 11.388C19.438 15.725 16.861 19.174 13.314 19.174C12.082 19.174 10.914 18.533 10.52 17.797C10.52 17.797 9.91 20.181 9.772 20.666C9.534 21.579 8.906 22.794 8.442 23.533C9.57 23.842 10.763 24 12 24C18.627 24 24 18.627 24 12C24 5.372 18.627 0 12 0Z" fill="#E60023"/>
                        </svg>
                    </div>
                </div>
                <div class="preview-info">
                    <h4 class="preview-title">${item.title}</h4>
                    <p class="preview-url">${item.originalUrl || item.url}</p>
                </div>
            </div>
        `;
    }

    selectAllItems() {
        document.querySelectorAll('.preview-content .preview-item input[type="checkbox"]').forEach(cb => {
            cb.checked = true;
        });
    }

    deselectAllItems() {
        document.querySelectorAll('.preview-content .preview-item input[type="checkbox"]').forEach(cb => {
            cb.checked = false;
        });
    }

    refreshPreview() {
        if (this.previewData) {
            this.updatePreview();
        }
    }

    async startDownload() {
        if (!this.previewData) {
            this.showError('Please analyze a URL first');
            return;
        }

        const selectedItems = this.getSelectedItems();
        if (selectedItems.length === 0) {
            this.showError('Please select at least one item to download');
            return;
        }

        const downloadLocation = document.getElementById('saveLocation')?.value || this.settings.downloadLocation;
        if (!downloadLocation) {
            this.showError('Please select a download location');
            return;
        }

        try {
            this.isDownloading = true;
            this.updateDownloadControls();
            
            const options = this.getDownloadOptions();
            
            // Show progress section
            const progressSection = document.getElementById('progressSection');
            if (progressSection) progressSection.style.display = 'block';
            
            // Initialize progress
            this.updateProgress({
                current: 0,
                total: selectedItems.length,
                percentage: 0,
                status: 'Starting download...',
                queue: selectedItems.map(item => ({ ...item, status: 'pending' }))
            });
            
            // Call backend download through electronAPI
            if (window.electronAPI && window.electronAPI.moduleAction) {
                const downloadData = {
                    items: selectedItems,
                    options: {
                        ...options,
                        downloadLocation: downloadLocation
                    },
                    previewData: this.previewData
                };
                
                const result = await window.electronAPI.moduleAction('pinterest-downloader', 'startDownload', downloadData);
                
                if (result.success) {
                    this.showSuccess('Download completed successfully');
                } else {
                    throw new Error(result.error || 'Download failed');
                }
            } else {
                // Fallback simulation for testing
                for (let i = 0; i < selectedItems.length; i++) {
                    const item = selectedItems[i];
                    
                    // Update progress
                    this.updateProgress({
                        current: i + 1,
                        total: selectedItems.length,
                        percentage: Math.round(((i + 1) / selectedItems.length) * 100),
                        status: `Downloading ${item.title}...`,
                        queue: selectedItems.map((qItem, idx) => ({
                            ...qItem,
                            status: idx < i ? 'completed' : idx === i ? 'downloading' : 'pending'
                        }))
                    });
                    
                    // Simulate download delay
                    await new Promise(resolve => setTimeout(resolve, 1000));
                    
                    this.onItemComplete(item);
                }
                
                this.showSuccess('Download completed successfully');
            }
        } catch (error) {
            console.error('Download error:', error);
            this.showError('Download failed: ' + error.message);
        } finally {
            this.isDownloading = false;
            this.updateDownloadControls();
        }
    }

    async stopDownload() {
        try {
            this.isDownloading = false;
            if (window.electronAPI && window.electronAPI.stopPinterestDownload) {
                await window.electronAPI.stopPinterestDownload();
            }
            this.updateDownloadControls();
            this.showInfo('Download stopped');
        } catch (error) {
            console.error('Error stopping download:', error);
            this.showError('Failed to stop download');
        }
    }

    getSelectedItems() {
        const selectedItems = [];
        const checkboxes = document.querySelectorAll('.preview-content .preview-item input[type="checkbox"]:checked');
        
        checkboxes.forEach(checkbox => {
            const previewItem = checkbox.closest('.preview-item');
            const itemId = previewItem.dataset.id;
            
            // Find the item data
            let itemData = null;
            if (this.previewData.items) {
                itemData = this.previewData.items.find(item => item.id === itemId);
            } else if (this.previewData.type === 'bulk') {
                // Search in bulk results
                for (const result of this.previewData.results) {
                    if (result.success && result.data.items) {
                        itemData = result.data.items.find(item => item.id === itemId);
                        if (itemData) break;
                    }
                }
            } else {
                // Single item
                if (this.previewData.id === itemId) {
                    itemData = this.previewData;
                }
            }
            
            if (itemData) {
                selectedItems.push(itemData);
            }
        });
        
        return selectedItems;
    }

    getDownloadOptions() {
        return {
            downloadLocation: document.getElementById('saveLocation')?.value || this.settings.downloadLocation,
            imageQuality: document.getElementById('imageQuality')?.value || this.settings.imageQuality,

            skipExisting: document.getElementById('skipExisting')?.checked || this.settings.skipExisting,
            concurrentDownloads: this.settings.concurrentDownloads,
            requestTimeout: this.settings.requestTimeout,
            maxRetries: this.settings.maxRetries,
            requestDelay: this.settings.requestDelay,
            customUserAgent: this.settings.customUserAgent,
            enableLogging: this.settings.enableLogging,
            saveMetadata: this.settings.saveMetadata
        };
    }

    updateProgress(progress) {
        console.log('🎯 DEBUG: Updating progress:', progress);
        
        const progressSection = document.getElementById('progressSection');
        const progressBar = document.getElementById('progressFill');
        const progressText = document.getElementById('progressText');
        
        if (progressSection) {
            progressSection.style.display = 'block';
            console.log('🎯 DEBUG: Progress section shown');
        }
        
        if (progressBar) {
            progressBar.style.width = `${progress.percentage || 0}%`;
            console.log('🎯 DEBUG: Progress bar width set to:', `${progress.percentage || 0}%`);
        }
        
        if (progressText) {
            const statusText = progress.status || 'Processing...';
            progressText.textContent = `${progress.current || 0}/${progress.total || 0} - ${statusText}`;
            console.log('🎯 DEBUG: Progress text updated:', progressText.textContent);
        }
        
        // Update status text if provided
        const statusElement = document.querySelector('.progress-status');
        if (statusElement && progress.status) {
            statusElement.textContent = progress.status;
        }
        
        // Update download queue with real-time status
        if (progress.queue && progress.queue.length > 0) {
            this.updateDownloadQueue(progress.queue);
        }
    }

    updateDownloadQueue(queue) {
        console.log('🎯 DEBUG: Updating queue:', queue);
        
        const container = document.getElementById('downloadQueue');
        if (!container) {
            console.log('🎯 DEBUG: Queue container not found');
            return;
        }
        console.log('🎯 DEBUG: Queue container found');
        
        if (!queue || queue.length === 0) {
            container.innerHTML = '<div class="text-center p-md">No items in queue</div>';
            return;
        }
        
        const html = queue.map(item => `
            <div class="queue-item ${item.status}">
                <div class="queue-thumbnail">
                    ${item.imageUrl || item.thumbnail ? 
                        `<img src="${item.imageUrl || item.thumbnail}" alt="${item.title}" loading="lazy">` :
                        `<div class="pinterest-icon"><i class="fab fa-pinterest"></i></div>`
                    }
                </div>
                <div class="queue-info">
                    <h5 class="queue-title">${item.title}</h5>
                    <span class="queue-status status-${item.status}">${this.getStatusText(item.status)}</span>
                </div>
                <div class="queue-progress">
                    ${item.status === 'downloading' ? '<div class="spinner"></div>' : ''}
                </div>
            </div>
        `).join('');
        
        container.innerHTML = html;
    }

    getStatusText(status) {
        console.log('🎯 DEBUG: Getting status text for:', status);
        
        const statusMap = {
            'pending': 'Waiting...',
            'downloading': 'Downloading...',
            'completed': 'Completed ✓',
            'failed': 'Failed ✗',
            'skipped': 'Skipped',
            'success': 'Completed ✓',
            'error': 'Failed ✗'
        };
        
        const result = statusMap[status] || status || 'Unknown';
        console.log('🎯 DEBUG: Status text result:', result);
        return result;
    }

    onItemComplete(data) {
        console.log('🎯 DEBUG: Item completed:', data);
        
        // Update the specific item in the queue if we have access to it
        const queueItems = document.querySelectorAll('.queue-item');
        if (data.item && data.item.title) {
            queueItems.forEach(item => {
                const titleElement = item.querySelector('.queue-title');
                const statusElement = item.querySelector('.queue-status');
                
                if (titleElement && titleElement.textContent === data.item.title) {
                    if (statusElement) {
                        statusElement.textContent = 'Completed ✓';
                        statusElement.className = 'queue-status status-completed';
                    }
                    item.className = 'queue-item completed';
                }
            });
        }
    }

    onItemError(data) {
        console.log('🎯 DEBUG: Item error:', data);
        
        // Update the specific item in the queue if we have access to it
        const queueItems = document.querySelectorAll('.queue-item');
        if (data.item && data.item.title) {
            queueItems.forEach(item => {
                const titleElement = item.querySelector('.queue-title');
                const statusElement = item.querySelector('.queue-status');
                
                if (titleElement && titleElement.textContent === data.item.title) {
                    if (statusElement) {
                        statusElement.textContent = 'Failed ✗';
                        statusElement.className = 'queue-status status-failed';
                    }
                    item.className = 'queue-item failed';
                }
            });
        }
    }

    onDownloadError(error) {
        console.error('🎯 DEBUG: Download error:', error);
        this.showError('Download error: ' + error.message);
    }

    updateDownloadControls() {
        const downloadBtn = document.getElementById('startDownloadBtn');
        const stopBtn = document.getElementById('stopDownloadBtn');
        
        if (downloadBtn) {
            downloadBtn.disabled = this.isDownloading;
            if (this.isDownloading) {
                downloadBtn.innerHTML = '<span>⏳</span> Downloading...';
                downloadBtn.style.display = 'none';
            } else {
                downloadBtn.innerHTML = '<span>⬇️</span> Start Download';
                downloadBtn.style.display = 'inline-flex';
            }
        }
        
        if (stopBtn) {
            stopBtn.disabled = !this.isDownloading;
            stopBtn.style.display = this.isDownloading ? 'inline-flex' : 'none';
        }
    }

    saveSettingsToStorage() {
        try {
            localStorage.setItem('pinterestDownloaderSettings', JSON.stringify(this.settings));
        } catch (error) {
            console.error('Error saving settings to storage:', error);
        }
    }

    async loadSettings() {
        try {
            // Load settings from electronAPI or localStorage
            let savedSettings = null;
            if (window.electronAPI && window.electronAPI.getPinterestSettings) {
                savedSettings = await window.electronAPI.getPinterestSettings();
            } else {
                // Fallback to localStorage
                const stored = localStorage.getItem('pinterest-downloader-settings');
                if (stored) {
                    savedSettings = JSON.parse(stored);
                }
            }
            
            if (savedSettings) {
                this.settings = { ...this.settings, ...savedSettings };
                this.applySettingsToUI();
            }
        } catch (error) {
            console.error('Error loading settings:', error);
        }
    }

    async saveSettings() {
        try {
            // Collect settings from UI
            this.settings = {
                // Download settings
                downloadLocation: document.getElementById('saveLocation')?.value || this.settings.downloadLocation,
                imageQuality: document.getElementById('imageQuality')?.value || this.settings.imageQuality,

                skipExisting: document.getElementById('skipExisting')?.checked || this.settings.skipExisting,
                
                // General settings
                defaultDownloadLocation: document.getElementById('defaultSaveLocation')?.value || this.settings.defaultDownloadLocation,
                concurrentDownloads: parseInt(document.getElementById('maxConcurrentDownloads')?.value) || this.settings.concurrentDownloads,
                requestTimeout: (parseInt(document.getElementById('downloadTimeout')?.value) || 30) * 1000,
                autoRetry: document.getElementById('autoRetry')?.checked || this.settings.autoRetry,
                maxRetries: parseInt(document.getElementById('retryAttempts')?.value) || this.settings.maxRetries,
                
                // Advanced settings
                requestDelay: parseInt(document.getElementById('requestDelay')?.value) || this.settings.requestDelay,
                customUserAgent: document.getElementById('userAgent')?.value || this.settings.customUserAgent,
                enableLogging: document.getElementById('enableLogging')?.checked || this.settings.enableLogging,
                saveMetadata: document.getElementById('preserveMetadata')?.checked || this.settings.saveMetadata
            };
            
            // Save settings using electronAPI or localStorage
            if (window.electronAPI && window.electronAPI.savePinterestSettings) {
                await window.electronAPI.savePinterestSettings(this.settings);
            } else {
                // Fallback to localStorage
                localStorage.setItem('pinterest-downloader-settings', JSON.stringify(this.settings));
            }
            
            this.showSuccess('Settings saved successfully');
        } catch (error) {
            console.error('Error saving settings:', error);
            this.showError('Failed to save settings');
        }
    }

    async resetSettings() {
        try {
            // Reset settings to defaults
            this.settings = {
                // Download settings
                downloadLocation: '',
                imageQuality: 'original',

                skipExisting: false,
                
                // General settings
                defaultDownloadLocation: '',
                concurrentDownloads: 3,
                requestTimeout: 30000,
                autoRetry: true,
                maxRetries: 3,
                
                // Advanced settings
                requestDelay: 1000,
                customUserAgent: '',
                enableLogging: true,
                saveMetadata: false
            };
            
            // Clear stored settings
            if (window.electronAPI && window.electronAPI.resetPinterestSettings) {
                await window.electronAPI.resetPinterestSettings();
            } else {
                localStorage.removeItem('pinterest-downloader-settings');
            }
            
            this.applySettingsToUI();
            this.showSuccess('Settings reset to defaults');
        } catch (error) {
            console.error('Error resetting settings:', error);
            this.showError('Failed to reset settings');
        }
    }

    applySettingsToUI() {
        // Apply download settings
        if (document.getElementById('saveLocation')) {
            document.getElementById('saveLocation').value = this.settings.downloadLocation || '';
        }
        if (document.getElementById('imageQuality')) {
            document.getElementById('imageQuality').value = this.settings.imageQuality || 'original';
        }

        if (document.getElementById('skipExisting')) {
            document.getElementById('skipExisting').checked = this.settings.skipExisting !== false;
        }
        
        // Apply general settings
        if (document.getElementById('defaultSaveLocation')) {
            document.getElementById('defaultSaveLocation').value = this.settings.defaultDownloadLocation || '';
        }
        if (document.getElementById('maxConcurrentDownloads')) {
            document.getElementById('maxConcurrentDownloads').value = this.settings.concurrentDownloads || 3;
        }
        if (document.getElementById('downloadTimeout')) {
            document.getElementById('downloadTimeout').value = this.settings.requestTimeout / 1000 || 30;
        }
        if (document.getElementById('autoRetry')) {
            document.getElementById('autoRetry').checked = this.settings.autoRetry !== false;
        }
        if (document.getElementById('retryAttempts')) {
            document.getElementById('retryAttempts').value = this.settings.maxRetries || 3;
        }
        
        // Apply advanced settings
        if (document.getElementById('userAgent')) {
            document.getElementById('userAgent').value = this.settings.customUserAgent || '';
        }
        if (document.getElementById('requestDelay')) {
            document.getElementById('requestDelay').value = this.settings.requestDelay || 1000;
        }
        if (document.getElementById('enableLogging')) {
            document.getElementById('enableLogging').checked = this.settings.enableLogging !== false;
        }
        if (document.getElementById('preserveMetadata')) {
            document.getElementById('preserveMetadata').checked = this.settings.saveMetadata !== false;
        }
    }

    async refreshHistory() {
        try {
            console.log('🔄 Refreshing Pinterest download history...');
            
            // Get history from backend via electronAPI
            let history = [];
            if (window.electronAPI?.getPinterestHistory) {
                history = await window.electronAPI.getPinterestHistory();
                console.log('📊 Retrieved history from backend:', history.length, 'items');
            } else {
                // Fallback to localStorage
                const storedHistory = localStorage.getItem('pinterest-downloader-history');
                if (storedHistory) {
                    history = JSON.parse(storedHistory);
                    console.log('📊 Retrieved history from localStorage:', history.length, 'items');
                }
            }
            
            this.downloadHistory = history;
            this.renderHistory(history);
            
            // Show success message
            this.showSuccess(`History refreshed - ${history.length} items loaded`);
        } catch (error) {
            console.error('Error loading history:', error);
            this.showError('Failed to load history');
        }
    }

    renderHistory(history = null) {
        const historyData = history || this.downloadHistory || [];
        const tbody = document.querySelector('.history-table tbody');
        if (!tbody) return;
        
        if (historyData.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">No download history found</td></tr>';
            return;
        }
        
        tbody.innerHTML = historyData.map(item => {
            const downloadDate = item.downloadDate ? new Date(item.downloadDate) : new Date();
            const formattedDate = downloadDate.toLocaleDateString() + ' ' + downloadDate.toLocaleTimeString();
            const statusClass = this.getStatusClass(item.status);
            const statusText = this.getStatusText(item.status);
            
            return `
                <tr>
                    <td>
                        <div class="history-thumbnail">
                            <i class="fab fa-pinterest"></i>
                        </div>
                    </td>
                    <td class="history-title" title="${item.title || 'Unknown'}">
                        ${this.truncateText(item.title || 'Unknown', 30)}
                    </td>
                    <td>
                        <a href="${item.url}" target="_blank" class="history-url text-primary" title="${item.url}">
                            ${this.truncateText(item.url, 40)}
                        </a>
                    </td>
                    <td class="history-size">${item.fileSize || 'Unknown'}</td>
                    <td class="history-date" title="${formattedDate}">
                        ${downloadDate.toLocaleDateString()}
                    </td>
                    <td>
                        <span class="badge ${statusClass}">${statusText}</span>
                    </td>
                    <td>
                        <div class="btn-group" role="group">
                            <button class="btn btn-sm btn-outline-primary" 
                                    onclick="window.pinterestDownloader.redownload('${item.id}')" 
                                    title="Redownload">
                                <i class="fas fa-redo"></i>
                            </button>
                            <button class="btn btn-sm btn-outline-danger" 
                                    onclick="window.pinterestDownloader.deleteHistoryItem('${item.id}')" 
                                    title="Delete">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    }

    getStatusClass(status) {
        const statusClasses = {
            'completed': 'bg-success',
            'failed': 'bg-danger',
            'pending': 'bg-warning',
            'downloading': 'bg-info',
            'skipped': 'bg-secondary'
        };
        return statusClasses[status] || 'bg-secondary';
    }

    truncateText(text, maxLength) {
        if (!text) return '';
        return text.length > maxLength ? text.substring(0, maxLength) + '...' : text;
    }

    filterHistory() {
        console.log('🔍 Filtering history...');
        
        const statusFilter = document.getElementById('statusFilter')?.value || 'all';
        const dateFrom = document.getElementById('dateFrom')?.value;
        const dateTo = document.getElementById('dateTo')?.value;
        const searchTerm = document.getElementById('historySearch')?.value?.toLowerCase() || '';
        
        console.log('Filter criteria:', { statusFilter, dateFrom, dateTo, searchTerm });
        
        if (!this.downloadHistory || !Array.isArray(this.downloadHistory)) {
            console.warn('No download history available for filtering');
            this.renderHistory([]);
            this.updateFilterInfo(0, 0);
            return;
        }
        
        let filteredHistory = [...this.downloadHistory];
        console.log('Initial history count:', filteredHistory.length);
        
        // Filter by status
        if (statusFilter !== 'all') {
            filteredHistory = filteredHistory.filter(item => {
                const itemStatus = item.status || 'unknown';
                return itemStatus === statusFilter;
            });
            console.log('After status filter:', filteredHistory.length);
        }
        
        // Filter by date range
        if (dateFrom) {
            filteredHistory = filteredHistory.filter(item => {
                const itemDate = new Date(item.downloadDate || item.download_date || Date.now());
                const fromDate = new Date(dateFrom);
                return itemDate >= fromDate;
            });
            console.log('After date from filter:', filteredHistory.length);
        }
        
        if (dateTo) {
            filteredHistory = filteredHistory.filter(item => {
                const itemDate = new Date(item.downloadDate || item.download_date || Date.now());
                const toDate = new Date(dateTo + 'T23:59:59');
                return itemDate <= toDate;
            });
            console.log('After date to filter:', filteredHistory.length);
        }
        
        // Filter by search term
        if (searchTerm) {
            filteredHistory = filteredHistory.filter(item => {
                const title = (item.title || '').toLowerCase();
                const url = (item.url || '').toLowerCase();
                const type = (item.type || '').toLowerCase();
                const description = (item.description || '').toLowerCase();
                
                return title.includes(searchTerm) ||
                       url.includes(searchTerm) ||
                       type.includes(searchTerm) ||
                       description.includes(searchTerm);
            });
            console.log('After search filter:', filteredHistory.length);
        }
        
        this.renderHistory(filteredHistory);
        this.updateFilterInfo(filteredHistory.length, this.downloadHistory.length);
    }
    
    updateFilterInfo(filteredCount, totalCount) {
        const filterInfo = document.getElementById('filterInfo');
        if (filterInfo) {
            filterInfo.textContent = `Showing ${filteredCount} of ${totalCount} items`;
        }
    }

    async exportHistory(format = 'csv') {
        try {
            // Try to use electronAPI for export first
            if (window.electronAPI?.exportPinterestHistory) {
                try {
                    const result = await window.electronAPI.exportPinterestHistory(format);
                    if (result.success && result.fileContent) {
                        // Download the file content to browser
                        const contentType = format === 'csv' ? 'text/csv' : 'application/vnd.ms-excel';
                        this.downloadFile(result.fileContent, result.fileName, contentType);
                        this.showSuccess(`History exported to ${format.toUpperCase()}`);
                        return;
                    } else if (result.success) {
                        this.showSuccess(`History exported to ${format.toUpperCase()}`);
                        return;
                    } else {
                        console.warn('Backend export failed, falling back to client-side export:', result.error);
                    }
                } catch (apiError) {
                    console.warn('electronAPI export failed, falling back to client-side export:', apiError);
                }
            }
            
            // Fallback to client-side export
            // Use local history data instead of this.downloader.getHistory()
            const history = this.downloadHistory || [];
            
            if (!history || history.length === 0) {
                this.showError('No history data to export');
                return;
            }

            let content = '';
            const headers = ['Title', 'Description', 'URL', 'Pin ID', 'Board Name', 'User Name', 'Status', 'Download Date', 'File Path'];
            
            if (format === 'csv') {
                content = headers.join(',') + '\n';
                content += history.map(item => {
                    return [
                        `"${(item.title || 'Unknown').replace(/"/g, '""')}",`,
                        `"${(item.description || '').replace(/"/g, '""')}",`,
                        `"${(item.url || '').replace(/"/g, '""')}",`,
                        `"${(item.pin_id || '').replace(/"/g, '""')}",`,
                        `"${(item.board_name || '').replace(/"/g, '""')}",`,
                        `"${(item.user_name || '').replace(/"/g, '""')}",`,
                        `"${(item.status || 'Unknown').replace(/"/g, '""')}",`,
                        `"${(item.download_date || '').replace(/"/g, '""')}",`,
                        `"${(item.file_path || '').replace(/"/g, '""')}"`
                    ].join('');
                }).join('\n');
                
                this.downloadFile(content, `pinterest_history_${new Date().toISOString().split('T')[0]}.csv`, 'text/csv');
            } else if (format === 'excel') {
                // For Excel, we'll create a simple HTML table that Excel can import
                content = '<table>';
                content += '<tr>' + headers.map(h => `<th>${h}</th>`).join('') + '</tr>';
                content += history.map(item => {
                    return '<tr>' + [
                        `<td>${item.title || 'Unknown'}</td>`,
                        `<td>${item.description || ''}</td>`,
                        `<td>${item.url || ''}</td>`,
                        `<td>${item.pin_id || ''}</td>`,
                        `<td>${item.board_name || ''}</td>`,
                        `<td>${item.user_name || ''}</td>`,
                        `<td>${item.status || 'Unknown'}</td>`,
                        `<td>${item.download_date || ''}</td>`,
                        `<td>${item.file_path || ''}</td>`
                    ].join('') + '</tr>';
                }).join('');
                content += '</table>';
                
                this.downloadFile(content, `pinterest_history_${new Date().toISOString().split('T')[0]}.xls`, 'application/vnd.ms-excel');
            }
            
            this.showSuccess(`History exported to ${format.toUpperCase()}`);
        } catch (error) {
            console.error('Error exporting history:', error);
            this.showError('Failed to export history');
        }
    }

    downloadFile(content, filename, mimeType) {
        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    async clearHistory() {
        if (confirm('Are you sure you want to clear all download history? This action cannot be undone.')) {
            try {
                console.log('🗑️ Clearing Pinterest download history...');
                
                // Clear history using electronAPI or localStorage
                if (window.electronAPI?.clearPinterestHistory) {
                    const result = await window.electronAPI.clearPinterestHistory();
                    console.log('Clear history result:', result);
                    
                    if (result && result.success) {
                        this.showSuccess('History cleared successfully');
                    } else {
                        throw new Error(result?.error || 'Failed to clear history');
                    }
                } else {
                    // Fallback to localStorage
                    localStorage.removeItem('pinterest-downloader-history');
                    this.showSuccess('History cleared successfully');
                }
                
                // Clear local history array and refresh
                this.downloadHistory = [];
                this.renderHistory([]);
                this.updateFilterInfo(0, 0);
                
                // Reset filter controls
                const statusFilter = document.getElementById('statusFilter');
                const dateFrom = document.getElementById('dateFrom');
                const dateTo = document.getElementById('dateTo');
                const historySearch = document.getElementById('historySearch');
                
                if (statusFilter) statusFilter.value = 'all';
                if (dateFrom) dateFrom.value = '';
                if (dateTo) dateTo.value = '';
                if (historySearch) historySearch.value = '';
                
                console.log('✅ History cleared and UI updated');
            } catch (error) {
                console.error('Error clearing history:', error);
                this.showError('Failed to clear history: ' + error.message);
            }
        }
    }

    async deleteHistoryItem(id) {
        if (confirm('Are you sure you want to delete this item?')) {
            try {
                // Delete history item using electronAPI or localStorage
                if (window.electronAPI?.deletePinterestHistoryItem) {
                    const result = await window.electronAPI.deletePinterestHistoryItem(id);
                    if (result.success) {
                        this.showSuccess('Item deleted successfully');
                    } else {
                        throw new Error(result.error || 'Failed to delete item');
                    }
                } else {
                    // Fallback to localStorage
                    const history = JSON.parse(localStorage.getItem('pinterest-downloader-history') || '[]');
                    const updatedHistory = history.filter(item => item.id !== id);
                    localStorage.setItem('pinterest-downloader-history', JSON.stringify(updatedHistory));
                    this.showSuccess('Item deleted successfully');
                }
                
                // Remove from local history array and re-render
                this.downloadHistory = this.downloadHistory.filter(item => item.id !== id);
                this.renderHistory(this.downloadHistory);
                
                // Update filter info
                const filterInfo = document.getElementById('filterInfo');
                if (filterInfo) {
                    const totalCount = this.downloadHistory.length;
                    filterInfo.textContent = `Showing ${totalCount} of ${totalCount} items`;
                }
            } catch (error) {
                console.error('Error deleting item:', error);
                this.showError('Failed to delete item: ' + error.message);
            }
        }
    }

    // Additional history management functions
    redownload(itemId) {
         const item = this.downloadHistory.find(h => h.id === itemId);
         if (!item) {
             this.showError('History item not found');
             return;
         }
         
         // Set the URL in the input and trigger analysis
         const urlInput = document.getElementById('singleUrl');
         if (urlInput) {
             urlInput.value = item.url;
             this.analyzeUrl();
             this.switchTab('download');
             this.showSuccess('URL loaded for redownload');
         }
     }
     
     deleteHistoryItem(itemId) {
         if (confirm('Are you sure you want to delete this history item?')) {
             this.downloadHistory = this.downloadHistory.filter(h => h.id !== itemId);
             this.saveHistory();
             this.renderHistory();
             this.showSuccess('History item deleted');
         }
     }
    
    saveHistory() {
        try {
            localStorage.setItem('pinterest_download_history', JSON.stringify(this.downloadHistory));
        } catch (error) {
            console.error('Error saving history:', error);
        }
    }





    getImageQualityUrl(originalUrl, quality = 'high') {
        if (!originalUrl || quality === 'original') {
            return originalUrl;
        }
        
        // Pinterest image URL patterns and quality mappings
        const qualityMap = {
            'high': '736x',
            'medium': '564x', 
            'low': '236x'
        };
        
        const targetSize = qualityMap[quality] || '736x';
        
        // Replace existing size parameters in Pinterest URLs
        if (originalUrl.includes('pinimg.com')) {
            return originalUrl.replace(/\/\d+x\//g, `/${targetSize}/`);
        }
        
        return originalUrl;
    }
    
    loadHistory() {
        try {
            const saved = localStorage.getItem('pinterest_download_history');
            if (saved) {
                this.downloadHistory = JSON.parse(saved);
            }
        } catch (error) {
            console.error('Error loading history:', error);
            this.downloadHistory = [];
        }
    }

    async openFile(filePath) {
        try {
            if (window.electronAPI?.openFile) {
                await window.electronAPI.openFile(filePath);
            } else {
                // Fallback for web environment
                this.showInfo('File opening not supported in web environment');
            }
        } catch (error) {
            console.error('Error opening file:', error);
            this.showError('Failed to open file');
        }
    }

    async openLocation(filePath) {
        try {
            if (window.electronAPI?.openFileLocation) {
                await window.electronAPI.openFileLocation(filePath);
            } else {
                // Fallback for web environment
                this.showInfo('File location opening not supported in web environment');
            }
        } catch (error) {
            console.error('Error opening location:', error);
            this.showError('Failed to open location');
        }
    }

    setLoading(loading) {
        const container = document.querySelector('.pinterest-downloader-container');
        if (loading) {
            container.classList.add('loading');
        } else {
            container.classList.remove('loading');
        }
    }

    updateUI() {
        this.updateDownloadControls();
        this.updateBulkInfo();
    }

    showSuccess(message) {
        this.showNotification(message, 'success');
    }

    showError(message) {
        this.showNotification(message, 'error');
    }

    showInfo(message) {
        this.showNotification(message, 'info');
    }

    showNotification(message, type = 'info') {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;
        
        // Add to page
        document.body.appendChild(notification);
        
        // Auto remove after 3 seconds
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 3000);
        
        console.log(`[${type.toUpperCase()}] ${message}`);
    }
}

// Initialize UI when DOM is loaded
let pinterestUI;

// Global initialization function
window.initPinterestModule = function() {
    console.log('🎯 DEBUG: initPinterestModule called');
    try {
        // Always create a new instance to ensure fresh state
        if (pinterestUI) {
            console.log('🎯 DEBUG: Cleaning up existing Pinterest Downloader instance');
            if (typeof pinterestUI.cleanup === 'function') {
                pinterestUI.cleanup();
            }
        }
        
        console.log('🎯 DEBUG: Creating new PinterestDownloaderUI instance');
        pinterestUI = new PinterestDownloaderUI();
        window.pinterestUI = pinterestUI;
        console.log('🎯 DEBUG: Pinterest Downloader UI initialized successfully');
        return true;
    } catch (error) {
        console.error('🎯 DEBUG: Error initializing Pinterest Downloader UI:', error);
        return false;
    }
};

// Global cleanup function
window.cleanupPinterestDownloader = function() {
    console.log('🎯 DEBUG: cleanupPinterestDownloader called');
    try {
        if (pinterestUI && typeof pinterestUI.cleanup === 'function') {
            pinterestUI.cleanup();
        }
        
        // Reset global variables
        pinterestUI = null;
        window.pinterestUI = null;
        
        console.log('🎯 DEBUG: Pinterest Downloader cleanup completed');
        return true;
    } catch (error) {
        console.error('🎯 DEBUG: Error cleaning up Pinterest Downloader:', error);
        return false;
    }
};

document.addEventListener('DOMContentLoaded', () => {
    console.log('🎯 DEBUG: DOMContentLoaded in Pinterest script.js');
    if (!pinterestUI) {
        window.initPinterestModule();
    }
});

// Export for global access
window.pinterestUI = pinterestUI;