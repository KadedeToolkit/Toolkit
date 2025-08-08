class FacebookDownloaderUI {
    constructor() {
        this.downloadHistory = [];
        this.settings = {
            downloadPath: '',
            quality: 'hd',
            format: 'mp4',
            enableLogging: true,
            carouselMode: 'all',
            includeCaption: true,
            namingMode: 'url_id',
            customPrefix: '',
            usePuppeteer: false
        };
        this.currentDownloads = new Map();
        this.downloadQueue = [];
        this.isDownloading = false;
        this.currentPage = 1;
        this.itemsPerPage = 10;
        this.filteredHistory = [];
        this.downloadLog = [];
        this.isDialogOpen = false; // Prevent multiple dialogs
        this.isFileDialogOpen = false; // Prevent multiple file dialogs
        this.isClearHistoryDialogOpen = false; // Prevent multiple clear history dialogs
        this.isExportLogDialogOpen = false; // Prevent multiple export log dialogs
        this.importedFileUrls = []; // Store URLs from imported file separately
        this.eventListenersSetup = false; // Prevent duplicate event listeners
        
        this.init();
    }

    async init() {
        this.loadSettings();
        this.loadHistory();
        this.loadDownloadLog();
        
        // Clean orphaned log entries on startup
        const removedCount = this.cleanOrphanedLogEntries();
        if (removedCount > 0) {
            console.log(`Startup cleanup: removed ${removedCount} orphaned log entries`);
        }
        
        // Load download path from backend if available
        if (window.electronAPI && window.electronAPI.facebookGetDownloadPath) {
            try {
                const result = await window.electronAPI.facebookGetDownloadPath();
                if (result.success && result.downloadPath) {
                    this.settings.downloadPath = result.downloadPath;
                }
            } catch (error) {
                console.warn('Failed to load download path from backend:', error);
            }
        }
        
        this.setupEventListeners();
        this.setupTabNavigation();
        this.setupInputMethods();
        this.updateUI();
        this.updateHistoryDisplay();
        this.updateStats();
    }

    setupEventListeners() {
        // Prevent duplicate event listeners
        if (this.eventListenersSetup) {
            console.log('Event listeners already setup, skipping...');
            return;
        }
        
        this.eventListenersSetup = true;
        
        // Download actions
        document.getElementById('facebook-download-btn').addEventListener('click', () => this.startDownload());
        document.getElementById('facebook-pause-btn').addEventListener('click', () => this.pauseDownload());
        document.getElementById('facebook-stop-btn').addEventListener('click', () => this.stopDownload());
        
        // URL input
        document.getElementById('facebook-url-input').addEventListener('input', (e) => this.validateUrl(e.target.value));
        document.getElementById('facebook-batch-urls').addEventListener('input', (e) => this.updateBatchCount(e.target.value));
        
        // Paste and Clear buttons
        document.getElementById('paste-single-url').addEventListener('click', () => this.pasteSingleUrl());
        document.getElementById('clear-single-url').addEventListener('click', () => this.clearSingleUrl());
        document.getElementById('paste-batch-urls').addEventListener('click', () => this.pasteBatchUrls());
        document.getElementById('clear-batch-urls').addEventListener('click', () => this.clearBatchUrls());
        document.getElementById('clear-import-file').addEventListener('click', () => this.clearImportFile());
        
        // File import
        const fileInput = document.getElementById('file-input-element');
        const dropZone = document.getElementById('file-drop-zone');
        
        fileInput.addEventListener('change', (e) => {
            this.isFileDialogOpen = false; // Reset flag when file is selected
            this.handleFileImport(e.target.files[0]);
        });
        dropZone.addEventListener('click', (e) => {
            // Prevent multiple file dialogs
            if (this.isFileDialogOpen) {
                console.log('File dialog already open, ignoring request');
                return;
            }
            
            this.isFileDialogOpen = true;
            fileInput.click();
            
            // Reset flag when file is selected or dialog is cancelled
            const resetFlag = () => {
                this.isFileDialogOpen = false;
                window.removeEventListener('focus', resetFlag);
            };
            
            // Add focus listener to detect when dialog is closed
            setTimeout(() => {
                window.addEventListener('focus', resetFlag);
            }, 100);
            
            // Fallback timeout in case focus event doesn't fire
            setTimeout(() => {
                this.isFileDialogOpen = false;
            }, 3000);
        });
        dropZone.addEventListener('dragover', (e) => this.handleDragOver(e));
        dropZone.addEventListener('dragleave', (e) => this.handleDragLeave(e));
        dropZone.addEventListener('drop', (e) => this.handleFileDrop(e));
        
        // Settings
        document.getElementById('facebook-browse-folder').addEventListener('click', () => this.chooseDownloadPath());
        document.getElementById('facebook-quality-select').addEventListener('change', (e) => this.updateSetting('quality', e.target.value));
        document.getElementById('facebook-format-select').addEventListener('change', (e) => this.updateSetting('format', e.target.value));
        document.getElementById('facebook-content-type').addEventListener('change', (e) => this.updateSetting('contentType', e.target.value));
        
        // Puppeteer option
        const puppeteerCheckbox = document.getElementById('use-puppeteer');
        if (puppeteerCheckbox) {
            puppeteerCheckbox.addEventListener('change', (e) => this.updateSetting('usePuppeteer', e.target.checked));
        }
        
        // Carousel options
        document.querySelectorAll('input[name="carousel-mode"]').forEach(radio => {
            radio.addEventListener('change', (e) => this.updateSetting('carouselMode', e.target.value));
        });
        
        document.getElementById('include-caption').addEventListener('change', (e) => {
            this.updateSetting('includeCaption', e.target.checked);
        });
        
        // Naming options
        document.querySelectorAll('input[name="naming-mode"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                this.updateSetting('namingMode', e.target.value);
                this.toggleCustomPrefix(e.target.value === 'custom');
            });
        });
        
        document.getElementById('custom-prefix').addEventListener('input', (e) => {
            this.updateSetting('customPrefix', e.target.value);
        });
        
        // Logging
        document.getElementById('enable-logging').addEventListener('change', (e) => {
            this.updateSetting('enableLogging', e.target.checked);
        });
        
        document.getElementById('export-log').addEventListener('click', () => this.exportDownloadLog());
        document.getElementById('sync-logs').addEventListener('click', () => this.syncLogsWithHistory());
        
        // History
        document.getElementById('facebook-clear-history').addEventListener('click', () => this.clearHistory());
        
        // History filters
        document.getElementById('filter-type').addEventListener('change', () => this.applyFilters());
        document.getElementById('filter-status').addEventListener('change', () => this.applyFilters());
        document.getElementById('search-history').addEventListener('input', () => this.applyFilters());
    }

    setupTabNavigation() {
        const tabBtns = document.querySelectorAll('.tab-btn');
        const tabContents = document.querySelectorAll('.tab-content');
        
        tabBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const targetTab = btn.dataset.tab;
                
                // Update tab buttons
                tabBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                
                // Update tab contents
                tabContents.forEach(content => {
                    content.classList.remove('active');
                    if (content.id === `${targetTab}-tab`) {
                        content.classList.add('active');
                    }
                });
                
                // Update history display when switching to history tab
                if (targetTab === 'history') {
                    this.updateHistoryDisplay();
                }
            });
        });
    }

    setupInputMethods() {
        const methodBtns = document.querySelectorAll('.method-btn');
        const inputMethods = document.querySelectorAll('.input-method');
        
        methodBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const targetMethod = btn.dataset.method;
                
                // Update method buttons
                methodBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                
                // Update input methods
                inputMethods.forEach(method => {
                    method.classList.remove('active');
                    if (method.id === `${targetMethod}-input`) {
                        method.classList.add('active');
                    }
                });
                
                // Update count display based on active method
                this.updateCountDisplay(targetMethod);
            });
        });
    }
    
    updateCountDisplay(method) {
        const batchCountElement = document.getElementById('batch-count');
        if (!batchCountElement) return;
        
        switch (method) {
            case 'single':
                batchCountElement.textContent = '';
                break;
            case 'batch':
                const batchText = document.getElementById('facebook-batch-urls').value.trim();
                this.updateBatchCount(batchText);
                break;
            case 'file':
                this.updateFileUrlCount(this.importedFileUrls.length);
                break;
        }
    }

    validateUrl(url) {
        const urlInput = document.getElementById('facebook-url-input');
        const isValid = this.isValidFacebookUrl(url);
        
        if (url && !isValid) {
            urlInput.style.borderColor = '#e74c3c';
        } else {
            urlInput.style.borderColor = '#ddd';
        }
        
        return isValid;
    }

    updateBatchCount(text) {
        const urls = text.split('\n').filter(line => line.trim() && this.isValidFacebookUrl(line.trim()));
        document.getElementById('batch-count').textContent = `${urls.length} URLs`;
    }

    updateFileUrlCount(count) {
        // Update the batch count display when in file mode
        const batchCountElement = document.getElementById('batch-count');
        if (batchCountElement) {
            batchCountElement.textContent = `${count} URLs from file`;
        }
    }

    handleFileImport(file) {
        if (!file) return;
        
        const reader = new FileReader();
        reader.onload = (e) => {
            const content = e.target.result;
            const urls = content.split('\n')
                .map(line => line.trim())
                .filter(line => line && this.isValidFacebookUrl(line));
            
            // Store URLs separately for file import mode
            this.importedFileUrls = urls;
            
            // Show file preview with URL list
            const preview = document.getElementById('file-preview');
            const urlPreview = urls.length > 5 
                ? urls.slice(0, 5).join('\n') + `\n... and ${urls.length - 5} more URLs`
                : urls.join('\n');
            
            preview.innerHTML = `
                <div class="file-info">
                    <strong>File:</strong> ${file.name}<br>
                    <strong>Size:</strong> ${(file.size / 1024).toFixed(2)} KB<br>
                    <strong>URLs found:</strong> ${urls.length}
                </div>
                <div class="url-preview">
                    <strong>Preview:</strong><br>
                    <pre>${urlPreview}</pre>
                </div>
            `;
            preview.classList.add('show');
            
            // Show clear button
            const fileActions = document.getElementById('file-actions');
            fileActions.style.display = 'flex';
            
            // Update batch count display for file mode
            this.updateFileUrlCount(urls.length);
            
            this.showNotification(`File imported: ${urls.length} URLs found`, 'success');
        };
        reader.readAsText(file);
    }

    handleDragOver(e) {
        e.preventDefault();
        e.currentTarget.classList.add('dragover');
    }

    handleDragLeave(e) {
        e.preventDefault();
        e.currentTarget.classList.remove('dragover');
    }

    handleFileDrop(e) {
        e.preventDefault();
        e.target.classList.remove('dragover');
        
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            this.handleFileImport(files[0]);
        }
    }

    async pasteSingleUrl() {
        try {
            const text = await navigator.clipboard.readText();
            const urlInput = document.getElementById('facebook-url-input');
            urlInput.value = text.trim();
            this.validateUrl(text.trim());
            this.showNotification('URL pasted from clipboard', 'success');
        } catch (err) {
            this.showNotification('Failed to paste from clipboard. Please paste manually.', 'error');
        }
    }

    clearSingleUrl() {
        const urlInput = document.getElementById('facebook-url-input');
        urlInput.value = '';
        this.validateUrl('');
        this.showNotification('Single URL cleared', 'success');
    }

    async pasteBatchUrls() {
        try {
            const text = await navigator.clipboard.readText();
            const batchInput = document.getElementById('facebook-batch-urls');
            
            // Get existing URLs
            const existingUrls = batchInput.value.trim() ? 
                batchInput.value.split('\n').map(url => url.trim()).filter(url => url) : [];
            
            // Get new URLs from clipboard
            const newUrls = text.trim().split('\n').map(url => url.trim()).filter(url => url);
            
            // Combine and remove duplicates
            const allUrls = [...existingUrls, ...newUrls];
            const uniqueUrls = [...new Set(allUrls)];
            
            // Update textarea with unique URLs
            batchInput.value = uniqueUrls.join('\n');
            
            this.updateBatchCount(batchInput.value);
            
            const addedCount = uniqueUrls.length - existingUrls.length;
            if (addedCount > 0) {
                this.showNotification(`${addedCount} new URLs pasted from clipboard`, 'success');
            } else {
                this.showNotification('No new URLs added (duplicates removed)', 'info');
            }
        } catch (err) {
            this.showNotification('Failed to paste from clipboard. Please paste manually.', 'error');
        }
    }

    clearBatchUrls() {
        const batchInput = document.getElementById('facebook-batch-urls');
        batchInput.value = '';
        this.updateBatchCount('');
        this.showNotification('Batch URLs cleared', 'success');
    }

    clearImportFile() {
        const fileInput = document.getElementById('file-input-element');
        const filePreview = document.getElementById('file-preview');
        const fileActions = document.getElementById('file-actions');
        
        // Clear file input
        fileInput.value = '';
        
        // Clear imported URLs array
        this.importedFileUrls = [];
        
        // Hide file preview and actions
        filePreview.innerHTML = '';
        filePreview.classList.remove('show');
        fileActions.style.display = 'none';
        
        // Update count display
        this.updateFileUrlCount(0);
        
        this.showNotification('Imported file cleared', 'success');
    }

    async startDownload() {
        if (this.isDownloading) return;
        
        const urls = this.getUrlsToDownload();
        if (urls.length === 0) {
            this.showNotification('Please enter valid Facebook URLs', 'warning');
            return;
        }
        
        this.isDownloading = true;
        this.downloadQueue = [...urls];
        this.updateDownloadButtons();
        this.showProgressContainer();
        
        try {
            await this.processDownloadQueue();
        } catch (error) {
            console.error('Download error:', error);
            this.showNotification('Download failed: ' + error.message, 'error');
        } finally {
            this.isDownloading = false;
            this.updateDownloadButtons();
        }
    }

    getUrlsToDownload() {
        const activeMethod = document.querySelector('.method-btn.active').dataset.method;
        let urls = [];
        
        switch (activeMethod) {
            case 'single':
                const singleUrl = document.getElementById('facebook-url-input').value.trim();
                if (singleUrl && this.isValidFacebookUrl(singleUrl)) {
                    urls = [singleUrl];
                }
                break;
                
            case 'batch':
                const batchText = document.getElementById('facebook-batch-urls').value;
                urls = batchText.split('\n')
                    .map(line => line.trim())
                    .filter(line => line && this.isValidFacebookUrl(line));
                break;
                
            case 'file':
                // URLs from imported file
                urls = this.importedFileUrls.filter(url => this.isValidFacebookUrl(url));
                break;
        }
        
        return urls;
    }

    async processDownloadQueue() {
        const totalUrls = this.downloadQueue.length;
        let completed = 0;
        
        for (const url of this.downloadQueue) {
            if (!this.isDownloading) break;
            
            try {
                this.updateProgress(completed, totalUrls, `Downloading: ${url}`);
                await this.downloadSingleUrl(url);
                completed++;
            } catch (error) {
                console.error(`Failed to download ${url}:`, error);
                this.logDownload(url, 'error', error.message);
            }
        }
        
        this.updateProgress(completed, totalUrls, 'Download completed');
        this.showNotification(`Downloaded ${completed} of ${totalUrls} items`, 'success');
    }

    async downloadSingleUrl(url) {
        try {
            const downloadId = Date.now().toString();
            const filename = this.generateFilename(url);
            
            // Add to current downloads
            this.currentDownloads.set(downloadId, {
                url,
                filename,
                status: 'downloading',
                progress: 0
            });
            
            // Use backend download API
            if (!window.electronAPI || !window.electronAPI.facebookDownloadContent) {
                throw new Error('Facebook download API not available. Please ensure the application is properly initialized.');
            }
            
            const options = {
                downloadPath: this.settings.downloadPath,
                quality: this.settings.quality,
                format: this.settings.format,
                filename: filename,
                usePuppeteer: this.settings.usePuppeteer
            };
            
            const result = await window.electronAPI.facebookDownloadContent([url], options);
            
            if (result.success) {
                // Extract title and caption from result
                const resultData = result.results[0] || {};
                const contentInfo = resultData.contentInfo || {};
                const title = contentInfo.title || resultData.title || resultData.metadata?.title || 'Tidak ada judul';
                const caption = contentInfo.caption || contentInfo.description || resultData.caption || resultData.metadata?.caption || resultData.description || 'Tidak ada caption';
                
                const downloadInfo = {
                    url,
                    filename: resultData.filename || filename,
                    timestamp: new Date().toISOString(),
                    quality: this.settings.quality,
                    format: this.settings.format,
                    status: 'completed',
                    path: resultData.outputPath || this.settings.downloadPath || 'Downloads',
                    method: this.settings.usePuppeteer ? 'Puppeteer' : 'Standard',
                    title: title,
                    caption: caption
                };
                
                this.addToHistory(downloadInfo);
                this.logDownload(url, 'success', downloadInfo.filename, title, caption);
                this.currentDownloads.delete(downloadId);
                
                return downloadInfo;
            } else {
                throw new Error(result.error || 'Download failed');
            }
        } catch (error) {
            const downloadId = Date.now().toString();
            this.logDownload(url, 'error', error.message, 'Error - tidak ada judul', 'Error - tidak ada caption');
            this.currentDownloads.delete(downloadId);
            throw error;
        }
    }

    pauseDownload() {
        // Implementation for pause functionality
        this.showNotification('Download paused', 'info');
    }

    stopDownload() {
        this.isDownloading = false;
        this.downloadQueue = [];
        this.currentDownloads.clear();
        this.updateDownloadButtons();
        this.hideProgressContainer();
        this.showNotification('Download stopped', 'info');
    }

    updateProgress(completed, total, currentItem) {
        const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
        
        document.getElementById('facebook-progress-bar').style.width = `${percent}%`;
        document.getElementById('facebook-progress-text').textContent = `${completed} of ${total} completed`;
        document.getElementById('facebook-progress-percent').textContent = `${percent}%`;
        document.getElementById('current-item').textContent = completed;
        document.getElementById('total-items').textContent = total;
        if (currentItem) {
            document.getElementById('current-download-info').textContent = `Downloading: ${currentItem}`;
        }
    }

    updateDownloadButtons() {
        const startBtn = document.getElementById('facebook-download-btn');
        const pauseBtn = document.getElementById('facebook-pause-btn');
        const stopBtn = document.getElementById('facebook-stop-btn');
        
        startBtn.disabled = this.isDownloading;
        pauseBtn.disabled = !this.isDownloading;
        stopBtn.disabled = !this.isDownloading;
    }

    showProgressContainer() {
        document.getElementById('facebook-progress-container').classList.add('show');
    }

    hideProgressContainer() {
        document.getElementById('facebook-progress-container').classList.remove('show');
    }

    toggleCustomPrefix(show) {
        const customInput = document.getElementById('custom-prefix');
        customInput.style.display = show ? 'inline-block' : 'none';
    }

    isValidFacebookUrl(url) {
        const facebookPatterns = [
            /^https?:\/\/(www\.|m\.|mobile\.)?facebook\.com\/.+/,
            /^https?:\/\/(www\.|m\.)?fb\.watch\/.+/,
            /^https?:\/\/(www\.|m\.)?fb\.com\/.+/
        ];
        
        return facebookPatterns.some(pattern => pattern.test(url));
    }

    generateFilename(url) {
        const urlId = this.extractUrlId(url);
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        
        switch (this.settings.namingMode) {
            case 'url_id':
                return `facebook_${urlId}.${this.settings.format}`;
            case 'timestamp':
                return `facebook_${timestamp}.${this.settings.format}`;
            case 'custom':
                const prefix = this.settings.customPrefix || 'facebook';
                return `${prefix}_${urlId}.${this.settings.format}`;
            default:
                return `facebook_${urlId}.${this.settings.format}`;
        }
    }

    extractUrlId(url) {
        // Extract ID from Facebook URL
        const patterns = [
            /\/posts\/(\d+)/,
            /\/videos\/(\d+)/,
            /\/photos\/[^/]+\/(\d+)/,
            /story_fbid=(\d+)/,
            /fbid=(\d+)/
        ];
        
        for (const pattern of patterns) {
            const match = url.match(pattern);
            if (match) {
                return match[1];
            }
        }
        
        // Fallback to hash of URL
        return this.hashCode(url).toString();
    }

    hashCode(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32bit integer
        }
        return Math.abs(hash);
    }

    addToHistory(downloadInfo) {
        this.downloadHistory.unshift(downloadInfo);
        this.saveHistory();
        this.updateHistoryDisplay();
        this.updateStats();
    }

    logDownload(url, status, details, title = '', caption = '') {
        if (!this.settings.enableLogging) return;
        
        const logEntry = {
            timestamp: new Date().toISOString(),
            url,
            status,
            details,
            filename: status === 'success' ? details : '',
            path: this.settings.downloadPath || 'Downloads',
            title: title || 'Tidak ada judul',
            caption: caption || 'Tidak ada caption'
        };
        
        this.downloadLog.unshift(logEntry);
        this.saveDownloadLog();
    }

    applyFilters() {
        const typeFilter = document.getElementById('history-filter-type').value;
        const dateFilter = document.getElementById('history-filter-date').value;
        const searchTerm = document.getElementById('history-search').value.toLowerCase();
        
        this.filteredHistory = this.downloadHistory.filter(item => {
            // Type filter
            if (typeFilter !== 'all' && !item.filename.includes(typeFilter)) {
                return false;
            }
            
            // Date filter
            if (dateFilter) {
                const itemDate = new Date(item.timestamp).toDateString();
                const filterDate = new Date(dateFilter).toDateString();
                if (itemDate !== filterDate) {
                    return false;
                }
            }
            
            // Search filter
            if (searchTerm && !item.url.toLowerCase().includes(searchTerm) && 
                !item.filename.toLowerCase().includes(searchTerm)) {
                return false;
            }
            
            return true;
        });
        
        this.currentPage = 1;
        this.updateHistoryDisplay();
    }

    updateHistoryDisplay() {
        const historyList = document.getElementById('facebook-history-list');
        const history = this.filteredHistory.length > 0 ? this.filteredHistory : this.downloadHistory;
        
        if (history.length === 0) {
            historyList.innerHTML = `
                <div class="no-history">
                    <i class="fas fa-history"></i>
                    <p>No downloads yet</p>
                    <p class="sub-text">Your download history will appear here</p>
                </div>
            `;
            return;
        }
        
        // Pagination
        const startIndex = (this.currentPage - 1) * this.itemsPerPage;
        const endIndex = startIndex + this.itemsPerPage;
        const pageItems = history.slice(startIndex, endIndex);
        
        historyList.innerHTML = pageItems.map(item => this.createHistoryItemHTML(item)).join('');
        this.updatePagination(history.length);
        
        // Add event listeners to history items
        this.setupHistoryItemListeners();
    }

    createHistoryItemHTML(item) {
        const date = new Date(item.timestamp).toLocaleDateString();
        const time = new Date(item.timestamp).toLocaleTimeString();
        const fileType = this.getFileType(item.filename);
        
        return `
            <div class="history-item" data-url="${item.url}">
                <div class="history-item-icon ${fileType}">
                    <i class="fas fa-${this.getFileIcon(fileType)}"></i>
                </div>
                <div class="history-item-info">
                    <div class="history-item-title">${item.filename}</div>
                    <div class="history-item-details">
                        <span><i class="fas fa-calendar"></i> ${date} ${time}</span>
                        <span><i class="fas fa-hd-video"></i> ${item.quality}</span>
                        <span><i class="fas fa-file"></i> ${item.format}</span>
                        <span><i class="fas fa-folder"></i> ${item.path}</span>
                        ${item.method ? `<span><i class="fas fa-cog"></i> ${item.method}</span>` : ''}
                    </div>
                </div>
                <div class="history-item-actions">
                    <button class="btn-open" onclick="facebookDownloader.openFile('${item.path}/${item.filename}')">
                        <i class="fas fa-external-link-alt"></i> Open
                    </button>
                    <button class="btn-remove" onclick="facebookDownloader.removeFromHistory('${item.url}')">
                        <i class="fas fa-trash"></i> Remove
                    </button>
                </div>
            </div>
        `;
    }

    getFileType(filename) {
        if (filename.includes('video') || filename.includes('.mp4') || filename.includes('.avi')) {
            return 'video';
        } else if (filename.includes('photo') || filename.includes('.jpg') || filename.includes('.png')) {
            return 'photo';
        } else if (filename.includes('reel')) {
            return 'reel';
        }
        return 'video';
    }

    getFileIcon(type) {
        switch (type) {
            case 'video': return 'play';
            case 'photo': return 'image';
            case 'reel': return 'video';
            default: return 'file';
        }
    }

    setupHistoryItemListeners() {
        // Event listeners are handled via onclick attributes in HTML
    }

    updatePagination(totalItems) {
        const totalPages = Math.ceil(totalItems / this.itemsPerPage);
        const pagination = document.querySelector('.pagination');
        
        if (totalPages <= 1) {
            pagination.style.display = 'none';
            return;
        }
        
        pagination.style.display = 'flex';
        
        let paginationHTML = `
            <button ${this.currentPage === 1 ? 'disabled' : ''} onclick="facebookDownloader.changePage(${this.currentPage - 1})">
                <i class="fas fa-chevron-left"></i>
            </button>
        `;
        
        for (let i = 1; i <= totalPages; i++) {
            if (i === this.currentPage || i === 1 || i === totalPages || 
                (i >= this.currentPage - 1 && i <= this.currentPage + 1)) {
                paginationHTML += `
                    <button class="${i === this.currentPage ? 'active' : ''}" onclick="facebookDownloader.changePage(${i})">
                        ${i}
                    </button>
                `;
            } else if (i === this.currentPage - 2 || i === this.currentPage + 2) {
                paginationHTML += '<span>...</span>';
            }
        }
        
        paginationHTML += `
            <button ${this.currentPage === totalPages ? 'disabled' : ''} onclick="facebookDownloader.changePage(${this.currentPage + 1})">
                <i class="fas fa-chevron-right"></i>
            </button>
        `;
        
        pagination.innerHTML = paginationHTML;
    }

    changePage(page) {
        const history = this.filteredHistory.length > 0 ? this.filteredHistory : this.downloadHistory;
        const totalPages = Math.ceil(history.length / this.itemsPerPage);
        
        if (page >= 1 && page <= totalPages) {
            this.currentPage = page;
            this.updateHistoryDisplay();
        }
    }

    updateStats() {
        const totalDownloads = this.downloadHistory.length;
        const successfulDownloads = this.downloadHistory.filter(item => item.status === 'completed').length;
        const failedDownloads = this.downloadHistory.filter(item => item.status === 'failed').length;
        const totalSize = this.downloadHistory.reduce((sum, item) => {
            return sum + (item.fileSize || 0);
        }, 0);
        
        // Update existing elements
        const totalElement = document.getElementById('facebook-total-downloads');
        const successfulElement = document.getElementById('facebook-successful-downloads');
        const failedElement = document.getElementById('facebook-failed-downloads');
        const sizeElement = document.getElementById('facebook-total-size');
        
        if (totalElement) totalElement.textContent = totalDownloads;
        if (successfulElement) successfulElement.textContent = successfulDownloads;
        if (failedElement) failedElement.textContent = failedDownloads;
        if (sizeElement) sizeElement.textContent = `${(totalSize / (1024 * 1024)).toFixed(2)} MB`;
    }

    openFile(filePath) {
        // Use Electron's shell to open file
        if (window.electronAPI) {
            window.electronAPI.openPath(filePath);
        } else {
            this.showNotification('File opening not available in this environment', 'warning');
        }
    }

    removeFromHistory(url) {
        this.downloadHistory = this.downloadHistory.filter(item => item.url !== url);
        // Also remove related log entries
        this.downloadLog = this.downloadLog.filter(logItem => logItem.url !== url);
        this.saveHistory();
        this.saveDownloadLog();
        this.updateHistoryDisplay();
        this.updateStats();
        this.showNotification('Item removed from history and logs', 'success');
    }

    clearHistory() {
        if (this.isClearHistoryDialogOpen) {
            console.log('Clear history dialog already open, ignoring request');
            return;
        }
        
        this.isClearHistoryDialogOpen = true;
        
        try {
            if (confirm('Are you sure you want to clear all download history and related logs?')) {
                this.downloadHistory = [];
                this.filteredHistory = [];
                this.downloadLog = [];
                this.saveHistory();
                this.saveDownloadLog();
                this.updateHistoryDisplay();
                this.updateStats();
                this.showNotification('History and logs cleared', 'success');
            }
        } finally {
            this.isClearHistoryDialogOpen = false;
        }
    }

    exportHistory() {
        if (this.downloadHistory.length === 0) {
            this.showNotification('Tidak ada history untuk diekspor', 'warning');
            return;
        }
        
        // Create CSV format for history with title and caption support
        const csvContent = this.convertHistoryToCSV(this.downloadHistory);
        // Add UTF-8 BOM for better Unicode support
        const utf8BOM = '\uFEFF';
        const blob = new Blob([utf8BOM + csvContent], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `facebook-download-history-${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        
        this.showNotification('History berhasil diekspor dengan dukungan Unicode', 'success');
    }
    
    convertHistoryToCSV(history) {
        const headers = ['Timestamp', 'URL', 'Filename', 'Path', 'Quality', 'Format', 'Status', 'Method', 'Title/Judul', 'Caption/Deskripsi'];
        const csvRows = [headers.join(',')];
        
        history.forEach(entry => {
            // Function to properly escape CSV fields with Unicode support
            const escapeCsvField = (field) => {
                if (field === null || field === undefined) field = '';
                if (typeof field !== 'string') field = String(field);
                
                // Always wrap in quotes and escape internal quotes
                return `"${field.replace(/"/g, '""')}"`;
            };
            
            const row = [
                escapeCsvField(entry.timestamp),
                escapeCsvField(entry.url),
                escapeCsvField(entry.filename),
                escapeCsvField(entry.path),
                escapeCsvField(entry.quality || 'N/A'),
                escapeCsvField(entry.format || 'N/A'),
                escapeCsvField(entry.status || 'completed'),
                escapeCsvField(entry.method || 'Standard'),
                escapeCsvField(entry.title || 'Tidak ada judul'),
                escapeCsvField(entry.caption || 'Tidak ada caption')
            ];
            csvRows.push(row.join(','));
        });
        
        return csvRows.join('\n');
    }

    exportDownloadLog() {
        if (this.isExportLogDialogOpen) {
            console.log('Export log already in progress, ignoring request');
            return;
        }
        
        this.isExportLogDialogOpen = true;
        
        try {
            if (this.downloadLog.length === 0) {
                this.showNotification('No download log to export', 'warning');
                return;
            }
            
            // Filter log entries to only include URLs that still exist in history
            const historyUrls = new Set(this.downloadHistory.map(item => item.url));
            const filteredLog = this.downloadLog.filter(logItem => historyUrls.has(logItem.url));
            
            if (filteredLog.length === 0) {
                this.showNotification('No valid log entries to export (all entries have been removed from history)', 'warning');
                return;
            }
            
            const csvContent = this.convertLogToCSV(filteredLog);
            // Add UTF-8 BOM for better Unicode support in Excel and other applications
            const utf8BOM = '\uFEFF';
            const blob = new Blob([utf8BOM + csvContent], { type: 'text/csv;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `facebook-download-log-${new Date().toISOString().split('T')[0]}.csv`;
            a.click();
            URL.revokeObjectURL(url);
            
            this.showNotification(`Log download berhasil diekspor (${filteredLog.length} entries) dengan dukungan Unicode`, 'success');
        } finally {
            this.isExportLogDialogOpen = false;
        }
    }

    convertLogToCSV(log) {
        const headers = ['Timestamp', 'URL', 'Status', 'Filename', 'Path', 'Details', 'Title/Judul', 'Caption/Deskripsi'];
        const csvRows = [headers.join(',')];
        
        log.forEach(entry => {
            // Function to properly escape CSV fields with Unicode support
            const escapeCsvField = (field) => {
                if (field === null || field === undefined) field = '';
                if (typeof field !== 'string') field = String(field);
                
                // Always wrap in quotes and escape internal quotes
                return `"${field.replace(/"/g, '""')}"`;
            };
            
            const row = [
                escapeCsvField(entry.timestamp),
                escapeCsvField(entry.url),
                escapeCsvField(entry.status),
                escapeCsvField(entry.filename),
                escapeCsvField(entry.path),
                escapeCsvField(entry.details),
                escapeCsvField(entry.title || 'Tidak ada judul'),
                escapeCsvField(entry.caption || 'Tidak ada caption')
            ];
            csvRows.push(row.join(','));
        });
        
        return csvRows.join('\n');
    }

    clearDownloadLog() {
        if (confirm('Are you sure you want to clear the download log?')) {
            this.downloadLog = [];
            this.saveDownloadLog();
            this.showNotification('Download log cleared', 'success');
        }
    }

    // Clean orphaned log entries that don't have corresponding history entries
    cleanOrphanedLogEntries() {
        const historyUrls = new Set(this.downloadHistory.map(item => item.url));
        const originalLogLength = this.downloadLog.length;
        this.downloadLog = this.downloadLog.filter(logItem => historyUrls.has(logItem.url));
        
        const removedCount = originalLogLength - this.downloadLog.length;
        if (removedCount > 0) {
            this.saveDownloadLog();
            console.log(`Cleaned ${removedCount} orphaned log entries`);
            return removedCount;
        }
        return 0;
    }

    // Sync logs with history - remove orphaned entries
    syncLogsWithHistory() {
        const removedCount = this.cleanOrphanedLogEntries();
        if (removedCount > 0) {
            this.showNotification(`Synchronized logs: removed ${removedCount} orphaned entries`, 'info');
        } else {
            this.showNotification('Logs are already synchronized with history', 'info');
        }
    }

    async chooseDownloadPath() {
        if (window.electronAPI) {
            try {
                // Prevent multiple dialogs by checking if one is already open
                if (this.isDialogOpen) {
                    console.log('Dialog already open, ignoring request');
                    return;
                }
                
                this.isDialogOpen = true;
                
                const result = await window.electronAPI.showOpenDialog({
                    properties: ['openDirectory'],
                    title: 'Select Download Folder'
                });
                
                if (!result.canceled && result.filePaths.length > 0) {
                    const newPath = result.filePaths[0];
                    this.settings.downloadPath = newPath;
                    
                    // Update backend download path
                    if (window.electronAPI.facebookSetDownloadPath) {
                        const backendResult = await window.electronAPI.facebookSetDownloadPath(newPath);
                        if (!backendResult.success) {
                            console.warn('Failed to update backend download path:', backendResult.error);
                        }
                    }
                    
                    this.saveSettings();
                    this.updateUI();
                    this.showNotification('Download path updated', 'success');
                }
            } catch (error) {
                console.error('Error selecting folder:', error);
                this.showNotification('Failed to select folder', 'error');
            } finally {
                this.isDialogOpen = false;
            }
        } else {
            this.showNotification('Folder selection not available in this environment', 'warning');
        }
    }

    updateSetting(key, value) {
        this.settings[key] = value;
        this.saveSettings();
        this.updateUI();
    }

    updateUI() {
        // Update download path display
        const pathDisplay = document.getElementById('facebook-download-path');
        if (pathDisplay) {
            pathDisplay.textContent = this.settings.downloadPath || 'Not selected';
        }
        
        // Update form values
        document.getElementById('facebook-quality-select').value = this.settings.quality;
        document.getElementById('facebook-format-select').value = this.settings.format;
        
        if (document.getElementById('facebook-content-type')) {
            document.getElementById('facebook-content-type').value = this.settings.contentType || 'all';
        }
        
        // Update carousel options
        const carouselRadio = document.querySelector(`input[name="carousel-mode"][value="${this.settings.carouselMode}"]`);
        if (carouselRadio) carouselRadio.checked = true;
        
        const captionCheckbox = document.getElementById('include-caption');
        if (captionCheckbox) captionCheckbox.checked = this.settings.includeCaption;
        
        // Update naming options
        const namingRadio = document.querySelector(`input[name="naming-mode"][value="${this.settings.namingMode}"]`);
        if (namingRadio) namingRadio.checked = true;
        
        const customPrefix = document.getElementById('custom-prefix');
        if (customPrefix) {
            customPrefix.value = this.settings.customPrefix;
            this.toggleCustomPrefix(this.settings.namingMode === 'custom');
        }
        
        // Update logging
        const loggingCheckbox = document.getElementById('enable-logging');
        if (loggingCheckbox) loggingCheckbox.checked = this.settings.enableLogging;
        
        // Update puppeteer option
        const puppeteerCheckbox = document.getElementById('use-puppeteer');
        if (puppeteerCheckbox) puppeteerCheckbox.checked = this.settings.usePuppeteer;
    }

    showNotification(message, type = 'info') {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.innerHTML = `
            <div class="notification-message">${message}</div>
            <button class="notification-close">&times;</button>
        `;
        
        // Add to container
        let container = document.querySelector('.notification-container');
        if (!container) {
            container = document.createElement('div');
            container.className = 'notification-container';
            document.body.appendChild(container);
        }
        
        container.appendChild(notification);
        
        // Auto remove after 5 seconds
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 5000);
        
        // Close button
        notification.querySelector('.notification-close').addEventListener('click', () => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        });
    }

    saveSettings() {
        localStorage.setItem('facebook-downloader-settings', JSON.stringify(this.settings));
    }

    loadSettings() {
        const saved = localStorage.getItem('facebook-downloader-settings');
        if (saved) {
            this.settings = { ...this.settings, ...JSON.parse(saved) };
        }
    }

    saveHistory() {
        localStorage.setItem('facebook-downloader-history', JSON.stringify(this.downloadHistory));
    }

    loadHistory() {
        const saved = localStorage.getItem('facebook-downloader-history');
        if (saved) {
            this.downloadHistory = JSON.parse(saved);
        }
    }

    saveDownloadLog() {
        localStorage.setItem('facebook-downloader-log', JSON.stringify(this.downloadLog));
    }

    loadDownloadLog() {
        const saved = localStorage.getItem('facebook-downloader-log');
        if (saved) {
            this.downloadLog = JSON.parse(saved);
        }
    }
}

// Initialize when DOM is loaded
let facebookDownloader;
let isInitialized = false;

document.addEventListener('DOMContentLoaded', async () => {
    // Prevent multiple initializations
    if (isInitialized || facebookDownloader) {
        console.log('Facebook Downloader already initialized, skipping...');
        return;
    }
    
    isInitialized = true;
    facebookDownloader = new FacebookDownloaderUI();
    await facebookDownloader.init();
});

// Export for global access
window.facebookDownloader = facebookDownloader;