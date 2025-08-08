// Global error handling for renderer process
window.onerror = function(message, source, lineno, colno, error) {
    console.error('Renderer Uncaught Error:', {
        message,
        source,
        lineno,
        colno,
        error: error ? error.stack : 'No stack'
    });
    // Optionally, send error to main process for logging or analytics
    // window.electronAPI.logError('Renderer Uncaught Error', { message, source, lineno, colno, stack: error ? error.stack : 'No stack' });
};

window.onunhandledrejection = function(event) {
    console.error('Renderer Unhandled Promise Rejection:', {
        reason: event.reason,
        promise: event.promise
    });
    // Optionally, send error to main process for logging or analytics
    // window.electronAPI.logError('Renderer Unhandled Promise Rejection', { reason: event.reason, promise: event.promise });
};

const originalGetElementById = document.getElementById;

// DOM Elements - will be initialized after DOM is loaded
let minimizeBtn, maximizeBtn, closeBtn, loginBtn, loginModal, modalClose, cancelLogin, loginForm, saveSettingsBtn, notification;

// Access UIComponents and AppConfig exposed by preload.js

// Navigation and other elements - will be initialized after DOM is loaded
let navItems, contentSections, userInfo, userAvatar, availableToolsEl, launchedTodayEl, lastUsedEl;
let cloudStatus, instagramStatus, rewriterStatus, cloudToolStatus, instagramToolStatus, rewriterToolStatus, textToImageToolStatus;

// Application state
let currentUser = null;
let launchedToday = 0;

// Module resource tracking
window.moduleIntervals = [];
window.moduleTimeouts = [];

let appAvailability = {
    cloudUploader: false,
    instagramDownloader: false,
    rewriter: false,
    pinterestDownloader: true,
    facebookDownloader: false,
    textToImageGenerator: false
};
let runningApps = {
    cloudUploader: false,
    instagramDownloader: false,
    rewriter: false,
    pinterestDownloader: false,
    facebookDownloader: false,
    textToImageGenerator: false
};

// Security and session management
let users = [];
let isFirebaseAvailable = false;
let sessionTimeout = null;
let lastActivity = Date.now();

// Global variable to store module launch event listener reference
let moduleLaunchEventListener = null;

// Session configuration
const SESSION_TIMEOUT_DURATION = window.AppConfig.getSessionTimeoutDuration ? window.AppConfig.getSessionTimeoutDuration() : 30 * 60 * 1000;
const ACTIVITY_CHECK_INTERVAL = window.AppConfig.getActivityCheckInterval ? window.AppConfig.getActivityCheckInterval() : 60 * 1000;

// Security Functions
async function generateDeviceFingerprint() {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.textBaseline = 'top';
    ctx.font = '14px Arial';
    ctx.fillText('Device fingerprint', 2, 2);
    
    const fingerprint = {
        screen: `${screen.width}x${screen.height}`,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        language: navigator.language,
        platform: navigator.platform,
        userAgent: navigator.userAgent.substring(0, 100), // Truncate for storage
        canvas: canvas.toDataURL().substring(0, 100) // Truncate for storage
        // Removed timestamp to ensure consistent fingerprint
    };
    
    return btoa(JSON.stringify(fingerprint)); // Full fingerprint data
}

// Function to decode device fingerprint
function decodeDeviceFingerprint(encodedFingerprint) {
    try {
        if (!encodedFingerprint || typeof encodedFingerprint !== 'string') {
            return null;
        }
        
        // Validate base64 format
        if (!/^[A-Za-z0-9+/]*={0,2}$/.test(encodedFingerprint)) {
            console.warn('Invalid base64 format for device fingerprint');
            return {
                screen: 'Invalid Format',
                platform: 'Invalid Format',
                timezone: 'Invalid Format',
                language: 'Invalid Format',
                browser: 'Invalid Format'
            };
        }
        
        // Try to decode the base64 encoded fingerprint
        let decoded;
        try {
            decoded = atob(encodedFingerprint);
            console.log(`🔓 Base64 decoded successfully. Length: ${decoded.length}`);
            console.log(`📄 Raw decoded content:`, decoded);
            console.log(`🔤 First 50 chars:`, decoded.substring(0, 50));
        } catch (base64Error) {
            console.warn('Base64 decode error:', base64Error);
            return {
                screen: 'Base64 Error',
                platform: 'Base64 Error',
                timezone: 'Base64 Error',
                language: 'Base64 Error',
                browser: 'Base64 Error'
            };
        }
        
        // Validate JSON format before parsing
        if (!decoded || decoded.trim() === '') {
            throw new Error('Empty decoded string');
        }
        
        // Clean up potentially malformed JSON
        let cleanedDecoded = decoded.trim();
        console.log(`🧹 Initial cleanup - trimmed length: ${cleanedDecoded.length}`);
        console.log(`🧹 Trimmed content:`, cleanedDecoded);
        
        // Try to fix common JSON issues
        if (!cleanedDecoded.startsWith('{')) {
            console.log(`🔧 Adding opening brace`);
            cleanedDecoded = '{' + cleanedDecoded;
        }
        if (!cleanedDecoded.endsWith('}')) {
            console.log(`🔧 Adding closing brace`);
            cleanedDecoded = cleanedDecoded + '}';
        }
        
        console.log(`🔧 After brace fixes:`, cleanedDecoded);
        
        // Remove any trailing commas or incomplete strings
        const beforeCommaFix = cleanedDecoded;
        cleanedDecoded = cleanedDecoded.replace(/,\s*}/g, '}');
        if (beforeCommaFix !== cleanedDecoded) {
            console.log(`🔧 Fixed trailing commas`);
        }
        
        const beforeStringFix = cleanedDecoded;
        // Fix incomplete strings at the end (like "timezone":")
        cleanedDecoded = cleanedDecoded.replace(/"[^"]*$/g, '"Unknown"');
        // Fix incomplete property-value pairs
        cleanedDecoded = cleanedDecoded.replace(/:\s*"\s*$/g, ':"Unknown"');
        // Fix specific timezone incomplete data pattern
        cleanedDecoded = cleanedDecoded.replace(/"timezone":"[^"]*$/g, '"timezone":"Unknown"');
        // Fix any double quotes issues that might occur
        cleanedDecoded = cleanedDecoded.replace(/"Unknown"Unknown"/g, '"Unknown"');
        cleanedDecoded = cleanedDecoded.replace(/"UnknownUnknown"/g, '"Unknown"');
        // Fix any remaining malformed quotes
        cleanedDecoded = cleanedDecoded.replace(/""Unknown"/g, '"Unknown"');
        // Fix cases where Unknown appears without proper quotes
        cleanedDecoded = cleanedDecoded.replace(/Unknown"Unknown"/g, '"Unknown"');
        cleanedDecoded = cleanedDecoded.replace(/"Unknown":"/g, '"Unknown":"');
        if (beforeStringFix !== cleanedDecoded) {
            console.log(`🔧 Fixed incomplete strings`);
        }
        
        console.log(`🧹 Final cleaned content:`, cleanedDecoded);
        
        console.log(`🔍 Attempting to parse JSON:`, cleanedDecoded);
        console.log(`📏 JSON length: ${cleanedDecoded.length}`);
        console.log(`📍 Character at position 34: '${cleanedDecoded.charAt(34)}' (code: ${cleanedDecoded.charCodeAt(34)})`);
        
        let fingerprint;
        try {
            fingerprint = JSON.parse(cleanedDecoded);
            console.log(`✅ JSON parsed successfully:`, fingerprint);
        } catch (jsonError) {
            console.warn('JSON parse error, attempting fallback:', jsonError);
            console.log(`❌ Failed JSON content:`, cleanedDecoded);
            console.log(`🔧 Attempting more aggressive cleanup...`);
            
            // More aggressive JSON cleanup
            let repairedJson = cleanedDecoded;
            
            // Fix unescaped quotes in values
            repairedJson = repairedJson.replace(/"([^"]*?)"([^":,}]*?)"([^":,}]*?)"/g, '"$1$2$3"');
            
            // Fix missing quotes around property names
            repairedJson = repairedJson.replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g, '$1"$2":');
            
            // Fix missing quotes around string values
        repairedJson = repairedJson.replace(/:([^"\[{][^,}]*)/g, ':"$1"');
        
        // Fix incomplete property values (like "timezone":"")
        repairedJson = repairedJson.replace(/"\s*$/g, '"');
        
        // Ensure proper JSON structure for incomplete data
        if (repairedJson.includes('"timezone":"') && !repairedJson.endsWith('}')) {
            // Handle incomplete timezone value
            repairedJson = repairedJson.replace(/"timezone":"[^"]*"?[^}]*$/, '"timezone":"Unknown"}');
        }
        
        // Ensure JSON ends properly
        if (!repairedJson.endsWith('}') && !repairedJson.endsWith(']')) {
            repairedJson += '}';
        }
        
        // Remove any control characters
        repairedJson = repairedJson.replace(/[\x00-\x1F\x7F]/g, '');
        
        console.log(`🔧 Repaired JSON:`, repairedJson);
            
            try {
                fingerprint = JSON.parse(repairedJson);
                console.log(`✅ Repaired JSON parsed successfully:`, fingerprint);
            } catch (repairError) {
                console.warn('Repaired JSON also failed, using regex fallback:', repairError);
                
                // Fallback: try to extract basic info using regex
                const platformMatch = decoded.match(/"platform"\s*:\s*"([^"]*)"/i);
                const screenMatch = decoded.match(/"screen"\s*:\s*"([^"]*)"/i);
                const browserMatch = decoded.match(/"browser"\s*:\s*"([^"]*)"/i);
                
                return {
                    screen: screenMatch ? screenMatch[1] : 'Parse Error',
                    platform: platformMatch ? platformMatch[1] : 'Parse Error',
                    timezone: 'Parse Error',
                    language: 'Parse Error',
                    browser: browserMatch ? browserMatch[1] : 'Parse Error'
                };
            }
        }
        
        return {
            screen: fingerprint.screen || 'Unknown',
            platform: fingerprint.platform || 'Unknown',
            timezone: fingerprint.timezone || 'Unknown',
            language: fingerprint.language || 'Unknown',
            browser: fingerprint.browser || 'Unknown'
        };
    } catch (error) {
        console.warn('Failed to decode device fingerprint:', error);
        return {
            screen: 'Decode Error',
            platform: 'Decode Error',
            timezone: 'Decode Error',
            language: 'Decode Error',
            browser: 'Decode Error'
        };
    }
}

function startSessionTimeout() {
    if (sessionTimeout) {
        clearInterval(sessionTimeout);
    }
    
    sessionTimeout = setInterval(() => {
        if (Date.now() - lastActivity > SESSION_TIMEOUT_DURATION) {
            if (window.UIComponents && window.UIComponents.showNotification) {
                 window.UIComponents.showNotification('Session expired. Please login again.', 'warning');
             }
            logout();
        }
    }, ACTIVITY_CHECK_INTERVAL);
}

function updateActivity() {
    lastActivity = Date.now();
    
    // Update lastActivity in stored session if user is logged in
    if (currentUser) {
        currentUser.lastActivity = new Date().toISOString();
        // Save updated session to electron-store (debounced to avoid too many writes)
        if (!updateActivity.saveTimeout) {
            updateActivity.saveTimeout = setTimeout(async () => {
                try {
                    await window.electronAPI.saveUserData(currentUser);
                } catch (error) {
                    console.warn('Failed to update activity in electron-store:', error);
                }
                updateActivity.saveTimeout = null;
            }, 5000); // Save every 5 seconds at most
        }
    }
}

function stopSessionTimeout() {
    if (sessionTimeout) {
        clearInterval(sessionTimeout);
        sessionTimeout = null;
    }
}

// Force reload CSS function (optimized to reduce visual flicker)
function forceReloadCSS() {
    // Only reload CSS if explicitly needed (e.g., during development)
    if (!window.AppConfig || !window.AppConfig.isDevMode || !window.AppConfig.isDevMode()) {
        console.log('CSS reload skipped - not in development mode');
        return;
    }
    
    const links = document.querySelectorAll('link[rel="stylesheet"]');
    links.forEach(link => {
        const href = link.href;
        link.href = href + '?v=' + Date.now();
        console.log('Reloading CSS:', link.href);
    });
    
    // Remove the flicker-causing permission items refresh
    // This was causing the uncomfortable blinking effect
    // const permissionItems = document.querySelectorAll('.permission-item');
    // permissionItems.forEach(item => {
    //     item.style.display = 'none';
    //     setTimeout(() => {
    //         item.style.display = 'flex';
    //     }, 10);
    // });
    
    console.log('CSS reloaded without visual flicker');
    
    // Only show notification in development mode
    if (window.UIComponents && window.UIComponents.showNotification && window.AppConfig && window.AppConfig.isDevMode && window.AppConfig.isDevMode()) {
        window.UIComponents.showNotification('CSS styling updated (dev mode)', 'info');
    }
}

// Show admin password dialog (replacement for prompt())
function showAdminPasswordDialog() {
    console.log('🔐 Creating admin password dialog...');
    return new Promise((resolve) => {
        // Create modal overlay
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay';
        overlay.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0, 0, 0, 0.5);
            display: flex;
            justify-content: center;
            align-items: center;
            z-index: 99999;
            pointer-events: auto;
        `;
        
        // Create modal content
        const modal = document.createElement('div');
        modal.className = 'admin-password-modal';
        modal.style.cssText = `
            background: var(--bg-color, #fff);
            border-radius: 8px;
            padding: 24px;
            min-width: 400px;
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
            border: 1px solid var(--border-color, #ddd);
        `;
        
        modal.innerHTML = `
            <style>
                #admin-password-input:hover {
                    border-color: #667eea !important;
                }
                #admin-password-input:focus {
                    border-color: #667eea !important;
                    box-shadow: 0 0 0 2px rgba(102, 126, 234, 0.2) !important;
                }
            </style>
            <div style="margin-bottom: 16px;">
                <h3 style="margin: 0 0 8px 0; color: var(--text-color, #333); font-size: 18px;">
                    <i class="fas fa-shield-alt" style="color: #e74c3c; margin-right: 8px;"></i>
                    Admin Verification Required
                </h3>
                <p style="margin: 0; color: var(--text-secondary, #666); font-size: 14px;">
                    Enter admin password to confirm device binding reset:
                </p>
            </div>
            <div style="margin-bottom: 20px;">
                <input type="password" id="admin-password-input" 
                       placeholder="Enter admin password" 
                       style="width: 100%; padding: 12px; border: 1px solid var(--border-color, #ddd); 
                              border-radius: 4px; font-size: 14px; background: var(--input-bg, #fff); 
                              color: var(--text-color, #333); box-sizing: border-box; 
                              pointer-events: auto; cursor: text; outline: none; 
                              transition: border-color 0.2s ease;" 
                       autocomplete="off" autofocus />
            </div>
            <div style="display: flex; gap: 12px; justify-content: flex-end;">
                <button id="admin-cancel-btn" 
                        style="padding: 10px 20px; border: 1px solid var(--border-color, #ddd); 
                               background: var(--bg-secondary, #f5f5f5); color: var(--text-color, #333); 
                               border-radius: 4px; cursor: pointer; font-size: 14px;">
                    Cancel
                </button>
                <button id="admin-confirm-btn" 
                        style="padding: 10px 20px; border: none; background: #e74c3c; color: white; 
                               border-radius: 4px; cursor: pointer; font-size: 14px;">
                    Confirm Reset
                </button>
            </div>
        `;
        
        overlay.appendChild(modal);
        document.body.appendChild(overlay);
        console.log('🔐 Admin password dialog added to DOM');
        
        // Force window focus in Electron
        if (window.electronAPI && window.electronAPI.focusWindow) {
            window.electronAPI.focusWindow();
        }
        
        // Ensure overlay is clickable
        overlay.style.pointerEvents = 'auto';
        modal.style.pointerEvents = 'auto';
        
        const passwordInput = modal.querySelector('#admin-password-input');
        const cancelBtn = modal.querySelector('#admin-cancel-btn');
        const confirmBtn = modal.querySelector('#admin-confirm-btn');
        
        console.log('🔐 Dialog elements found:', {
            passwordInput: !!passwordInput,
            cancelBtn: !!cancelBtn,
            confirmBtn: !!confirmBtn
        });
        
        // Focus on password input with aggressive focus management
        const focusInput = () => {
            try {
                // Ensure the input is focusable
                passwordInput.tabIndex = 0;
                passwordInput.style.pointerEvents = 'auto';
                passwordInput.style.userSelect = 'text';
                
                // Multiple focus attempts
                passwordInput.focus();
                passwordInput.click();
                passwordInput.focus();
                
                console.log('🔐 Password input focused, active element:', document.activeElement === passwordInput);
                
                // If still not focused, try again
                if (document.activeElement !== passwordInput) {
                    setTimeout(() => {
                        passwordInput.focus();
                        passwordInput.select();
                    }, 50);
                }
            } catch (error) {
                console.warn('🔐 Error focusing password input:', error);
            }
        };
        
        // Multiple focus attempts with different delays
        setTimeout(focusInput, 50);
        setTimeout(focusInput, 150);
        setTimeout(focusInput, 300);
        
        // Handle cancel
        const handleCancel = () => {
            console.log('🚫 Admin password dialog cancelled');
            document.body.removeChild(overlay);
            resolve(null);
        };
        
        // Handle confirm
        const handleConfirm = () => {
            const password = passwordInput.value.trim();
            console.log('✅ Admin password dialog confirmed with password:', password ? 'Password entered' : 'Empty password');
            document.body.removeChild(overlay);
            resolve(password);
        };
        
        // Event listeners
        cancelBtn.addEventListener('click', () => {
            console.log('🖱️ Cancel button clicked in admin password dialog');
            handleCancel();
        });
        confirmBtn.addEventListener('click', () => {
            console.log('🖱️ Confirm button clicked in admin password dialog');
            handleConfirm();
        });
        
        console.log('🔐 Event listeners attached to dialog buttons');
        
        // Handle Enter key
        passwordInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                console.log('⌨️ Enter key pressed in admin password dialog');
                e.preventDefault();
                handleConfirm();
            } else if (e.key === 'Escape') {
                console.log('⌨️ Escape key pressed in admin password dialog');
                e.preventDefault();
                handleCancel();
            }
        });
        
        // Handle overlay click (close modal)
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                console.log('🖱️ Overlay clicked in admin password dialog');
                handleCancel();
            }
        });
        
        // Ensure input is clickable immediately
        passwordInput.addEventListener('click', (e) => {
            e.stopPropagation();
            passwordInput.focus();
            console.log('🖱️ Password input clicked and focused');
        });
        
        // Add mousedown event for better responsiveness
        passwordInput.addEventListener('mousedown', (e) => {
            e.stopPropagation();
            setTimeout(() => {
                passwordInput.focus();
                passwordInput.select();
            }, 0);
            console.log('🖱️ Password input mousedown and focused');
        });
        
        // Add mouseup event
        passwordInput.addEventListener('mouseup', (e) => {
            e.stopPropagation();
            passwordInput.focus();
            console.log('🖱️ Password input mouseup and focused');
        });
        
        // Prevent modal from stealing focus
        modal.addEventListener('click', (e) => {
            e.stopPropagation();
        });
        
        // Force focus when overlay is clicked but not on modal
        overlay.addEventListener('mousedown', (e) => {
            if (e.target === modal || modal.contains(e.target)) {
                e.stopPropagation();
                if (e.target === passwordInput) {
                    passwordInput.focus();
                }
            }
        });
    });
}

// Initialize app
function initApp() {
    console.log('🚀 initApp() function called - Starting app initialization');
    // Send log to main process so it appears in terminal
    if (window.electronAPI && window.electronAPI.logToMain) {
        window.electronAPI.logToMain('🚀 initApp() function called - Starting app initialization');
    }
    initWindowControls();
    initLogin();
    initSettings();
    initToolLaunchers();
    initUserManagement();
    initDevTools();
    
    // Remove automatic CSS reload on app init to prevent flicker
    // setTimeout(forceReloadCSS, 1000);
    
    // Add activity listeners for session management
    document.addEventListener('click', updateActivity);
    document.addEventListener('keypress', updateActivity);
    document.addEventListener('mousemove', updateActivity);
    document.addEventListener('scroll', updateActivity);
    
    // Add keyboard shortcut for CSS reload (Ctrl+Shift+R) - only for development
    document.addEventListener('keydown', (e) => {
        if (e.ctrlKey && e.shiftKey && e.key === 'R') {
            e.preventDefault();
            forceReloadCSS();
        }
    });
    
    // Setup module launch event listener
    console.log('🔧 Checking electronAPI availability:', !!window.electronAPI);
    console.log('🔧 Checking onModuleLaunchApp availability:', !!(window.electronAPI && window.electronAPI.onModuleLaunchApp));
    
    // Send logs to main process
    if (window.electronAPI && window.electronAPI.logToMain) {
        window.electronAPI.logToMain('🔧 Checking electronAPI availability: ' + !!window.electronAPI);
        window.electronAPI.logToMain('🔧 Checking onModuleLaunchApp availability: ' + !!(window.electronAPI && window.electronAPI.onModuleLaunchApp));
    }
    
    if (window.electronAPI && window.electronAPI.onModuleLaunchApp) {
        console.log('📡 Setting up onModuleLaunchApp event listener');
        
        // Remove existing listener if it exists to prevent duplicates
        if (moduleLaunchEventListener && window.electronAPI.removeModuleLaunchAppListener) {
            console.log('🧹 Removing existing onModuleLaunchApp event listener');
            window.electronAPI.removeModuleLaunchAppListener(moduleLaunchEventListener);
        }
        
        try {
            // Create new listener function
            moduleLaunchEventListener = async (data) => {
                console.log('🚀 Module launch app event received:', data);
                console.log('🔍 Event data type:', typeof data);
                console.log('🔍 Event data content:', JSON.stringify(data));
                
                // Send logs to main process
                if (window.electronAPI && window.electronAPI.logToMain) {
                    window.electronAPI.logToMain(`🚀 Module launch app event received: ${JSON.stringify(data)}`);
                }
                
                if (data && data.module === 'instagram-downloader') {
                    console.log('🔄 Loading Instagram Downloader UI...');
                    if (window.electronAPI && window.electronAPI.logToMain) {
                        window.electronAPI.logToMain('🔄 Loading Instagram Downloader UI...');
                    }
                    try {
                        const uiResult = await window.electronAPI.getModuleUI('instagram-downloader');
                        if (uiResult.success) {
                            await loadModuleIntoSection('Instagram Downloader', uiResult.content);
                            console.log('✅ Instagram Downloader UI loaded successfully');
                            if (window.electronAPI && window.electronAPI.logToMain) {
                                window.electronAPI.logToMain('✅ Instagram Downloader UI loaded successfully');
                            }
                        } else {
                            console.error('❌ Failed to load Instagram Downloader UI:', uiResult.error);
                            UIComponents.showNotification('Failed to load Instagram Downloader UI', 'error');
                        }
                    } catch (error) {
                        console.error('❌ Error loading Instagram Downloader UI:', error);
                        UIComponents.showNotification('Error loading Instagram Downloader UI', 'error');
                    }
                } else {
                    console.log('❌ Module is not instagram-downloader:', data ? data.module : 'data is null/undefined');
                    if (window.electronAPI && window.electronAPI.logToMain) {
                        window.electronAPI.logToMain(`❌ Module is not instagram-downloader: ${data ? data.module : 'data is null/undefined'}`);
                    }
                }
            };
            
            // Register the new listener
            window.electronAPI.onModuleLaunchApp(moduleLaunchEventListener);
            console.log('✅ onModuleLaunchApp event listener setup completed successfully');
            if (window.electronAPI && window.electronAPI.logToMain) {
                window.electronAPI.logToMain('✅ onModuleLaunchApp event listener setup completed successfully');
            }
        } catch (error) {
            console.error('❌ Error setting up onModuleLaunchApp event listener:', error);
        }
    } else {
        console.error('❌ onModuleLaunchApp not available in electronAPI');
        console.error('❌ electronAPI:', window.electronAPI);
        console.error('❌ Available electronAPI methods:', window.electronAPI ? Object.keys(window.electronAPI) : 'N/A');
    }
}

function initWindowControls() {

    
    if (minimizeBtn) {
        minimizeBtn.addEventListener('click', () => {
            try {
                window.electronAPI.minimizeWindow();
            } catch (error) {
                console.error('Error minimizing window:', error);
                if (window.UIComponents && window.UIComponents.showNotification) {
                     window.UIComponents.showNotification('Failed to minimize window.', 'error');
                 }
            }
        });
    }
    if (maximizeBtn) {
        maximizeBtn.addEventListener('click', () => {
            try {
                window.electronAPI.maximizeWindow();
            } catch (error) {
                console.error('Error maximizing window:', error);
                if (window.UIComponents && window.UIComponents.showNotification) {
                     window.UIComponents.showNotification('Failed to maximize window.', 'error');
                 }
            }
        });
    }
    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            try {
                window.electronAPI.closeWindow();
            } catch (error) {
                console.error('Error closing window:', error);
                if (window.UIComponents && window.UIComponents.showNotification) {
                     window.UIComponents.showNotification('Failed to close window.', 'error');
                 }
            }
        });
    }
}

function initLogin() {
    // Prevent duplicate initialization
    if (window.loginInitialized) {
        console.log('Login already initialized, skipping...');
        return;
    }
    
    console.log('Initializing login system...');
    
    if (loginForm) {
        loginForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            const usernameInput = document.getElementById('login-username');
            const passwordInput = document.getElementById('login-password');

            const username = usernameInput.value.trim();
            const password = passwordInput.value;

            // Call the enhanced login function
            await login(username, password);
        });
        console.log('Login form submit listener added');
    }
    
    // Add toggle password visibility event listener
    const togglePasswordBtn = document.getElementById('toggle-password');
    if (togglePasswordBtn && !togglePasswordBtn.hasAttribute('data-init-listener')) {
        togglePasswordBtn.addEventListener('click', (e) => {
            e.preventDefault();
            togglePasswordVisibility();
        });
        togglePasswordBtn.setAttribute('data-init-listener', 'true');
        console.log('Toggle password listener added');
    }
    
    // Initialize login button event listener
    if (loginBtn && !loginBtn.hasAttribute('data-init-listener')) {
        loginBtn.addEventListener('click', () => {
            if (currentUser) {
                logout();
            } else {
                showLoginModal();
            }
        });
        loginBtn.setAttribute('data-init-listener', 'true');
        console.log('Login button listener added');
    }
    
    // Add modal close button event listener with fallback
    const modalCloseBtn = document.getElementById('modal-close');
    if (modalCloseBtn && !modalCloseBtn.hasAttribute('data-init-listener')) {
        console.log('Adding close button event listener');
        modalCloseBtn.addEventListener('click', (e) => {
            console.log('Close button clicked!');
            e.preventDefault();
            e.stopPropagation();
            hideLoginModal();
        });
        modalCloseBtn.setAttribute('data-init-listener', 'true');
    } else if (!modalCloseBtn) {
        console.log('Modal close button not found');
    }
    
    // Add cancel login button event listener with fallback
    const cancelLoginBtn = document.getElementById('cancel-login');
    if (cancelLoginBtn && !cancelLoginBtn.hasAttribute('data-init-listener')) {
        console.log('Adding cancel button event listener');
        cancelLoginBtn.addEventListener('click', (e) => {
            console.log('Cancel button clicked!');
            e.preventDefault();
            e.stopPropagation();
            hideLoginModal();
        });
        cancelLoginBtn.setAttribute('data-init-listener', 'true');
    } else if (!cancelLoginBtn) {
        console.log('Cancel login button not found');
    }
    
    // Close modal when clicking outside of it
    if (loginModal && !window.modalOutsideClickAdded) {
        loginModal.addEventListener('click', (event) => {
            if (event.target === loginModal) {
                hideLoginModal();
            }
        });
        window.modalOutsideClickAdded = true;
        console.log('Modal outside click listener added');
    }
    
    // Close modal when pressing Escape key
    if (!window.modalEscapeKeyAdded) {
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && loginModal && loginModal.classList.contains('active')) {
                hideLoginModal();
            }
        });
        window.modalEscapeKeyAdded = true;
        console.log('Modal escape key listener added');
    }
    
    // Initialize login button text after event listener is set
    updateLoginButton();
    
    // Mark as initialized
    window.loginInitialized = true;
    console.log('Login system initialization completed');
}

function showLoginModal() {
    console.log('showLoginModal called');
    // Direct approach - find modal element each time
    const modal = document.getElementById('login-modal');
    console.log('Modal found:', !!modal);
    if (modal) {
        modal.classList.add('active');
        console.log('Modal classes after adding active:', modal.className);
        
        // Clear any previous errors
        clearLoginErrors();
        
        // Reset loading state
        const loginBtn = document.getElementById('login-submit');
        if (loginBtn) {
            loginBtn.classList.remove('loading');
            loginBtn.disabled = false;
        }
        
        // Ensure login submit button is visible
        ensureLoginSubmitButtonVisibility();
        
        // Focus pada input username setelah modal muncul
        setTimeout(() => {
            const usernameInput = document.getElementById('login-username');
            if (usernameInput) {
                usernameInput.focus();
                console.log('Username input focused');
            }
        }, 100);
    } else {
        console.log('Login modal not found!');
    }
}

function hideLoginModal() {
    console.log('hideLoginModal called');
    const modal = document.getElementById('login-modal');
    console.log('Modal found for hiding:', !!modal);
    if (modal) {
        modal.classList.remove('active');
        console.log('Modal classes after removing active:', modal.className);
        
        // Reset form ketika modal ditutup
        const form = document.getElementById('login-form');
        if (form && typeof form.reset === 'function') {
            form.reset();
            console.log('Login form reset');
        } else {
            // Manual reset jika form.reset() tidak tersedia
            const usernameInput = document.getElementById('login-username');
            const passwordInput = document.getElementById('login-password');
            if (usernameInput) usernameInput.value = '';
            if (passwordInput) passwordInput.value = '';
            console.log('Login form manually reset');
        }
        
        // Clear errors and reset loading state
        clearLoginErrors();
        const loginBtn = document.getElementById('login-submit');
        if (loginBtn) {
            loginBtn.classList.remove('loading');
            loginBtn.disabled = false;
        }
    } else {
        console.log('Login modal not found for hiding!');
    }
}

// Helper function to validate email format
function isValidEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}

// Helper function to show login errors
function showLoginError(elementId, message) {
    const errorElement = document.getElementById(elementId);
    if (errorElement) {
        errorElement.textContent = message;
        errorElement.style.display = 'block';
    }
    
    // Reset loading state
    const loginBtn = document.getElementById('login-submit');
    if (loginBtn) {
        loginBtn.classList.remove('loading');
        loginBtn.disabled = false;
    }
}

// Helper function to clear login errors
function clearLoginErrors() {
    const errorElements = ['email-error', 'password-error'];
    errorElements.forEach(id => {
        const element = document.getElementById(id);
        if (element) {
            element.textContent = '';
            element.style.display = 'none';
        }
    });
    
    // Remove invalid classes from inputs
    const inputs = ['login-username', 'login-password'];
    inputs.forEach(id => {
        const input = document.getElementById(id);
        if (input) {
            input.classList.remove('is-invalid');
        }
    });
}

// Helper function to toggle password visibility
function togglePasswordVisibility() {
    const passwordInput = document.getElementById('login-password');
    const toggleBtn = document.getElementById('toggle-password');
    const icon = toggleBtn.querySelector('i');
    
    if (passwordInput.type === 'password') {
        passwordInput.type = 'text';
        icon.classList.remove('fa-eye');
        icon.classList.add('fa-eye-slash');
    } else {
        passwordInput.type = 'password';
        icon.classList.remove('fa-eye-slash');
        icon.classList.add('fa-eye');
    }
}

function updateLoginButton() {
    const headerLoginBtn = document.getElementById('login-btn');
    if (headerLoginBtn) {
        if (currentUser) {
            headerLoginBtn.innerHTML = `<i class="fas fa-sign-out-alt"></i> Logout`;
        } else {
            headerLoginBtn.innerHTML = `<i class="fas fa-sign-in-alt"></i> Login`;
        }
        
        // Ensure login button is always visible
        ensureLoginButtonVisibility();
        
        // Event listener sudah diatur di initLogin(), tidak perlu ditambahkan lagi di sini
    }
}

// Function to ensure login button is always visible with proper styling
function ensureLoginButtonVisibility() {
    const headerLoginBtn = document.getElementById('login-btn');
    if (headerLoginBtn) {
        // Force visibility
        headerLoginBtn.style.display = 'flex';
        headerLoginBtn.style.visibility = 'visible';
        headerLoginBtn.style.opacity = '1';
        headerLoginBtn.style.pointerEvents = 'auto';
        
        // Force styling for better visibility
        headerLoginBtn.style.background = 'linear-gradient(135deg, #007bff 0%, #0056b3 100%)';
        headerLoginBtn.style.color = 'white';
        headerLoginBtn.style.border = '2px solid #ffffff';
        headerLoginBtn.style.fontWeight = '600';
        headerLoginBtn.style.boxShadow = '0 2px 8px rgba(0, 123, 255, 0.3)';
        headerLoginBtn.style.zIndex = '1000';
        headerLoginBtn.style.position = 'relative';
        
        console.log('Login button visibility and styling ensured');
    }
}

// Function to ensure login submit button in modal is always visible
function ensureLoginSubmitButtonVisibility() {
    const loginSubmitBtn = document.getElementById('login-submit');
    if (loginSubmitBtn) {
        // Force visibility
        loginSubmitBtn.style.display = 'inline-flex';
        loginSubmitBtn.style.visibility = 'visible';
        loginSubmitBtn.style.opacity = '1';
        loginSubmitBtn.style.pointerEvents = 'auto';
        
        // Force styling for better visibility
        loginSubmitBtn.style.background = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
        loginSubmitBtn.style.color = 'white';
        loginSubmitBtn.style.border = 'none';
        loginSubmitBtn.style.padding = '12px 24px';
        loginSubmitBtn.style.borderRadius = '8px';
        loginSubmitBtn.style.fontWeight = '500';
        loginSubmitBtn.style.fontSize = '14px';
        loginSubmitBtn.style.cursor = 'pointer';
        loginSubmitBtn.style.transition = 'all 0.2s ease';
        loginSubmitBtn.style.minWidth = '120px';
        loginSubmitBtn.style.zIndex = '1001';
        loginSubmitBtn.style.position = 'relative';
        
        console.log('Login submit button visibility and styling ensured');
    }
}

async function logout() {
    try {
        // Update user status before logout if user is logged in
        if (currentUser && currentUser.id) {
            try {
                if (isFirebaseAvailable) {
                    await window.electronAPI.updateUser(currentUser.id, {
                        sessionId: null,
                        status: 'inactive',
                        lastLogout: new Date().toISOString(),
                        lastActivity: new Date().toISOString()
                    });
                    console.log('User status updated before logout');
                }
            } catch (error) {
                console.warn('Failed to update user status before logout:', error);
            }
        }
        
        const response = await window.electronAPI.logout();
        if (response && response.success) {
            if (window.UIComponents && window.UIComponents.showNotification) {
                window.UIComponents.showNotification('Logout berhasil!', 'success');
            }
            
            // Update current user state
            currentUser = null;
            
            // Clear user session from electron-store
            try {
                await window.electronAPI.clearUserData();
                console.log('User session cleared from electron-store');
            } catch (error) {
                console.warn('Failed to clear user session from electron-store:', error);
            }
            
            // Force cleanup of any remaining backdrop-filter effects
            cleanupAllBackdropFilters();
            
            // Close any open modals
            closeAllModals();
            
            // Update all UI elements including login button
            updateUserUI();
            
            // Stop session timeout
            stopSessionTimeout();
            
            // Switch to dashboard
            switchSection('dashboard');
            
            // Reduce UI refresh delay to minimize flicker
            // setTimeout(() => {
            //     updateUserUI();
            //     cleanupAllBackdropFilters();
            // }, 100);
        } else {
            if (window.UIComponents && window.UIComponents.showNotification) {
                window.UIComponents.showNotification('Logout gagal.', 'error');
            }
        }
    } catch (error) {
        console.error('Error during logout:', error);
        if (window.UIComponents && window.UIComponents.showNotification) {
            window.UIComponents.showNotification('Terjadi kesalahan saat logout. Silakan coba lagi.', 'error');
        }
    }
}

// Function to close module modal properly
function closeModuleModal(modalOverlay) {
    if (modalOverlay && modalOverlay.parentNode) {
        // Get module name from modal title for cleanup
        const modalTitle = modalOverlay.querySelector('.module-modal-header h2');
        const moduleName = modalTitle ? modalTitle.textContent : null;
        
        // Clean up module resources before closing
        if (moduleName) {
            cleanupModuleResources(moduleName);
        }
        
        // Remove all event listeners
        const handleEscape = modalOverlay.escapeHandler;
        if (handleEscape) {
            document.removeEventListener('keydown', handleEscape);
        }
        
        // Add fade out animation before removing
        modalOverlay.style.opacity = '0';
        modalOverlay.style.transition = 'opacity 0.2s ease-out';
        
        // Remove modal from DOM after animation
        setTimeout(() => {
            if (modalOverlay && modalOverlay.parentNode) {
                document.body.removeChild(modalOverlay);
            }
            
            // Force cleanup of any remaining backdrop-filter effects
            cleanupAllBackdropFilters();
        }, 200);
    }
}

// Function to cleanup all backdrop-filter effects
function cleanupAllBackdropFilters() {
    // Remove backdrop-filter from body
    document.body.style.filter = '';
    document.body.style.backdropFilter = '';
    document.body.style.webkitBackdropFilter = '';
    
    // Remove backdrop-filter from html element
    document.documentElement.style.filter = '';
    document.documentElement.style.backdropFilter = '';
    document.documentElement.style.webkitBackdropFilter = '';
    
    // Find and clean all elements with backdrop-filter
    const elementsWithBackdrop = document.querySelectorAll('[style*="backdrop-filter"], [style*="-webkit-backdrop-filter"]');
    elementsWithBackdrop.forEach(el => {
        // Only clean if it's not part of an active modal
        if (!el.closest('.module-modal-overlay.active, .modal.active, .modal.show')) {
            el.style.backdropFilter = '';
            el.style.webkitBackdropFilter = '';
            el.style.filter = '';
        }
    });
    
    // Clean any CSS classes that might apply backdrop-filter
    const elementsWithBlurClasses = document.querySelectorAll('.blur, .backdrop-blur, .modal-backdrop');
    elementsWithBlurClasses.forEach(el => {
        if (!el.closest('.module-modal-overlay.active, .modal.active, .modal.show')) {
            el.classList.remove('blur', 'backdrop-blur', 'modal-backdrop');
        }
    });
    
    console.log('All backdrop-filter effects cleaned up');
}

// Function to close all open modals
function closeAllModals() {
    // Close module modals
    const moduleModals = document.querySelectorAll('.module-modal-overlay');
    moduleModals.forEach(modal => {
        if (modal.parentNode) {
            modal.parentNode.removeChild(modal);
        }
    });
    
    // Close login modal
    const loginModal = document.getElementById('login-modal');
    if (loginModal) {
        loginModal.classList.remove('active');
    }
    
    // Close any other active modals
    const activeModals = document.querySelectorAll('.modal.active, .modal.show');
    activeModals.forEach(modal => {
        modal.classList.remove('active', 'show');
    });
    
    console.log('All modals closed');
}

// Function to show module UI in a modal
async function showModuleUI(moduleName, content) {
    // Check if a module modal is already open
    const existingModal = document.querySelector('.module-modal-overlay');
    if (existingModal) {
        // Close existing modal first
        document.body.removeChild(existingModal);
    }
    
    // Create modal overlay
    const modalOverlay = document.createElement('div');
    modalOverlay.className = 'module-modal-overlay';
    modalOverlay.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0, 0, 0, 0.8);
        display: flex;
        justify-content: center;
        align-items: center;
        z-index: 10000;
        backdrop-filter: blur(5px);
    `;
    
    // Create modal container
    const modalContainer = document.createElement('div');
    modalContainer.className = 'module-modal-container';
    modalContainer.style.cssText = `
        background: white;
        border-radius: 12px;
        width: 90%;
        max-width: 1200px;
        height: 90%;
        max-height: 800px;
        display: flex;
        flex-direction: column;
        box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
        overflow: hidden;
    `;
    
    // Create modal header
    const modalHeader = document.createElement('div');
    modalHeader.className = 'module-modal-header';
    modalHeader.style.cssText = `
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        color: white;
        padding: 20px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-bottom: 1px solid #e0e0e0;
    `;
    
    const modalTitle = document.createElement('h2');
    modalTitle.textContent = moduleName;
    modalTitle.style.cssText = `
        margin: 0;
        font-size: 1.5rem;
        font-weight: 600;
    `;
    
    const closeButton = document.createElement('button');
    closeButton.innerHTML = '<i class="fas fa-times"></i>';
    closeButton.style.cssText = `
        background: none;
        border: none;
        color: white;
        font-size: 1.5rem;
        cursor: pointer;
        padding: 8px;
        border-radius: 50%;
        transition: background-color 0.3s;
    `;
    
    closeButton.addEventListener('mouseenter', () => {
        closeButton.style.backgroundColor = 'rgba(255, 255, 255, 0.2)';
    });
    
    closeButton.addEventListener('mouseleave', () => {
        closeButton.style.backgroundColor = 'transparent';
    });
    
    closeButton.addEventListener('click', () => {
        closeModuleModal(modalOverlay);
    });
    
    modalHeader.appendChild(modalTitle);
    modalHeader.appendChild(closeButton);
    
    // Assemble modal
    modalContainer.appendChild(modalHeader);
    modalOverlay.appendChild(modalContainer);

    // Load content into the modal content area using loadModuleIntoSection
    const modalContentDiv = document.createElement('div');
    modalContentDiv.className = 'module-modal-content';
    modalContentDiv.style.cssText = `
        flex: 1;
        padding: 0;
        overflow: auto;
        background: #f8f9fa;
    `;
    modalContainer.appendChild(modalContentDiv);

    // Temporarily set the module-ui-content to this modal's content div
    // This is a workaround to reuse loadModuleIntoSection's script loading logic
    const originalModuleUIContentDiv = document.getElementById('module-ui-content');
    Object.defineProperty(document, 'getElementById', {
        value: function(id) {
            if (id === 'module-ui-content') return modalContentDiv;
            return originalGetElementById.call(document, id);
        },
        configurable: true
    });

    await loadModuleIntoSection(moduleName, content);

    // Fix CSS paths in modal content after loading
    const moduleNameToFolder = {
        'Video Editor': 'video-editor',
        'instagram-downloader': 'instagram-downloader',
        'cloud-uploader': 'cloud-uploader',
        'kadede-rewriter': 'kadede-rewriter'
    };
    
    const moduleFolderName = moduleNameToFolder[moduleName] || moduleName.toLowerCase().replace(/\s+/g, '-');
    
    // Fix CSS link paths for modal content
    const cssLinks = modalContentDiv.querySelectorAll('link[rel="stylesheet"]');
    cssLinks.forEach(link => {
        let href = link.getAttribute('href');
        if (href && !href.startsWith('http') && !href.startsWith('file://') && !href.includes('/')) {
            // This is a relative path, prepend the module directory
            const newHref = `modules/${moduleFolderName}/${href}`;
            link.href = newHref;
            console.log(`Fixed modal CSS path from '${href}' to '${newHref}'`);
        }
    });

    // Restore original getElementById
    Object.defineProperty(document, 'getElementById', {
        value: originalGetElementById,
        configurable: true
    });
    
    // Trigger DOMContentLoaded event for the module content
    setTimeout(() => {
        const event = new Event('DOMContentLoaded', {
            bubbles: true,
            cancelable: true
        });
        modalContentDiv.dispatchEvent(event);
    }, 50);
    
    // Close modal when clicking overlay
    modalOverlay.addEventListener('click', (e) => {
        if (e.target === modalOverlay) {
            closeModuleModal(modalOverlay);
        }
    });
    
    // Close modal with Escape key
    const handleEscape = (e) => {
        if (e.key === 'Escape') {
            closeModuleModal(modalOverlay);
        }
    };
    
    // Store escape handler reference for cleanup
    modalOverlay.escapeHandler = handleEscape;
    document.addEventListener('keydown', handleEscape);
    
    // Add modal to body
    document.body.appendChild(modalOverlay);
    
    // Focus on modal for accessibility
    modalContainer.focus();
}

function initSettings() {
    if (saveSettingsBtn) {
        saveSettingsBtn.addEventListener('click', async () => {
            const currentPassword = document.getElementById('current-password').value;
            const newPassword = document.getElementById('new-password').value;
            const confirmNewPassword = document.getElementById('confirm-new-password').value;

            if (newPassword && newPassword !== confirmNewPassword) {
                UIComponents.showNotification('New password and confirmation do not match.', 'error');
                return;
            }

            try {
                const response = await window.electronAPI.updateSettings({
                    currentPassword,
                    newPassword
                });
                if (response && response.success) {
                    if (window.UIComponents && window.UIComponents.showNotification) {
                         window.UIComponents.showNotification('Settings updated successfully!', 'success');
                     }
                    document.getElementById('current-password').value = '';
                    document.getElementById('new-password').value = '';
                    document.getElementById('confirm-new-password').value = '';
                } else {
                    if (window.UIComponents && window.UIComponents.showNotification) {
                         window.UIComponents.showNotification(response?.message || 'Failed to update settings. Check current password.', 'error');
                     }
                }
            } catch (error) {
                console.error('Error updating settings:', error);
                if (window.UIComponents && window.UIComponents.showNotification) {
                     window.UIComponents.showNotification('An error occurred while updating settings. Please try again.', 'error');
                 }
            }
        });
    }
}

function initToolLaunchers() {
    const toolLaunchers = document.querySelectorAll('.tool-launcher');
    toolLaunchers.forEach(launcher => {
        launcher.addEventListener('click', async (event) => {
            const toolId = event.currentTarget.dataset.tool;
            if (toolId) {
                try {
                    const success = await window.electronAPI.launchTool(toolId);
                    if (success) {
                        if (window.UIComponents && window.UIComponents.showNotification) {
                             window.UIComponents.showNotification(`${toolId} launched successfully!`, 'success');
                         }
                        // Update UI to reflect running status
                        runningApps[toolId] = true;
                        updateToolStatusUI();
                    } else {
                        if (window.UIComponents && window.UIComponents.showNotification) {
                             window.UIComponents.showNotification(`Failed to launch ${toolId}.`, 'error');
                         }
                    }
                } catch (error) {
                    console.error(`Error launching ${toolId}:`, error);
                    if (window.UIComponents && window.UIComponents.showNotification) {
                         window.UIComponents.showNotification(`An error occurred while launching ${toolId}. Please try again.`, 'error');
                     }
                }
            } else {
                console.warn('Tool launcher clicked without a data-tool attribute.');
            }
        });
    });
}

function checkToolsAvailability() {
    checkAppAvailability();
}

function initDevTools() {
    // Add a keyboard shortcut to open dev tools (e.g., F12 or Ctrl+Shift+I)
    document.addEventListener('keydown', (e) => {
        if (e.key === 'F12' || (e.ctrlKey && e.shiftKey && e.key === 'I')) {
            window.electronAPI.openDevTools();
        }
    });
}

function setupModuleUILoader() {
    window.electronAPI.onLoadModuleUI(async ({ moduleName, uiContent }) => {
        await loadModuleIntoSection(moduleName, uiContent);
    });
}

async function loadModuleIntoSection(moduleName, uiContent) {
    // Hide all content sections first
    contentSections.forEach(section => {
        section.classList.remove('active');
        section.style.display = 'none'; // Ensure it's hidden
    });

    const moduleUISection = document.getElementById('module-ui-section');
    const moduleUIContentDiv = document.getElementById('module-ui-content');
    const sectionHeader = moduleUISection.querySelector('.section-header');

    // Clear previous content
    moduleUIContentDiv.innerHTML = '';

    // Set module title in header if it exists, otherwise create one
    if (sectionHeader) {
        sectionHeader.innerHTML = `<h1>${moduleName}</h1><button id="back-to-dashboard-btn" class="btn btn-secondary"><i class="fas fa-arrow-left"></i> Kembali ke Dashboard</button>`;
    } else {
        const newHeader = document.createElement('div');
        newHeader.className = 'section-header';
        newHeader.innerHTML = `<h1>${moduleName}</h1><button id="back-to-dashboard-btn" class="btn btn-secondary"><i class="fas fa-arrow-left"></i> Kembali ke Dashboard</button>`;
        moduleUISection.prepend(newHeader);
    }

    // Add event listener for the back button
    const backButton = document.getElementById('back-to-dashboard-btn');
    if (backButton) {
        backButton.addEventListener('click', () => {
            // Cleanup module-specific event listeners and resources
            cleanupModuleResources(moduleName);
            
            // Hide the module UI section
            moduleUISection.style.display = 'none';
            moduleUISection.classList.remove('active');

            // Hide all content sections first
            contentSections.forEach(section => {
                section.classList.remove('active');
                section.style.display = 'none';
            });

            // Show the dashboard section
            const dashboardSection = document.getElementById('dashboard-section');
            if (dashboardSection) {
                dashboardSection.style.display = 'block';
                dashboardSection.classList.add('active');
            }

            // Activate the dashboard navigation item
            navItems.forEach(item => {
                if (item.dataset.section === 'dashboard') {
                    item.classList.add('active');
                } else {
                    item.classList.remove('active');
                }
            });

            // Re-initialize navigation to ensure event listeners are working
            // This is important because module scripts might have interfered with navigation
            setTimeout(() => {
                refreshNavigationState();
                // Force re-setup of global event listeners
                setupEventListeners();
            }, 150);
        });
    }

    // Append the new UI content
    moduleUIContentDiv.innerHTML = uiContent;

    // Module name to folder mapping
    const moduleNameToFolder = {
        'Video Editor': 'video-editor',
        'Text to Image Generator': 'text-to-image-generator',
        'instagram-downloader': 'instagram-downloader',
        'cloud-uploader': 'cloud-uploader',
        'kadede-rewriter': 'kadede-rewriter'
    };
    
    const moduleFolderName = moduleNameToFolder[moduleName] || moduleName.toLowerCase().replace(/\s+/g, '-');

    // Fix CSS link paths for modules
    const cssLinks = moduleUIContentDiv.querySelectorAll('link[rel="stylesheet"]');
    cssLinks.forEach(link => {
        let href = link.getAttribute('href');
        if (href && !href.startsWith('http') && !href.startsWith('file://') && !href.includes('/')) {
            // This is a relative path, prepend the module directory
            link.href = `modules/${moduleFolderName}/${href}`;
        }
    });

    // Show the module UI section
    moduleUISection.style.display = 'block';
    moduleUISection.classList.add('active');

    // Execute any scripts in the loaded content
    const scripts = moduleUIContentDiv.querySelectorAll('script');
    let scriptsLoaded = 0;
    const totalScripts = scripts.length;
    
    console.log('🔍 DEBUG: Script loading started');
    console.log('🔍 DEBUG: Total scripts found:', totalScripts);
    console.log('🔍 DEBUG: Scripts:', Array.from(scripts).map(s => s.src || 'inline'));
    
    // Track loaded scripts to prevent duplicates
    if (!window.loadedModuleScripts) {
        window.loadedModuleScripts = new Set();
    }
    console.log('🔍 DEBUG: Already loaded scripts:', Array.from(window.loadedModuleScripts));
    
    for (const script of scripts) {
        if (script.src) {
            // Fix relative paths for module scripts
            let originalSrc = script.getAttribute('src');
            let scriptSrc = script.src;
            
            // Check if the original src is a relative path (no protocol and just filename)
            if (originalSrc && !originalSrc.startsWith('http') && !originalSrc.startsWith('file://') && !originalSrc.includes('/')) {
                // This is a relative path, prepend the module directory
                scriptSrc = `modules/${moduleFolderName}/${originalSrc}`;
                console.log(`Fixed script path from '${originalSrc}' to '${scriptSrc}'`);
            }
            
            // Check if script is already loaded
            if (window.loadedModuleScripts.has(scriptSrc)) {
                console.log(`🔍 DEBUG: Script ${scriptSrc} already loaded, skipping`);
                scriptsLoaded++;
                console.log(`🔍 DEBUG: Scripts loaded: ${scriptsLoaded}/${totalScripts}`);
                if (scriptsLoaded === totalScripts) {
                    console.log('🔍 DEBUG: All scripts processed (some already loaded), calling initializeModuleAfterLoad');
                    await initializeModuleAfterLoad(moduleName);
                }
                continue;
            }
            
            const newScript = document.createElement('script');
            newScript.src = scriptSrc;
            newScript.onload = async () => {
                console.log(`🔍 DEBUG: Script ${scriptSrc} loaded successfully`);
                window.loadedModuleScripts.add(scriptSrc);
                scriptsLoaded++;
                console.log(`🔍 DEBUG: Scripts loaded: ${scriptsLoaded}/${totalScripts}`);
                if (scriptsLoaded === totalScripts) {
                    console.log('🔍 DEBUG: All scripts loaded, calling initializeModuleAfterLoad');
                    await initializeModuleAfterLoad(moduleName);
                }
            };
            newScript.onerror = async (e) => {
                console.error(`🔍 DEBUG: Error loading script ${scriptSrc}:`, e);
                scriptsLoaded++;
                console.log(`🔍 DEBUG: Scripts processed (with error): ${scriptsLoaded}/${totalScripts}`);
                if (scriptsLoaded === totalScripts) {
                    console.log('🔍 DEBUG: All scripts processed (some with errors), calling initializeModuleAfterLoad');
                    await initializeModuleAfterLoad(moduleName);
                }
            };
            document.body.appendChild(newScript);
        } else {
            // For inline scripts, defer execution until DOM is ready
            console.log('🔍 DEBUG: Processing inline script - deferring execution');
            
            // Store the script content for later execution
            const scriptContent = script.textContent;
            
            // Execute after a delay to ensure DOM elements are ready
            setTimeout(() => {
                try {
                    console.log('🔍 DEBUG: Executing deferred inline script content');
                    console.log('🔍 DEBUG: Script content length:', scriptContent.length);
                    console.log('🔍 DEBUG: Script content preview (first 200 chars):', scriptContent.substring(0, 200));
                    
                    // Validate script content before execution
                    if (!scriptContent || scriptContent.trim() === '') {
                        console.warn('🔍 DEBUG: Script content is empty, skipping execution');
                        return;
                    }
                    
                    // Check for common syntax issues
                    const syntaxChecks = [
                        { pattern: /\)\s*;?\s*$/, name: 'missing closing parenthesis' },
                        { pattern: /\{[^}]*$/, name: 'unclosed brace' },
                        { pattern: /\([^)]*$/, name: 'unclosed parenthesis' },
                        { pattern: /"[^"]*$/, name: 'unclosed double quote' },
                        { pattern: /'[^']*$/, name: 'unclosed single quote' }
                    ];
                    
                    for (const check of syntaxChecks) {
                        if (check.pattern.test(scriptContent)) {
                            console.warn('🔍 DEBUG: Potential syntax issue detected:', check.name);
                        }
                    }
                    
                    // Create and append script element directly to ensure proper global execution
                    const newScript = document.createElement('script');
                    newScript.type = 'text/javascript';
                    newScript.textContent = scriptContent;
                    
                    // Add unique ID to prevent conflicts
                    newScript.id = `inline-script-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
                    
                    console.log('🔍 DEBUG: About to append script to document head with ID:', newScript.id);
                    document.head.appendChild(newScript);
                    console.log('🔍 DEBUG: Script appended successfully');
                    
                    // Keep the script element in the DOM to maintain function definitions
                    console.log('🔍 DEBUG: Deferred inline script executed successfully with ID:', newScript.id);
                    
                    // Verify function is available
                    if (typeof window.toggleProviderSection === 'function') {
                        console.log('🔍 DEBUG: toggleProviderSection function is available in global scope');
                    } else {
                        console.warn('🔍 DEBUG: toggleProviderSection function NOT found in global scope');
                        console.warn('🔍 DEBUG: Available window functions containing "toggle":', Object.keys(window).filter(key => key.toLowerCase().includes('toggle')));
                    }
                    
                    // Increment scripts loaded counter after successful execution
                    scriptsLoaded++;
                    console.log(`🔍 DEBUG: Inline script executed. Scripts loaded: ${scriptsLoaded}/${totalScripts}`);
                    
                    // Check if all scripts are now loaded and initialize if so
                    if (scriptsLoaded === totalScripts) {
                        console.log('🔍 DEBUG: All scripts loaded after inline execution, calling initializeModuleAfterLoad');
                        setTimeout(() => initializeModuleAfterLoad(moduleName), 100);
                    }
                    
                } catch (error) {
                    console.error('🔍 DEBUG: Error executing deferred inline script:', error);
                    console.error('🔍 DEBUG: Error details:', {
                        message: error.message,
                        stack: error.stack,
                        name: error.name
                    });
                    
                    // Try to identify the problematic line
                    if (error.message && error.message.includes('line')) {
                        const lineMatch = error.message.match(/line (\d+)/);
                        if (lineMatch) {
                            const lineNumber = parseInt(lineMatch[1]);
                            const lines = scriptContent.split('\n');
                            console.error('🔍 DEBUG: Problematic line', lineNumber, ':', lines[lineNumber - 1]);
                        }
                    }
                    
                    // Still increment counter even on error to prevent hanging
                    scriptsLoaded++;
                    console.log(`🔍 DEBUG: Inline script processed with error. Scripts loaded: ${scriptsLoaded}/${totalScripts}`);
                    
                    // Check if all scripts are processed and initialize if so
                    if (scriptsLoaded === totalScripts) {
                        console.log('🔍 DEBUG: All scripts processed (some with errors), calling initializeModuleAfterLoad');
                        setTimeout(() => initializeModuleAfterLoad(moduleName), 100);
                    }
                }
            }, 500); // Significantly increased delay to ensure DOM is fully ready
        }
    }
    
    // If no scripts to load, initialize immediately
    if (totalScripts === 0) {
        console.log('🔍 DEBUG: No scripts found, calling initializeModuleAfterLoad immediately');
        await initializeModuleAfterLoad(moduleName);
    } else {
        console.log('🔍 DEBUG: Waiting for scripts to load before initialization');
        // Note: initializeModuleAfterLoad will be called from script load callbacks
    }

    // Ensure all inline scripts have been processed and functions are available
    // Add a small delay to ensure DOM is ready and scripts are executed
    setTimeout(() => {
        console.log('🔍 DEBUG: Triggering DOMContentLoaded event for module');
        
        // Final verification of function availability
        if (typeof window.toggleProviderSection === 'function') {
            console.log('🔍 DEBUG: toggleProviderSection function confirmed available before DOMContentLoaded');
        } else {
            console.warn('🔍 DEBUG: toggleProviderSection function STILL NOT available before DOMContentLoaded');
        }
        
        const event = new Event('DOMContentLoaded', {
            bubbles: true,
            cancelable: true
        });
        moduleUIContentDiv.dispatchEvent(event);
        
        // Also dispatch to document to ensure module scripts can initialize
        document.dispatchEvent(event);
    }, 600); // Significantly increased delay to ensure script execution completes
}

// Function to initialize module after scripts are loaded
async function initializeModuleAfterLoad(moduleName) {
    console.log(`🔥 DEBUG: Initializing module: ${moduleName}`);
    console.log(`🔥 DEBUG: Module name type: ${typeof moduleName}`);
    
    // Initialize module-specific tracking arrays
    if (!window.moduleIntervals) {
        window.moduleIntervals = [];
    }
    if (!window.moduleTimeouts) {
        window.moduleTimeouts = [];
    }
    
    // Call module-specific initialization function
    switch(moduleName) {
        case 'instagram-downloader':
        case 'Instagram Downloader':
            console.log('🔥 DEBUG: Attempting to initialize Instagram module');
            
            // First cleanup if cleanup function exists
            if (typeof window.cleanupInstagramDownloader === 'function') {
                try {
                    console.log('🔥 DEBUG: Cleaning up Instagram module before re-initialization');
                    window.cleanupInstagramDownloader();
                    console.log('🔥 DEBUG: Instagram module cleaned up successfully');
                } catch (error) {
                    console.error('🔥 DEBUG: Error cleaning up Instagram module:', error);
                }
            }
            
            console.log('🔥 DEBUG: window.initInstagramModule type:', typeof window.initInstagramModule);
            console.log('🔥 DEBUG: window.initInstagramModule exists:', !!window.initInstagramModule);
            if (typeof window.initInstagramModule === 'function') {
                try {
                    console.log('🔥 DEBUG: Calling window.initInstagramModule()');
                    await window.initInstagramModule();
                    console.log('🔥 DEBUG: Instagram module initialized successfully');
                } catch (error) {
                    console.error('🔥 DEBUG: Error initializing Instagram module:', error);
                }
            } else {
                console.warn('🔥 DEBUG: initInstagramModule function not found');
                console.log('🔥 DEBUG: Available window functions:', Object.keys(window).filter(key => key.includes('init')));
            }
            break;
        case 'pinterest-downloader':
        case 'Pinterest Downloader':
            console.log('🔥 DEBUG: Attempting to initialize Pinterest module');
            
            // First cleanup if cleanup function exists
            if (typeof window.cleanupPinterestDownloader === 'function') {
                try {
                    console.log('🔥 DEBUG: Cleaning up Pinterest module before re-initialization');
                    window.cleanupPinterestDownloader();
                    console.log('🔥 DEBUG: Pinterest module cleaned up successfully');
                } catch (error) {
                    console.error('🔥 DEBUG: Error cleaning up Pinterest module:', error);
                }
            }
            
            console.log('🔥 DEBUG: window.initPinterestModule type:', typeof window.initPinterestModule);
            console.log('🔥 DEBUG: window.initPinterestModule exists:', !!window.initPinterestModule);
            if (typeof window.initPinterestModule === 'function') {
                try {
                    console.log('🔥 DEBUG: Calling window.initPinterestModule()');
                    await window.initPinterestModule();
                    console.log('🔥 DEBUG: Pinterest module initialized successfully');
                } catch (error) {
                    console.error('🔥 DEBUG: Error initializing Pinterest module:', error);
                }
            } else {
                console.warn('🔥 DEBUG: initPinterestModule function not found');
                console.log('🔥 DEBUG: Available window functions:', Object.keys(window).filter(key => key.includes('init')));
            }
            break;
        case 'kadede-rewriter':
        case 'KaDeDe ReWriter':
            console.log('🔥 DEBUG: Attempting to initialize KaDeDe ReWriter module');
            
            // First cleanup if cleanup function exists
            if (typeof window.cleanupKaDeDeReWriter === 'function') {
                try {
                    console.log('🔥 DEBUG: Cleaning up KaDeDe ReWriter module before re-initialization');
                    window.cleanupKaDeDeReWriter();
                    console.log('🔥 DEBUG: KaDeDe ReWriter module cleaned up successfully');
                } catch (error) {
                    console.error('🔥 DEBUG: Error cleaning up KaDeDe ReWriter module:', error);
                }
            }
            
            console.log('🔥 DEBUG: window.kaDeDeReWriterUI type:', typeof window.kaDeDeReWriterUI);
            console.log('🔥 DEBUG: window.kaDeDeReWriterUI exists:', !!window.kaDeDeReWriterUI);
            if (typeof window.kaDeDeReWriterUI === 'object' && window.kaDeDeReWriterUI) {
                try {
                    console.log('🔥 DEBUG: KaDeDe ReWriter UI already initialized');
                } catch (error) {
                    console.error('🔥 DEBUG: Error with KaDeDe ReWriter UI:', error);
                }
            } else {
                console.warn('🔥 DEBUG: kaDeDeReWriterUI object not found');
                console.log('🔥 DEBUG: Available window functions:', Object.keys(window).filter(key => key.includes('rewriter') || key.includes('ReWriter')));
            }
            break;
        case 'Video Editor':
            if (typeof window.initVideoEditorModule === 'function') {
                try {
                    await window.initVideoEditorModule();
                    console.log('Video Editor module initialized successfully');
                } catch (error) {
                    console.error('Error initializing Video Editor module:', error);
                }
            } else {
                console.warn('initVideoEditorModule function not found');
                // Initialize Video Editor manually if no init function exists
                try {
                    if (typeof window.VideoEditor === 'function') {
                        window.videoEditor = new window.VideoEditor();
                        console.log('Video Editor initialized manually');
                    }
                } catch (error) {
                    console.error('Error initializing Video Editor manually:', error);
                }
            }
            break;
        case 'pinterest-downloader':
        case 'Pinterest Downloader':
            console.log('🔥 DEBUG: Attempting to initialize Pinterest module');
            
            // First cleanup if cleanup function exists
            if (typeof window.cleanupPinterestDownloader === 'function') {
                try {
                    console.log('🔥 DEBUG: Cleaning up Pinterest module before re-initialization');
                    window.cleanupPinterestDownloader();
                    console.log('🔥 DEBUG: Pinterest module cleaned up successfully');
                } catch (error) {
                    console.error('🔥 DEBUG: Error cleaning up Pinterest module:', error);
                }
            }
            
            console.log('🔥 DEBUG: window.initPinterestModule type:', typeof window.initPinterestModule);
            console.log('🔥 DEBUG: window.initPinterestModule exists:', !!window.initPinterestModule);
            if (typeof window.initPinterestModule === 'function') {
                try {
                    console.log('🔥 DEBUG: Calling window.initPinterestModule()');
                    await window.initPinterestModule();
                    console.log('🔥 DEBUG: Pinterest module initialized successfully');
                } catch (error) {
                    console.error('🔥 DEBUG: Error initializing Pinterest module:', error);
                }
            } else {
                console.warn('🔥 DEBUG: initPinterestModule function not found');
                console.log('🔥 DEBUG: Available window functions:', Object.keys(window).filter(key => key.includes('init')));
            }
            break;
        case 'Text to Image Generator':
            console.log('🔥 DEBUG: Attempting to initialize Text to Image Generator module');
            if (typeof window.initTextToImageGeneratorModule === 'function') {
                try {
                    await window.initTextToImageGeneratorModule();
                    console.log('Text to Image Generator module initialized successfully');
                } catch (error) {
                    console.error('Error initializing Text to Image Generator module:', error);
                }
            } else {
                console.warn('initTextToImageGeneratorModule function not found');
                console.log('🔥 DEBUG: Available window functions:', Object.keys(window).filter(key => key.includes('init')));
            }
            break;
        // Add other module initialization functions here as needed
        default:
            console.log(`No specific initialization function for module: ${moduleName}`);
            break;
    }

    // Update navigation to reflect the active module section
    navItems.forEach(nav => nav.classList.remove('active'));
    // Optionally, you might want to add a new nav item for the active module or highlight 'My Tools'
    // For now, we just ensure no other nav item is active.
}

// Function to initialize DOM elements
function initializeDOMElements() {
    // Window control elements
    minimizeBtn = document.getElementById('minimize-btn');
    maximizeBtn = document.getElementById('maximize-btn');
    closeBtn = document.getElementById('close-btn');
    
    // Login elements
    loginBtn = document.getElementById('login-btn');
    loginModal = document.getElementById('login-modal');
    modalClose = document.getElementById('modal-close');
    cancelLogin = document.getElementById('cancel-login');
    loginForm = document.getElementById('login-form');
    
    // Ensure login button is always visible
    if (loginBtn) {
        ensureLoginButtonVisibility();
    }
    

    
    // Other elements
    saveSettingsBtn = document.getElementById('save-settings');
    notification = document.getElementById('notification');
    
    // Navigation
    navItems = document.querySelectorAll('.nav-item');
    contentSections = document.querySelectorAll('.content-section');
    
    // User info elements
    userInfo = document.getElementById('user-info');
    userAvatar = document.getElementById('user-avatar');
    
    // Stats elements
    availableToolsEl = document.getElementById('available-tools');
    launchedTodayEl = document.getElementById('launched-today');
    lastUsedEl = document.getElementById('last-used');
    
    // Status elements
    cloudStatus = document.getElementById('cloud-status');
    instagramStatus = document.getElementById('instagram-status');
    rewriterStatus = document.getElementById('rewriter-status');
    cloudToolStatus = document.getElementById('cloud-tool-status');
    instagramToolStatus = document.getElementById('instagram-tool-status');
    rewriterToolStatus = document.getElementById('rewriter-tool-status');
    textToImageToolStatus = document.getElementById('text-to-image-tool-status');
}

// Make functions global for onclick handlers and early access
window.editUser = editUser;
window.deleteUser = deleteUser;
window.viewUser = viewUser;
window.toggleAllPermissions = toggleAllPermissions;
window.updateSelectAllCheckbox = updateSelectAllCheckbox;
window.showLoginModal = showLoginModal;
window.hideLoginModal = hideLoginModal;
window.showDeviceMismatchDialog = showDeviceMismatchDialog;
window.showNotification = showNotification;

// Global switchTab function for KaDeDe ReWriter module
window.switchTab = function(tabId) {
    // Map tab names to actual tab IDs
    const tabMapping = {
        'rewriter': 'rewriter-tab',
        'batch': 'batch-tab', 
        'settings': 'settings-tab',
        'statistics': 'statistics-tab'
    };
    
    const actualTabId = tabMapping[tabId] || tabId;
    
    // Hide all tab contents
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });
    
    // Remove active class from all tab buttons
    document.querySelectorAll('.tab').forEach(btn => {
        btn.classList.remove('active');
    });
    
    // Show selected tab
    const targetTab = document.getElementById(actualTabId);
    if (targetTab) {
        targetTab.classList.add('active');
    }
    
    // Add active class to clicked tab button
    const clickedButton = event ? event.target.closest('.tab') : document.querySelector(`[onclick*="'${tabId}'"]`);
    if (clickedButton) {
        clickedButton.classList.add('active');
    }
    
    // Update current tab in UI instance if available
    if (window.kaDeDeReWriterUI) {
        window.kaDeDeReWriterUI.currentTab = actualTabId;
    }
};

// Function to restore user session from storage
async function restoreUserSession() {
    try {
        console.log('Attempting to restore user session...');
        const response = await window.electronAPI.getUserData();
        
        if (response && response.success && response.data) {
            const storedUser = response.data;
            console.log('Found stored user session:', storedUser.username);
            
            // Check if session is still valid (not expired)
            if (storedUser.sessionStartTime) {
                const sessionAge = Date.now() - storedUser.sessionStartTime;
                const maxSessionAge = SESSION_TIMEOUT_DURATION;
                
                if (sessionAge < maxSessionAge) {
                    // Session is still valid, restore user
                    currentUser = storedUser;
                    console.log('Session restored for user:', currentUser.username);
                    
                    // Update UI to reflect logged in state
                    updateUserUI();
                    
                    // Apply role-based access control
                    applyRoleBasedAccess();
                    
                    // Start session timeout monitoring
                    startSessionTimeout();
                    
                    // Force refresh permission UI
                    forceRefreshPermissionUI();
                    
                    // Show welcome back notification
                    if (window.UIComponents && window.UIComponents.showNotification) {
                        window.UIComponents.showNotification(`Selamat datang kembali, ${currentUser.username}!`, 'success');
                    }
                    
                    return true;
                } else {
                    console.log('Stored session has expired, clearing...');
                    // Session expired, clear stored data
                    await window.electronAPI.clearUserData();
                }
            } else {
                console.log('No session start time found, clearing stored data...');
                await window.electronAPI.clearUserData();
            }
        } else {
            console.log('No stored user session found');
        }
    } catch (error) {
        console.error('Error restoring user session:', error);
    }
    
    return false;
}

// Initialize application
document.addEventListener('DOMContentLoaded', async () => {
    // Initialize DOM elements first
    initializeDOMElements();
    
    // Override UIComponents.showNotification with the actual implementation
    if (window.UIComponents) {
        window.UIComponents.showNotification = showNotification;
    }
    
    await initializeFirebase();
    await loadUserData();
    
    // Try to restore user session before checking app availability
    await restoreUserSession();
    
    await checkAppAvailability();
    updateUI();
    setupAppClosedListener();
    initApp();
    setupEventListeners();
    setupModuleUILoader();
    
    // Initialize Application Settings and User Preferences
    initializeApplicationSettings();
    initializeUserPreferences();
    setupUserPreferencesListeners();
    
    // Initialize Update System
    initializeUpdateSystem();
    
    // Ensure login button visibility
    ensureLoginButtonVisibility();
    
    // Ensure login submit button visibility
    ensureLoginSubmitButtonVisibility();
    
    // Additional modal event listeners setup
    setTimeout(() => {
        setupModalEventListeners();
    }, 500);
});

// Backup event listener for login button
window.addEventListener('load', () => {
    console.log('Window loaded - checking login button');
    const btn = document.getElementById('login-btn');
    const modal = document.getElementById('login-modal');
    
    console.log('Login button found:', !!btn);
    console.log('Login modal found:', !!modal);
    
    if (btn && modal) {
        console.log('Setting up backup event listener');
        // Check if backup listener already added to avoid duplicates
        if (!btn.hasAttribute('data-backup-listener-added')) {
            btn.addEventListener('click', (e) => {
                console.log('Backup login button clicked!');
                e.preventDefault();
                e.stopPropagation();
                
                if (currentUser) {
                    console.log('User logged in, logging out');
                    logout();
                } else {
                    console.log('No user, showing modal');
                    showLoginModal();
                }
            });
            btn.setAttribute('data-backup-listener-added', 'true');
            console.log('Backup event listener attached successfully');
        } else {
            console.log('Backup event listener already exists');
        }
    } else {
        console.log('Could not find login button or modal');
    }
});

// Window controls are now handled in initWindowControls function

// Setup modal event listeners function
function setupModalEventListeners() {
    console.log('Setting up modal event listeners...');
    
    // Login modal close button
    const modalCloseBtn = document.getElementById('modal-close');
    if (modalCloseBtn) {
        console.log('Modal close button found, adding event listener');
        // Check if already has event listener to avoid duplicates
        if (!modalCloseBtn.hasAttribute('data-listener-added')) {
            modalCloseBtn.addEventListener('click', (e) => {
                console.log('Modal close button clicked!');
                e.preventDefault();
                e.stopPropagation();
                hideLoginModal();
            });
            modalCloseBtn.setAttribute('data-listener-added', 'true');
        }
    } else {
        console.log('Modal close button not found!');
    }
    
    // Cancel login button
    const cancelLoginBtn = document.getElementById('cancel-login');
    if (cancelLoginBtn) {
        console.log('Cancel login button found, adding event listener');
        // Check if already has event listener to avoid duplicates
        if (!cancelLoginBtn.hasAttribute('data-listener-added')) {
            cancelLoginBtn.addEventListener('click', (e) => {
                console.log('Cancel login button clicked!');
                e.preventDefault();
                e.stopPropagation();
                hideLoginModal();
            });
            cancelLoginBtn.setAttribute('data-listener-added', 'true');
        }
    } else {
        console.log('Cancel login button not found!');
    }
    
    // Login button
    const loginBtn = document.getElementById('login-btn');
    if (loginBtn) {
        console.log('Login button found, adding event listener');
        // Check if already has event listener to avoid duplicates
        if (!loginBtn.hasAttribute('data-listener-added')) {
            loginBtn.addEventListener('click', (e) => {
                console.log('Login button clicked!');
                e.preventDefault();
                e.stopPropagation();
                
                if (currentUser) {
                    console.log('User logged in, logging out');
                    logout();
                } else {
                    console.log('No user, showing modal');
                    showLoginModal();
                }
            });
            loginBtn.setAttribute('data-listener-added', 'true');
        }
    } else {
        console.log('Login button not found!');
    }
    
    console.log('Modal event listeners setup completed');
}

// Module cleanup function
function cleanupModuleResources(moduleName) {
    try {
        // Prevent duplicate cleanup calls
        if (window.cleanupInProgress) {
            console.log(`Cleanup already in progress for module: ${moduleName}`);
            return;
        }
        
        window.cleanupInProgress = true;
        console.log(`Cleaning up resources for module: ${moduleName}`);
        
        // Remove module-specific event listeners from document
        const moduleContent = document.getElementById('module-ui-content');
        if (moduleContent) {
            // Clone and replace to remove all event listeners
            const newModuleContent = moduleContent.cloneNode(true);
            moduleContent.parentNode.replaceChild(newModuleContent, moduleContent);
        }
        
        // Call module-specific cleanup function if available
        switch(moduleName) {
            case 'instagram-downloader':
                if (typeof window.cleanupInstagramDownloader === 'function') {
                    window.cleanupInstagramDownloader();
                }
                break;
            case 'pinterest-downloader':
                if (typeof window.cleanupPinterestDownloader === 'function') {
                    window.cleanupPinterestDownloader();
                }
                break;
            case 'Video Editor':
                // Clean up video editor instance and resources
                if (window.videoEditor) {
                    window.videoEditor = null;
                    console.log('Cleaned up video editor instance');
                }
                // Clear loaded scripts tracking for video editor
                if (window.loadedModuleScripts) {
                    const videoEditorScript = 'modules/video-editor/script.js';
                    window.loadedModuleScripts.delete(videoEditorScript);
                    console.log('Removed video editor script from loaded tracking');
                }
                break;
            case 'Text to Image Generator':
                // Clean up text to image generator resources
                if (typeof window.cleanupTextToImageGeneratorModule === 'function') {
                    window.cleanupTextToImageGeneratorModule();
                    console.log('Cleaned up text to image generator module');
                }
                // Clear any React root instances
                if (window.textToImageGeneratorRoot) {
                    window.textToImageGeneratorRoot = null;
                }
                break;
            // Add other module cleanup functions here as needed
            default:
                break;
        }
        
        // Clear any module-specific intervals or timeouts
        // This helps prevent background processes from interfering
        if (window.moduleIntervals) {
            window.moduleIntervals.forEach(interval => clearInterval(interval));
            window.moduleIntervals = [];
        }
        
        if (window.moduleTimeouts) {
            window.moduleTimeouts.forEach(timeout => clearTimeout(timeout));
            window.moduleTimeouts = [];
        }
        
        // Force garbage collection of module variables
        if (window[`${moduleName}Instance`]) {
            delete window[`${moduleName}Instance`];
        }
        
        console.log(`Successfully cleaned up resources for module: ${moduleName}`);
    } catch (error) {
        console.error(`Error cleaning up module resources for ${moduleName}:`, error);
    } finally {
        // Reset cleanup flag
        window.cleanupInProgress = false;
    }
}

// Function to refresh navigation state
function refreshNavigationState() {
    try {
        console.log('Refreshing navigation state...');
        
        // Ensure all navigation items and content sections are properly initialized
        navItems = document.querySelectorAll('.nav-item');
        contentSections = document.querySelectorAll('.content-section');
        
        console.log('Found nav items:', navItems.length);
        console.log('Found content sections:', contentSections.length);
        
        // Re-initialize navigation with current references (don't clone to avoid breaking other listeners)
        initNavigation();
        
        // Re-query nav items and content sections after initialization to get updated references
        navItems = document.querySelectorAll('.nav-item');
        contentSections = document.querySelectorAll('.content-section');
        
        console.log('After re-query - nav items:', navItems.length, 'content sections:', contentSections.length);
        
        // Ensure dashboard is properly activated
        const dashboardNav = document.querySelector('.nav-item[data-section="dashboard"]');
        if (dashboardNav && !dashboardNav.classList.contains('active')) {
            navItems.forEach(nav => nav.classList.remove('active'));
            dashboardNav.classList.add('active');
        }
        
        console.log('Navigation state refreshed successfully');
    } catch (error) {
        console.error('Error refreshing navigation state:', error);
    }
}

// Navigation
function initNavigation() {
    console.log('Initializing navigation...');
    
    // Clear any existing navigation event listeners by removing the data attribute
    document.querySelectorAll('.nav-item').forEach(item => {
        if (item.hasAttribute('data-nav-initialized')) {
            item.removeAttribute('data-nav-initialized');
        }
    });
    
    // Re-query nav items to get fresh references
    navItems = document.querySelectorAll('.nav-item');
    console.log('Found', navItems.length, 'nav items');
    
    navItems.forEach((item, index) => {
        // Skip if already initialized to prevent duplicates
        if (item.hasAttribute('data-nav-initialized')) {
            console.log(`Nav item ${index} already initialized, skipping`);
            return;
        }
        
        console.log(`Adding event listener to nav item ${index}:`, item.dataset.section);
        
        // Create a new click handler
        const clickHandler = (e) => {
            e.preventDefault();
            console.log('Nav item clicked:', item.dataset.section);
            
            // Check if user is logged in for protected sections
            const targetSection = item.dataset.section;
            const requiredPermission = item.dataset.permission;
            
            if (!currentUser && targetSection !== 'dashboard') {
                UIComponents.showNotification('Please login to access this feature!', 'error');
                showLoginModal();
                return;
            }
            
            // Check permission for specific sections
            if (requiredPermission && !hasPermission(requiredPermission)) {
                // Special handling for settings - check multiple permissions
                if (targetSection === 'settings' && (hasPermission('application_settings') || hasPermission('user_preferences'))) {
                    // Allow access if user has any settings-related permission
                } else {
                    UIComponents.showNotification(`You don't have permission to access ${targetSection.replace('-', ' ')}!`, 'error');
                    return;
                }
            }
            
            // Remove active class from all nav items
            document.querySelectorAll('.nav-item').forEach(nav => nav.classList.remove('active'));
            
            // Add active class to clicked item
            item.classList.add('active');
            
            // Switch to target section
            switchSection(targetSection);
            
            // Load user data if navigating to user management
            if (targetSection === 'user-management') {
                loadUserData();
                updateUserStats();
            }
        };
        
        // Remove any existing click listeners and add new one
        item.removeEventListener('click', clickHandler);
        item.addEventListener('click', clickHandler);
        
        // Mark as initialized
        item.setAttribute('data-nav-initialized', 'true');
    });
    
    console.log('Navigation initialization completed');
}

function switchSection(sectionName) {
    console.log('Switching to section:', sectionName);
    console.log('Available contentSections:', contentSections.length);
    
    // Hide module UI section first if it's active and cleanup resources
    const moduleUISection = document.getElementById('module-ui-section');
    if (moduleUISection && moduleUISection.classList.contains('active')) {
        // Determine which module was active and cleanup its resources
        const moduleHeader = moduleUISection.querySelector('.section-header h1');
        if (moduleHeader) {
            const moduleName = moduleHeader.textContent.toLowerCase().replace(/\s+/g, '-');
            console.log('Cleaning up active module:', moduleName);
            cleanupModuleResources(moduleName);
        }
        
        moduleUISection.style.display = 'none';
        moduleUISection.classList.remove('active');
        console.log('Hidden module UI section');
    }
    
    contentSections.forEach((section, index) => {
        section.classList.remove('active');
        section.style.display = 'none';
        console.log(`Removed active from section ${index}:`, section.id);
    });
    
    const targetSection = document.getElementById(`${sectionName}-section`);
    console.log('Target section found:', targetSection ? targetSection.id : 'NOT FOUND');
    
    if (targetSection) {
        targetSection.classList.add('active');
        targetSection.style.display = 'block';
        console.log('Activated target section:', targetSection.id);
        
        // Force refresh permission UI when switching to tools section
        if (sectionName === 'tools' && currentUser) {
            forceRefreshPermissionUI();
            console.log('Permission UI force refreshed for tools section');
        }
    } else {
        console.error('Target section not found:', `${sectionName}-section`);
    }
}

// Login form submit handler is now handled in initLogin() function

async function login(username, password) {
    try {
        // Show loading state
        const loginBtn = document.getElementById('login-submit');
        const emailInput = document.getElementById('login-username');
        const passwordInput = document.getElementById('login-password');
        
        if (loginBtn) {
            loginBtn.classList.add('loading');
            loginBtn.disabled = true;
        }
        
        // Clear previous error messages
        clearLoginErrors();
        
        // Validate inputs
        if (!username || !password) {
            showLoginError('email-error', 'Email dan password harus diisi!');
            return;
        }
        
        if (!isValidEmail(username)) {
            showLoginError('email-error', 'Format email tidak valid!');
            return;
        }
        
        // Load user data from Firebase first
        await loadUserData();
        
        // Check if Firebase is available and user exists in Firebase
        if (isFirebaseAvailable) {
            const firebaseUser = await window.electronAPI.getUserByEmail(username);
            if (!firebaseUser.success) {
                showLoginError('email-error', 'Email tidak terdaftar dalam sistem!');
                return;
            }
            
            // Validate password against Firebase user
            if (firebaseUser.data.password !== password) {
                showLoginError('password-error', 'Password salah!');
                return;
            }
            
            // Check user status and role
            if (firebaseUser.data.status !== 'active') {
                showLoginError('email-error', 'Akun Anda tidak aktif. Hubungi administrator.');
                return;
            }
            
            // Check if user has valid role
            const validRoles = ['admin', 'user', 'moderator'];
            if (!validRoles.includes(firebaseUser.data.role)) {
                showLoginError('email-error', 'Anda tidak memiliki akses ke aplikasi ini.');
                return;
            }
            
            // Use Firebase user data
            const user = firebaseUser.data;
            
            // Check for active sessions (prevent concurrent login)
            const activeUsers = users.filter(u => u.sessionId && u.status === 'active' && u.id !== user.id);
            const userWithActiveSession = activeUsers.find(u => u.email === user.email);
        } else {
            // Fallback to local users if Firebase is not available
            const user = users.find(u => u.email === username && u.password === password);
            
            if (!user) {
                showLoginError('email-error', 'Email atau password salah!');
                return;
            }
            
            if (user.status !== 'active') {
                showLoginError('email-error', 'Akun Anda tidak aktif. Hubungi administrator.');
                return;
            }
        }
        
        // Find user in local array for session management
        const user = users.find(u => u.email === username);
        
        // Enhanced Session Management - Prevent Multiple Active Sessions
        const activeUsers = users.filter(u => u.sessionId && u.status === 'active' && u.id !== user.id);
        const userWithActiveSession = activeUsers.find(u => u.email === user.email);
        
        if (userWithActiveSession) {
            // For non-admin users, strictly prevent multiple sessions
            if (user.role !== 'admin') {
                showLoginError('email-error', 
                    `Akun ini sedang aktif di device lain.\n\n` +
                    `Device ID: ${userWithActiveSession.deviceId || 'Unknown Device'}\n` +
                    `Login Time: ${userWithActiveSession.lastLogin ? new Date(userWithActiveSession.lastLogin).toLocaleString() : 'Unknown'}\n\n` +
                    `Hanya satu sesi aktif yang diizinkan per akun.\n` +
                    `Silakan logout dari device lain terlebih dahulu atau hubungi administrator.`
                );
                return;
            } else {
                // Admin can force logout other sessions
                const confirmLogout = confirm(
                    `ADMIN NOTICE: Akun ini sedang aktif di device lain.\n\n` +
                    `Device ID: ${userWithActiveSession.deviceId || 'Unknown Device'}\n` +
                    `Login Time: ${userWithActiveSession.lastLogin ? new Date(userWithActiveSession.lastLogin).toLocaleString() : 'Unknown'}\n\n` +
                    `Sebagai admin, Anda dapat memaksa logout dari device tersebut.\n` +
                    `Lanjutkan login dan logout device lain?`
                );
                
                if (!confirmLogout) {
                    UIComponents.showNotification('Login dibatalkan.', 'warning');
                    return;
                }
                
                // Force logout from other device
                userWithActiveSession.sessionId = null;
                userWithActiveSession.status = 'inactive';
                userWithActiveSession.lastLogout = new Date().toISOString();
                userWithActiveSession.forcedLogoutBy = user.email;
                userWithActiveSession.forcedLogoutReason = 'Admin login from different device';
                
                // Update the user in Firebase or local storage
                if (isFirebaseAvailable) {
                    try {
                        await window.electronAPI.updateUser(userWithActiveSession.id, {
                            sessionId: null,
                            status: 'inactive',
                            lastLogout: new Date().toISOString(),
                            forcedLogoutBy: user.email,
                            forcedLogoutReason: 'Admin login from different device'
                        });
                    } catch (error) {
                        console.warn('Failed to update other device session in Firebase:', error);
                    }
                }
                
                UIComponents.showNotification('Device lain telah di-logout paksa.', 'info');
            }
        }
        
        // Generate device fingerprint
        const deviceFingerprint = await generateDeviceFingerprint();
        console.log('Current device fingerprint:', deviceFingerprint);
        console.log('User registered fingerprint:', user.registeredDeviceFingerprint);
        console.log('User deviceId:', user.deviceId);
        
        // Enhanced Device Binding - One User Per Device Policy
        if (user.role !== 'admin') { // Admin can login from any device
            if (user.registeredDeviceFingerprint) {
                // User has a registered device fingerprint, check if it matches
                if (user.registeredDeviceFingerprint !== deviceFingerprint) {
                    console.log('Device fingerprint mismatch!');
                    console.log('Expected:', user.registeredDeviceFingerprint);
                    console.log('Current:', deviceFingerprint);
                    
                    // Strict device binding - show error message
                    showLoginError('email-error', 
                        `Akun ini hanya dapat digunakan pada device yang terdaftar.\n\n` +
                        `Jika Anda ingin menggunakan device baru, silakan hubungi administrator ` +
                        `untuk melakukan reset device binding.\n\n` +
                        `Device ID: ${user.deviceId || 'N/A'}`
                    );
                    return;
                }
            } else {
                console.log('First time login - registering device fingerprint');
                // First time login, register the device fingerprint
                user.registeredDeviceFingerprint = deviceFingerprint;
                
                // Generate unique device ID if not exists
                if (!user.deviceId) {
                    user.deviceId = 'DEV-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).substr(2, 4).toUpperCase();
                }
                
                UIComponents.showNotification(
                    `Device berhasil didaftarkan!\nDevice ID: ${user.deviceId}`, 
                    'success'
                );
            }
        } else {
            console.log('Admin user can login from any device');
            // For admin, still track device but don't restrict
            user.deviceFingerprint = deviceFingerprint;
        }
        
        // Update last login with enhanced security
        const updatedUser = {
            ...user,
            lastLogin: new Date().toISOString(),
            sessionId: 'SES-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9),
            ipAddress: 'localhost', // In real app, get actual IP
            deviceFingerprint: deviceFingerprint,
            registeredDeviceFingerprint: user.registeredDeviceFingerprint || deviceFingerprint,
            sessionStartTime: Date.now(),
            status: 'active',
            lastActivity: new Date().toISOString()
        };
        
        // Save user session to electron-store for persistence across refreshes
        try {
            await window.electronAPI.saveUserData(updatedUser);
            console.log('User session saved to electron-store');
        } catch (error) {
            console.warn('Failed to save user session to electron-store:', error);
        }
        
        // Update user data
        if (isFirebaseAvailable) {
            try {
                await window.electronAPI.updateUser(user.id, updatedUser);
                console.log('User session updated in Firebase');
            } catch (firebaseError) {
                console.warn('Firebase update failed:', firebaseError);
                // Update local data
                const userIndex = users.findIndex(u => u.id === user.id);
                if (userIndex !== -1) {
                    users[userIndex] = updatedUser;
                }
            }
        } else {
            // Update local data
            const userIndex = users.findIndex(u => u.id === user.id);
            if (userIndex !== -1) {
                users[userIndex] = updatedUser;
            }
        }
        
        const userData = {
            username: user.fullName,
            email: user.email,
            role: user.role,
            permissions: user.permissions || [],
            loginTime: new Date().toISOString(),
            password: password // Store password for admin verification
        };
        
        const result = await window.electronAPI.saveUserData(userData);
        if (result.success) {
            currentUser = userData;
            console.log('User data saved successfully, currentUser set to:', currentUser);
            
            // Hide login modal on successful login with delay to ensure proper closure
            setTimeout(() => {
                hideLoginModal();
                console.log('Login modal hidden with delay');
            }, 100);
            
            // Update UI to show user features based on role
            updateUserUI();
            console.log('User UI updated');
            
            // Ensure all features are shown after login
            showAllFeatures();
            console.log('All features shown after login');
            
            // Force refresh permission UI to remove any blur effects
            forceRefreshPermissionUI();
            console.log('Permission UI force refreshed after login');
            
            // Start session timeout monitoring
            startSessionTimeout();
            
            // Show welcome notification
            UIComponents.showNotification(`Selamat datang, ${user.fullName}!`, 'success');
            
            // Navigate to dashboard to show available features
            console.log('Attempting to switch to dashboard section');
            switchSection('dashboard');
            console.log('Dashboard section switch completed');
            
            // Immediate navigation state update to reduce flicker
            const dashboardNavItem = document.querySelector('[data-section="dashboard"]');
            if (dashboardNavItem) {
                document.querySelectorAll('.nav-item').forEach(nav => nav.classList.remove('active'));
                dashboardNavItem.classList.add('active');
                console.log('Dashboard navigation item activated');
            }
            // setTimeout(() => {
            //     const dashboardNavItem = document.querySelector('[data-section="dashboard"]');
            //     if (dashboardNavItem) {
            //         document.querySelectorAll('.nav-item').forEach(nav => nav.classList.remove('active'));
            //         dashboardNavItem.classList.add('active');
            //         console.log('Dashboard navigation item activated');
            //     }
            // }, 100);
            
        } else {
            showLoginError('password-error', 'Login gagal! Periksa kredensial Anda.');
        }
    } catch (error) {
        console.error('Login error:', error);
        showLoginError('password-error', 'Terjadi kesalahan saat login!');
    } finally {
        // Reset loading state
        const loginBtn = document.getElementById('login-submit');
        if (loginBtn) {
            loginBtn.classList.remove('loading');
            loginBtn.disabled = false;
        }
    }
}

// Duplicate logout function removed - using the one at line 506

async function loadUserData() {
    try {
        if (isFirebaseAvailable) {
            try {
                // Load users from Firebase
                const result = await window.electronAPI.getAllUsers();
                if (result.success && Array.isArray(result.data)) {
                    users = result.data;
                    console.log('Loaded users from Firebase:', users.length, 'users');
                    UIComponents.showNotification(`Berhasil memuat ${users.length} user dari Firebase`, 'success');
                } else {
                    throw new Error(result.error || 'Unknown error');
                }
            } catch (firebaseError) {
                console.warn('Firebase error, using local fallback:', firebaseError.message);
                UIComponents.showNotification('Firebase tidak dapat diakses, menggunakan data lokal', 'warning');
                // Fallback to local sample data if Firebase fails
                if (users.length === 0) {
                    initSampleUsers();
                }
            }
        }
        // If Firebase is not available, users array is already populated from initSampleUsers
        
        // Check if we're in user management section
        const userTableBody = document.getElementById('user-table-body');
        if (userTableBody) {
            // Load user management data
            const filteredUsers = getFilteredUsers();
            const startIndex = (currentPage - 1) * usersPerPage;
            const endIndex = startIndex + usersPerPage;
            const pageUsers = filteredUsers.slice(startIndex, endIndex);
            
            console.log(`📊 Rendering ${pageUsers.length} users in table`);
            
            userTableBody.innerHTML = pageUsers.map((user, index) => {
                console.log(`🔄 Processing user ${index + 1}/${pageUsers.length}: ${user.email}`);
                console.log(`📱 User device data - ID: ${user.deviceId || 'N/A'}, Fingerprint: ${user.registeredDeviceFingerprint ? 'Present' : 'None'}, Reset: ${user.deviceResetDate || 'None'}`);
                
                const permissionsDisplay = user.permissions && user.permissions.length > 0 
                    ? user.permissions.map(perm => {
                        const permNames = {
                            'cloud_uploader': 'Cloud',
                            'instagram_downloader': 'Instagram',
                            'rewriter': 'ReWriter',
                            'video_editor': 'Video Editor',
                            'text_to_image_generator': 'Text to Image Generator',
                            'user_management': 'Users',
                            'application_settings': 'App Settings',
                            'user_preferences': 'User Prefs',
                            'export_data': 'Export',
                            'import_users': 'Import',
                            'view_logs': 'Logs',
                            'my_tools': 'My Tools'
                        };
                        return `<span class="permission-tag">${permNames[perm] || perm}</span>`;
                    }).join(' ')
                    : '<span class="no-permissions">No permissions</span>';
                
                return `
                    <tr>
                        <td><input type="checkbox" value="${user.id}"></td>
                        <td>
                            <div class="action-buttons">
                                <button class="action-btn view" onclick="viewUser('${user.id}')">
                                    <i class="fas fa-eye"></i>
                                </button>
                                <button class="action-btn edit" onclick="editUser('${user.id}')">
                                    <i class="fas fa-edit"></i>
                                </button>
                                <button class="action-btn delete" onclick="deleteUser('${user.id}')">
                                    <i class="fas fa-trash"></i>
                                </button>
                            </div>
                        </td>
                        <td>${user.email}</td>
                        <td>${user.fullName}</td>
                        <td>${user.batch}</td>
                        <td><span class="role-badge ${user.role}">${user.role}</span></td>
                        <td class="permissions-cell">${permissionsDisplay}</td>
                        <td><span class="password-hidden">••••••••</span></td>
                        <td>${user.deviceId}</td>
                        <td>${(() => {
                            console.log(`🎯 Calling getDeviceBindingStatus for user: ${user.email}`);
                            const deviceStatus = getDeviceBindingStatus(user);
                            console.log(`📋 Device status HTML for ${user.email}:`, deviceStatus);
                            return deviceStatus;
                        })()}</td>
                        <td><span class="status-badge ${user.status}">${user.status}</span></td>
                        <td>${user.lastLogin ? new Date(user.lastLogin).toLocaleDateString() : 'Never'}</td>
                        <td>${user.sessionId || 'N/A'}</td>
                        <td>${user.ipAddress || 'N/A'}</td>
                        <td>${new Date(user.createdDate).toLocaleDateString()}</td>
                    </tr>
                `;
            }).join('');
            
            // Add event listeners to individual checkboxes for bulk actions
            setTimeout(() => {
                const userCheckboxes = document.querySelectorAll('#user-table-body input[type="checkbox"]');
                userCheckboxes.forEach(checkbox => {
                    checkbox.addEventListener('change', updateBulkActionsPanel);
                });
            }, 100);
            
            updatePagination(filteredUsers.length);
        } else {
            // Load current user data
            const result = await window.electronAPI.getUserData();
            if (result.success && result.data) {
                currentUser = result.data;
                
                // Check if currentUser has complete data (permissions, role)
                // If not, try to find and merge with complete user data from users array
                if (currentUser && (!currentUser.permissions || !currentUser.role) && currentUser.email) {
                    console.log('Current user missing permissions/role, searching in users array...');
                    const completeUser = users.find(u => u.email === currentUser.email);
                    if (completeUser) {
                        console.log('Found complete user data, merging...');
                        currentUser = {
                            ...currentUser,
                            role: completeUser.role,
                            permissions: completeUser.permissions || [],
                            fullName: completeUser.fullName || currentUser.username
                        };
                        
                        // Save the updated complete user data back to storage
                        await window.electronAPI.saveUserData(currentUser);
                        console.log('Updated currentUser with complete data:', currentUser);
                        
                        // Apply role-based access control after updating currentUser
                        applyRoleBasedAccess();
                        console.log('Applied role-based access control after updating currentUser');
                    } else {
                        console.warn('Could not find complete user data for:', currentUser.email);
                    }
                }
            }
        }
    } catch (error) {
        console.error('Error loading user data:', error);
        UIComponents.showNotification('Error loading user data', 'error');
    }
}

function updateUserUI() {
    if (currentUser) {
        // Update user info display
        if (userInfo) {
            userInfo.innerHTML = `
                <div class="user-name">${currentUser.username}</div>
                <div class="user-status">Logged in as ${currentUser.role}</div>
            `;
        }
        
        // Update user avatar
        if (userAvatar) {
            userAvatar.innerHTML = `<i class="fas fa-user-check"></i>`;
        }
        
        // Update login button - make sure we get the correct button
        const headerLoginBtn = document.getElementById('login-btn');
        if (headerLoginBtn) {
            headerLoginBtn.innerHTML = `<i class="fas fa-sign-out-alt"></i> Logout`;
        }
        
        // Update settings form if elements exist
        const usernameField = document.getElementById('username');
        const emailField = document.getElementById('email');
        if (usernameField) usernameField.value = currentUser.username || '';
        if (emailField) emailField.value = currentUser.email || '';
        
        // Apply role-based access control
        applyRoleBasedAccess();
        hideLoginRequiredMessage();
        
        console.log('UI updated for logged in user:', currentUser.username, 'Role:', currentUser.role);
    } else {
        // Force cleanup when logging out
        cleanupAllBackdropFilters();
        closeAllModals();
        
        // Update user info display
        if (userInfo) {
            userInfo.innerHTML = `
                <div class="user-name">Guest User</div>
                <div class="user-status">Not logged in</div>
            `;
        }
        
        // Update user avatar
        if (userAvatar) {
            userAvatar.innerHTML = `<i class="fas fa-user"></i>`;
        }
        
        // Update login button - make sure we get the correct button
        const headerLoginBtn = document.getElementById('login-btn');
        if (headerLoginBtn) {
            headerLoginBtn.innerHTML = `<i class="fas fa-sign-in-alt"></i> Login`;
        }
        
        // Clear settings form if elements exist
        const usernameField = document.getElementById('username');
        const emailField = document.getElementById('email');
        if (usernameField) usernameField.value = '';
        if (emailField) emailField.value = '';
        
        // Hide all features when not logged in
        hideAllFeatures();
        showLoginRequiredMessage();
        
        // Force remove any lingering UI elements
        const moduleContent = document.getElementById('module-ui-content');
        if (moduleContent) {
            moduleContent.innerHTML = '';
        }
        
        // Ensure all navigation items are properly hidden
        hideNavItem('tools');
        hideNavItem('user-management');
        hideNavItem('settings');
        
        console.log('UI updated for guest user - all features hidden');
    }
}

// Function to check if user has specific permission
function hasPermission(permission) {
    if (!currentUser) {
        console.log('No current user - permission denied for:', permission);
        return false;
    }
    
    // Admin has all permissions
    if (currentUser.role === 'admin') {
        console.log('Admin user - permission granted for:', permission);
        return true;
    }
    
    // Check if currentUser already has permissions property
    if (currentUser.permissions && Array.isArray(currentUser.permissions)) {
        const hasPermissionDirect = currentUser.permissions.includes(permission);
        console.log(`Direct permission check for ${permission}:`, hasPermissionDirect, 'User permissions:', currentUser.permissions);
        return hasPermissionDirect;
    }
    
    // Fallback: Check if user has specific permission in users array
    const user = users.find(u => u.email === currentUser.email);
    const hasPermissionFromArray = user && user.permissions && user.permissions.includes(permission);
    console.log(`Array permission check for ${permission}:`, hasPermissionFromArray, 'Found user:', !!user, 'User permissions:', user?.permissions);
    return hasPermissionFromArray;
}

// Function to apply role-based access control
function applyRoleBasedAccess() {
    console.log('Applying role-based access for user:', currentUser?.username, 'Role:', currentUser?.role);
    
    // Only show features if user is logged in
    if (!currentUser) {
        hideAllFeatures();
        return;
    }
    
    // Show all sections first only if user is logged in
    showAllFeatures();
    
    // Apply permission-granted class to all elements with data-permission
    applyPermissionClasses();
    
    // For admin, show everything and return early
    if (currentUser && currentUser.role === 'admin') {
        console.log('Admin detected - showing all features');
        showNavItem('user-management');
        showNavItem('settings');
        showNavItem('tools');
        return;
    }
    
    // Hide features based on permissions for non-admin users
    if (!hasPermission('cloud_uploader')) {
        console.log('Hiding cloud uploader - no permission');
        hideFeature('launch-cloud-uploader');
    }
    
    if (!hasPermission('instagram_downloader')) {
        console.log('Hiding instagram downloader - no permission');
        hideFeature('launch-instagram-downloader');
    }
    
    if (!hasPermission('rewriter')) {
        console.log('Hiding rewriter - no permission');
        hideFeature('launch-rewriter');
    }
    
    if (!hasPermission('pinterest_downloader')) {
        console.log('Hiding pinterest downloader - no permission');
        hideFeature('launch-pinterest-downloader');
    }
    
    // Show/hide navigation items based on permissions
    if (hasPermission('user_management')) {
        showNavItem('user-management');
    } else {
        hideNavItem('user-management');
    }
    
    // Show settings if user has any settings permission
    if (hasPermission('application_settings') || hasPermission('user_preferences') || hasPermission('settings')) {
        showNavItem('settings');
    } else {
        hideNavItem('settings');
    }
    
    // Always show My Tools nav item for logged in users
    // Individual tools will be locked based on permissions
    showNavItem('tools');
    
    // Hide/show specific setting cards based on permissions
    hideSettingCardsByPermission();
}

// Function to hide all features when not logged in
function hideAllFeatures() {
    // Hide all tool cards
    const toolCards = document.querySelectorAll('[data-action]');
    toolCards.forEach(card => {
        card.style.display = 'none';
    });
    
    // Hide navigation items except dashboard
    hideNavItem('tools');
    hideNavItem('user-management');
    hideNavItem('settings');
    
    // Show login message
    showLoginRequiredMessage();
}

// Function to show all features
function showAllFeatures() {
    // Show all tool cards and action cards
    const toolCards = document.querySelectorAll('[data-action]');
    toolCards.forEach(card => {
        card.style.display = 'flex'; // Use flex to maintain proper layout
        card.style.opacity = '1';
        card.style.pointerEvents = 'auto';
    });
    
    // Show Quick Actions section
    const quickActionsSection = document.querySelector('.quick-actions');
    if (quickActionsSection) {
        quickActionsSection.style.display = 'block';
    }
    
    // Show navigation items (but only show user-management and settings if user has permission)
    showNavItem('tools');
    
    // Hide login message
    hideLoginRequiredMessage();
}

// Function to hide specific feature
function hideFeature(featureKey) {
    const featureCards = document.querySelectorAll(`[data-action="${featureKey}"]`);
    featureCards.forEach(card => {
        card.style.display = 'none';
        card.style.opacity = '0.5';
        card.style.pointerEvents = 'none';
    });
}

// Function to hide navigation item
function hideNavItem(section) {
    const navItem = document.querySelector(`[data-section="${section}"]`);
    if (navItem) {
        navItem.style.display = 'none';
    }
}

// Function to show navigation item
function showNavItem(section) {
    const navItem = document.querySelector(`[data-section="${section}"]`);
    if (navItem) {
        navItem.style.display = 'flex';
    }
}

// Function to show login required message
function showLoginRequiredMessage() {
    const toolsSection = document.getElementById('tools-section');
    if (toolsSection) {
        const existingMessage = toolsSection.querySelector('.login-required-message');
        if (!existingMessage) {
            const message = document.createElement('div');
            message.className = 'login-required-message';
            message.innerHTML = `
                <div class="login-required-card">
                    <div class="login-required-icon">
                        <i class="fas fa-lock"></i>
                    </div>
                    <h3>Login Required</h3>
                    <p>Please login to access the tools and features.</p>
                    <button class="btn-primary" onclick="showLoginModal()">
                        <i class="fas fa-sign-in-alt"></i>
                        Login Now
                    </button>
                </div>
            `;
            toolsSection.appendChild(message);
        }
    }
}

// Function to hide login required message
function hideLoginRequiredMessage() {
    const message = document.querySelector('.login-required-message');
    if (message) {
        message.remove();
    }
}

// Function to apply permission-granted class to elements with data-permission
function applyPermissionClasses() {
    console.log('=== APPLYING PERMISSION CLASSES ===');
    console.log('Current user:', currentUser);
    console.log('Current user permissions:', currentUser?.permissions);
    console.log('Current user role:', currentUser?.role);
    
    const elementsWithPermission = document.querySelectorAll('[data-permission]');
    console.log('Found elements with data-permission:', elementsWithPermission.length);
    
    elementsWithPermission.forEach(element => {
        const requiredPermission = element.dataset.permission;
        const hasPermissionResult = hasPermission(requiredPermission);
        
        console.log(`Checking permission '${requiredPermission}' for element:`, element);
        console.log(`Permission result: ${hasPermissionResult}`);
        
        if (hasPermissionResult) {
            element.classList.add('permission-granted');
            // Force remove any blur effects and overlays
            element.style.opacity = '1';
            element.style.pointerEvents = 'auto';
            element.style.filter = '';
            element.style.backdropFilter = '';
            element.style.webkitBackdropFilter = '';
            
            console.log(`✅ GRANTED permission for ${requiredPermission}`);
            console.log('Element classes after grant:', element.classList.toString());
        } else {
            element.classList.remove('permission-granted');
            console.log(`❌ DENIED permission for ${requiredPermission}`);
            console.log('Element classes after deny:', element.classList.toString());
        }
    });
    
    // Force cleanup any remaining blur effects on tools section
    const toolsSection = document.getElementById('tools-section');
    if (toolsSection && currentUser) {
        toolsSection.style.filter = '';
        toolsSection.style.backdropFilter = '';
        toolsSection.style.webkitBackdropFilter = '';
        
        // Remove blur from all tool items that have permission
        const toolItems = toolsSection.querySelectorAll('.tool-item[data-permission]');
        toolItems.forEach(item => {
            const permission = item.dataset.permission;
            if (hasPermission(permission)) {
                item.style.opacity = '1';
                item.style.pointerEvents = 'auto';
                item.style.filter = '';
                item.style.backdropFilter = '';
                item.style.webkitBackdropFilter = '';
                // Remove any pseudo-element overlays by forcing a reflow
                item.style.position = 'relative';
                item.offsetHeight; // Force reflow
            }
        });
    }
    
    // Special check for My Tools nav item
    const toolsNavItem = document.querySelector('.nav-item[data-section="tools"]');
    if (toolsNavItem) {
        console.log('=== MY TOOLS NAV ITEM DEBUG ===');
        console.log('Tools nav item found:', toolsNavItem);
        console.log('Current display style:', window.getComputedStyle(toolsNavItem).display);
        console.log('Current opacity:', window.getComputedStyle(toolsNavItem).opacity);
        console.log('All classes:', toolsNavItem.classList.toString());
        
        // Force remove any blur effects from nav item
        toolsNavItem.style.opacity = '1';
        toolsNavItem.style.pointerEvents = 'auto';
        toolsNavItem.style.filter = '';
        toolsNavItem.style.backdropFilter = '';
        toolsNavItem.style.webkitBackdropFilter = '';
    }
    
    console.log('=== END PERMISSION CLASSES ===');
    
    // Reduce unnecessary UI refresh to prevent flicker
    // setTimeout(() => {
    //     forceRefreshPermissionUI();
    // }, 100);
}

// Force refresh permission UI to remove any lingering blur effects
function forceRefreshPermissionUI() {
    console.log('Force refreshing permission UI...');
    
    // Force reflow on all permission elements
    const elementsWithPermission = document.querySelectorAll('[data-permission]');
    elementsWithPermission.forEach(element => {
        if (element.classList.contains('permission-granted')) {
            // Force remove all blur-related styles
            element.style.opacity = '1';
            element.style.pointerEvents = 'auto';
            element.style.filter = 'none';
            element.style.backdropFilter = 'none';
            element.style.webkitBackdropFilter = 'none';
            
            // Force reflow
            element.offsetHeight;
            
            // Remove any overlay pseudo-elements by toggling a class
            element.classList.add('force-refresh');
            // Force reflow before removing class
            element.offsetHeight;
            element.classList.remove('force-refresh');
        }
    });
    
    // Special handling for tools section - ensure it's never blurred
    const toolsSection = document.getElementById('tools-section');
    if (toolsSection) {
        toolsSection.style.filter = 'none';
        toolsSection.style.backdropFilter = 'none';
        toolsSection.style.webkitBackdropFilter = 'none';
        toolsSection.style.opacity = '1';
        toolsSection.style.background = 'transparent';
        toolsSection.offsetHeight; // Force reflow
        
        // Also ensure tools list is never blurred
        const toolsList = toolsSection.querySelector('.tools-list');
        if (toolsList) {
            toolsList.style.filter = 'none';
            toolsList.style.backdropFilter = 'none';
            toolsList.style.webkitBackdropFilter = 'none';
            toolsList.style.opacity = '1';
        }
    }
    
    console.log('Permission UI refresh completed');
}

// Function to hide/show setting cards based on permissions
function hideSettingCardsByPermission() {
    // Hide User Preferences card if no permission
    const userPrefsCard = document.querySelector('[data-permission="user_preferences"]');
    if (userPrefsCard) {
        if (hasPermission('user_preferences')) {
            userPrefsCard.style.display = 'block';
            console.log('Showing User Preferences card - permission granted');
        } else {
            userPrefsCard.style.display = 'none';
            console.log('Hiding User Preferences card - no permission');
        }
    }
    
    // Hide Application Settings card if no permission
    const appSettingsCard = document.querySelector('[data-permission="application_settings"]');
    if (appSettingsCard) {
        if (hasPermission('application_settings')) {
            appSettingsCard.style.display = 'block';
            console.log('Showing Application Settings card - permission granted');
        } else {
            appSettingsCard.style.display = 'none';
            console.log('Hiding Application Settings card - no permission');
        }
    }
    
    // If no setting cards are visible, show a message
    const settingsGrid = document.querySelector('.settings-grid');
    if (settingsGrid) {
        const visibleCards = settingsGrid.querySelectorAll('.setting-card[style*="block"], .setting-card:not([style*="none"])');
        if (visibleCards.length === 0) {
            // Create or show no permission message
            let noPermissionMsg = settingsGrid.querySelector('.no-settings-permission');
            if (!noPermissionMsg) {
                noPermissionMsg = document.createElement('div');
                noPermissionMsg.className = 'no-settings-permission';
                noPermissionMsg.innerHTML = `
                    <div class="no-permission-card">
                        <div class="no-permission-icon">
                            <i class="fas fa-lock"></i>
                        </div>
                        <h3>No Settings Access</h3>
                        <p>You don't have permission to access any settings. Contact your administrator for access.</p>
                    </div>
                `;
                settingsGrid.appendChild(noPermissionMsg);
            }
            noPermissionMsg.style.display = 'block';
        } else {
            // Hide no permission message if it exists
            const noPermissionMsg = settingsGrid.querySelector('.no-settings-permission');
            if (noPermissionMsg) {
                noPermissionMsg.style.display = 'none';
            }
        }
    }
}

// App availability check
async function checkAppAvailability() {
    try {
        appAvailability = await window.electronAPI.checkAppAvailability();
        console.log('Received app availability:', appAvailability);
        updateAppStatusUI();
    } catch (error) {
        console.error('Error checking app availability:', error);
    }
}

async function checkRunningApps() {
    try {
        const running = await window.electronAPI.getRunningApps();
        runningApps = running;
        updateLauncherButtons();
    } catch (error) {
        console.error('Error checking running apps:', error);
    }
}

function setupAppClosedListener() {
    // Apps run as integrated modules
    // so we don't need to listen for app closed events
}

function updateLauncherButtons() {
    // Update action cards
    const actionCards = document.querySelectorAll('[data-action]');
    actionCards.forEach(card => {
        const action = card.dataset.action;
        let isRunning = false;
        
        switch (action) {
            case 'launch-cloud-uploader':
                isRunning = runningApps.cloudUploader;
                break;
            case 'launch-instagram-downloader':
                isRunning = runningApps.instagramDownloader;
                break;
            case 'launch-rewriter':
                isRunning = runningApps.rewriter;
                break;
        }
        
        if (isRunning) {
            card.classList.add('disabled');
            card.style.opacity = '0.5';
            card.style.pointerEvents = 'none';
            
            // Add running indicator
            let indicator = card.querySelector('.running-indicator');
            if (!indicator) {
                indicator = document.createElement('div');
                indicator.className = 'running-indicator';
                indicator.innerHTML = '<i class="fas fa-circle" style="color: #4CAF50; animation: pulse 2s infinite;"></i> Running';
                indicator.style.cssText = 'position: absolute; top: 10px; right: 10px; background: rgba(0,0,0,0.8); color: white; padding: 4px 8px; border-radius: 12px; font-size: 12px; z-index: 10;';
                card.style.position = 'relative';
                card.appendChild(indicator);
            }
        } else {
            card.classList.remove('disabled');
            card.style.opacity = '1';
            card.style.pointerEvents = 'auto';
            
            // Remove running indicator
            const indicator = card.querySelector('.running-indicator');
            if (indicator) {
                indicator.remove();
            }
        }
    });
}

function updateAppStatusUI() {
    // Update status indicators
    updateStatusElement(cloudStatus, appAvailability.cloudUploader);
    updateStatusElement(instagramStatus, appAvailability.instagramDownloader);
    updateStatusElement(rewriterStatus, appAvailability.rewriter);
    updateStatusElement(cloudToolStatus, appAvailability.cloudUploader);
    updateStatusElement(instagramToolStatus, appAvailability.instagramDownloader);
    updateStatusElement(rewriterToolStatus, appAvailability.rewriter);
    updateStatusElement(textToImageToolStatus, appAvailability.textToImageGenerator);
    
    // Update Pinterest Downloader status
    const pinterestToolStatus = document.getElementById('pinterest-tool-status');
    updateStatusElement(pinterestToolStatus, appAvailability.pinterestDownloader);
    
    // Update Facebook Downloader status
    const facebookToolStatus = document.getElementById('facebook-tool-status');
    updateStatusElement(facebookToolStatus, appAvailability.facebookDownloader);
    
    // Update Video Editor status (always in development)
    const videoEditorStatus = document.getElementById('video-editor-tool-status');
    if (videoEditorStatus) {
        videoEditorStatus.className = 'tool-status development';
        videoEditorStatus.innerHTML = '<i class="fas fa-circle"></i>';
    }
    
    // Update available tools count (including Video Editor in development)
    const availableCount = Object.values(appAvailability).filter(Boolean).length + 1; // +1 for Video Editor
    availableToolsEl.textContent = availableCount;
}

function updateStatusElement(element, isAvailable) {
    if (element) {
        element.className = `action-status ${isAvailable ? 'available' : 'unavailable'}`;
        element.innerHTML = `<i class="fas fa-circle"></i>`;
    }
}

// App launching
function setupEventListeners() {
    // Initialize navigation first
    initNavigation();
    
    // Login functionality is already initialized in initApp()
    
    // Remove existing global click listeners to prevent duplicates
    const existingHandler = document._globalClickHandler;
    if (existingHandler) {
        document.removeEventListener('click', existingHandler);
    }
    
    // Action cards and tool cards
    const globalClickHandler = async (e) => {
        const action = e.target.closest('[data-action]')?.dataset.action;
        if (action) {
            await handleAction(action, e.target.closest('[data-action]'));
        }
    };
    
    // Store reference for future removal
    document._globalClickHandler = globalClickHandler;
    document.addEventListener('click', globalClickHandler);
}

async function handleAction(action, element) {
    console.log('🚀 DEBUG: handleAction called with action:', action);
    switch (action) {
        case 'launch-cloud-uploader':
            console.log('🚀 DEBUG: Launching cloud uploader');
            await launchApp('cloud-uploader', 'Cloud Uploader');
            break;
        case 'launch-instagram-downloader':
            console.log('🚀 DEBUG: Launching Instagram Downloader');
            await launchApp('instagram-downloader', 'Instagram Downloader');
            break;
        case 'launch-rewriter':
            console.log('🚀 DEBUG: Launching rewriter');
            await launchApp('rewriter', 'KaDeDe ReWriter');
            break;
        case 'launch-video-editor':
            console.log('🚀 DEBUG: Launching video editor');
            await launchVideoEditor();
            break;
        case 'launch-text-to-image-generator':
            console.log('🚀 DEBUG: Launching text to image generator');
            await launchTextToImageGenerator();
            break;
        case 'launch-pinterest-downloader':
            console.log('🚀 DEBUG: Launching Pinterest Downloader');
            await launchApp('pinterest-downloader', 'Pinterest Downloader');
            break;
        case 'launch-facebook-downloader':
            console.log('🚀 DEBUG: Launching Facebook Downloader');
            await launchApp('facebook-downloader', 'Facebook Downloader');
            break;

        case 'open-folder': {
          const path = element.dataset.path;
            if (path) {
                // You can implement folder opening functionality here
                UIComponents.showNotification(`Opening ${path} folder...`, 'info');
            }
            break;
        }
        default:
            console.log('🚀 DEBUG: Unknown action:', action);
            break;
    }
}



// Track launching state to prevent multiple launches
let isLaunching = false;

async function launchApp(appKey, appName) {
    console.log('🎯 DEBUG: launchApp called with appKey:', appKey, 'appName:', appName);
    
    // Prevent multiple launches at the same time
    if (isLaunching) {
        console.log('🎯 DEBUG: Already launching, preventing multiple launches');
        UIComponents.showNotification(`${appName} is already being opened...`, 'warning');
        return;
    }
    
    // Check if user is logged in
    if (!currentUser) {
        console.log('🎯 DEBUG: User not logged in, showing login modal');
        UIComponents.showNotification('Please login to use this feature!', 'error');
        showLoginModal();
        return;
    }
    
    console.log('🎯 DEBUG: User is logged in, proceeding with launch');
    
    // Convert kebab-case to camelCase to match appAvailability keys
    const normalizedKey = appKey.replace(/-([a-z])/g, (match, letter) => letter.toUpperCase());
    
    // Check permission based on app key
    const permissionMap = {
        'cloud-uploader': 'cloud_uploader',
        'instagram-downloader': 'instagram_downloader',
        'rewriter': 'rewriter',
        'pinterest-downloader': 'pinterest_downloader',
        'facebook-downloader': 'facebook_downloader'
    };
    
    const requiredPermission = permissionMap[appKey];
    if (requiredPermission && !hasPermission(requiredPermission)) {
        UIComponents.showNotification(`You don't have permission to use ${appName}!`, 'error');
        return;
    }
    
    // Refresh app availability status before launching
    console.log(`Checking availability for ${appName} (${normalizedKey})...`);
    await checkAppAvailability();
    
    if (!appAvailability[normalizedKey]) {
        console.error(`${appName} is not available. Current availability:`, appAvailability);
        UIComponents.showNotification(`${appName} is not available!`, 'error');
        return;
    }
    
    try {
        isLaunching = true;
        UIComponents.showNotification(`Opening ${appName}...`, 'info');
        
        // Launch the app via main process and load UI
        if (appKey === 'cloud-uploader') {
            await window.electronAPI.launchCloudUploader();
            
            // Load Cloud Uploader UI
            const uiResult = await window.electronAPI.getModuleUI('cloud-uploader');
            if (uiResult.success) {
                await loadModuleIntoSection('cloud-uploader', uiResult.content);
            } else {
                throw new Error('Failed to load Cloud Uploader UI: ' + uiResult.error);
            }
        } else if (appKey === 'instagram-downloader') {
            console.log('🎯 DEBUG: Processing Instagram Downloader launch');
            // Launch Instagram Downloader and load its UI
            console.log('🎯 DEBUG: Calling launchInstagramDownloader()');
            await window.electronAPI.launchInstagramDownloader();
            
            // Load Instagram Downloader UI
            console.log('🎯 DEBUG: Getting module UI for instagram-downloader');
            const uiResult = await window.electronAPI.getModuleUI('instagram-downloader');
            console.log('🎯 DEBUG: getModuleUI result:', uiResult);
            if (uiResult.success) {
                console.log('🎯 DEBUG: Loading module into section with name: instagram-downloader');
                await loadModuleIntoSection('instagram-downloader', uiResult.content);
                console.log('🎯 DEBUG: Module loaded into section successfully');
            } else {
                console.error('🎯 DEBUG: Failed to get module UI:', uiResult.error);
                throw new Error(`Failed to load Instagram Downloader UI: ${uiResult.error}`);
            }
        } else if (appKey === 'rewriter') {
            await window.electronAPI.launchRewriter();
            
            // Load KaDeDe ReWriter UI
            const uiResult = await window.electronAPI.getModuleUI('kadede-rewriter');
            if (uiResult.success) {
                await loadModuleIntoSection('KaDeDe ReWriter', uiResult.content);
            } else {
                throw new Error(`Failed to load KaDeDe ReWriter UI: ${uiResult.error}`);
            }
        } else if (appKey === 'pinterest-downloader') {
            console.log('🎯 DEBUG: Processing Pinterest Downloader launch');
            // Load Pinterest Downloader UI
            console.log('🎯 DEBUG: Getting module UI for pinterest-downloader');
            const uiResult = await window.electronAPI.getModuleUI('pinterest-downloader');
            console.log('🎯 DEBUG: getModuleUI result:', uiResult);
            if (uiResult.success) {
                console.log('🎯 DEBUG: Loading module into section with name: pinterest-downloader');
                await loadModuleIntoSection('pinterest-downloader', uiResult.content);
                console.log('🎯 DEBUG: Module loaded into section successfully');
            } else {
                console.error('🎯 DEBUG: Failed to get module UI:', uiResult.error);
                throw new Error(`Failed to load Pinterest Downloader UI: ${uiResult.error}`);
            }
        } else if (appKey === 'facebook-downloader') {
            console.log('🎯 DEBUG: Processing Facebook Downloader launch');
            // Load Facebook Downloader UI
            console.log('🎯 DEBUG: Getting module UI for facebook-downloader');
            const uiResult = await window.electronAPI.getModuleUI('facebook-downloader');
            console.log('🎯 DEBUG: getModuleUI result:', uiResult);
            if (uiResult.success) {
                console.log('🎯 DEBUG: Loading module into section with name: facebook-downloader');
                await loadModuleIntoSection('facebook-downloader', uiResult.content);
                console.log('🎯 DEBUG: Module loaded into section successfully');
            } else {
                console.error('🎯 DEBUG: Failed to get module UI:', uiResult.error);
                throw new Error(`Failed to load Facebook Downloader UI: ${uiResult.error}`);
            }
        } else {
            console.error(`Unknown appKey: ${appKey}`);
            UIComponents.showNotification(`Failed to launch ${appName}: Unknown app type.`, 'error');
        }
        
        // Update running status
        runningApps[appKey] = true;
        updateRunningStatus();
        
        UIComponents.showNotification(`${appName} opened successfully!`, 'success');
        launchedToday++;
        updateStats();
    } catch (error) {
        UIComponents.showNotification(`Error launching ${appName}: ${error.message}`, 'error');
    } finally {
        isLaunching = false;
    }
}

// Video Editor launch function
async function launchVideoEditor() {
    // Check if user is logged in
    if (!currentUser) {
        UIComponents.showNotification('Please login to use this feature!', 'error');
        showLoginModal();
        return;
    }
    
    // Check permission for video editor
    if (!hasPermission('video_editor')) {
        UIComponents.showNotification('You don\'t have permission to use Video Editor!', 'error');
        return;
    }
    
    try {
        // Load Video Editor UI using electronAPI
        const uiContent = await window.electronAPI.readFile('modules/video-editor/ui.html');
        
        // Load Video Editor into section like Instagram Downloader
        await loadModuleIntoSection('Video Editor', uiContent);
        
        UIComponents.showNotification('Video Editor launched successfully!', 'success');
        
        // Update stats
        launchedToday++;
        updateStats();
    } catch (error) {
        console.error('Error launching Video Editor:', error);
        UIComponents.showNotification('Failed to launch Video Editor. Please try again.', 'error');
    }
}

// Text to Image Generator launch function
async function launchTextToImageGenerator() {
    // Check if user is logged in
    if (!currentUser) {
        UIComponents.showNotification('Please login to use this feature!', 'error');
        showLoginModal();
        return;
    }
    
    // Check permission for text to image generator
    if (!hasPermission('text_to_image_generator')) {
        UIComponents.showNotification('You don\'t have permission to use Text to Image Generator!', 'error');
        return;
    }
    
    try {
        // Load Text to Image Generator UI using electronAPI
        const uiContent = await window.electronAPI.readFile('modules/text-to-image-generator/ui.html');
        
        // Load Text to Image Generator into section
        await loadModuleIntoSection('Text to Image Generator', uiContent);
        
        UIComponents.showNotification('Text to Image Generator launched successfully!', 'success');
        
        // Update stats
        launchedToday++;
        updateStats();
    } catch (error) {
        console.error('Error launching Text to Image Generator:', error);
        UIComponents.showNotification('Failed to launch Text to Image Generator. Please try again.', 'error');
    }
}

// Settings - moved to initSettings function to avoid duplicate event listeners

// Notifications
function showNotification(message, type = 'info') {
    const notificationIcon = notification.querySelector('.notification-icon');
    const notificationMessage = notification.querySelector('.notification-message');
    
    // Set icon based on type
    let iconClass = 'fas fa-info-circle';
    switch (type) {
        case 'success':
            iconClass = 'fas fa-check-circle';
            break;
        case 'error':
            iconClass = 'fas fa-exclamation-circle';
            break;
        case 'warning':
            iconClass = 'fas fa-exclamation-triangle';
            break;
    }
    
    notificationIcon.className = `notification-icon ${iconClass}`;
    notificationMessage.textContent = message;
    
    // Set notification type class
    notification.className = `notification ${type}`;
    
    // Show notification
    notification.classList.add('show');
    
    // Hide after 3 seconds
    setTimeout(() => {
        notification.classList.remove('show');
    }, 3000);
}

// Update stats
function updateStats() {
    launchedTodayEl.textContent = launchedToday;
    lastUsedEl.textContent = new Date().toLocaleTimeString();
}

// Update UI on load
function updateUI() {
    updateUserUI();
    updateStats();
}

// Application Settings Implementation
async function initializeApplicationSettings() {
    try {
        // Load current settings
        const result = await window.electronAPI.getAppSettings();
        if (result.success) {
            const settings = result.settings;
            
            // Update UI with current settings
            const autoLaunchCheck = document.getElementById('auto-launch');
            const minimizeTrayCheck = document.getElementById('minimize-tray');
            const themeSelect = document.getElementById('theme');
            
            if (autoLaunchCheck) {
                autoLaunchCheck.checked = settings.autoLaunch;
            }
            if (minimizeTrayCheck) {
                minimizeTrayCheck.checked = settings.minimizeToTray;
            }
            if (themeSelect) {
                themeSelect.value = settings.theme;
                applyTheme(settings.theme);
            }
        }
    } catch (error) {
        console.error('Failed to load application settings:', error);
        UIComponents.showNotification('Failed to load application settings', 'error');
    }
}

// Theme handling
const themeSelect = document.getElementById('theme');
if (themeSelect) {
    themeSelect.addEventListener('change', async (e) => {
        const theme = e.target.value;
        try {
            const result = await window.electronAPI.saveAppSettings({ theme });
            if (result.success) {
                applyTheme(theme);
                UIComponents.showNotification(`Theme changed to ${theme}`, 'success');
            } else {
                UIComponents.showNotification('Failed to save theme setting', 'error');
            }
        } catch (error) {
            console.error('Failed to save theme setting:', error);
            UIComponents.showNotification('Failed to save theme setting', 'error');
        }
    });
}

// Auto-launch and minimize to tray checkboxes
const autoLaunchCheck = document.getElementById('auto-launch');
const minimizeTrayCheck = document.getElementById('minimize-tray');

if (autoLaunchCheck) {
    autoLaunchCheck.addEventListener('change', async (e) => {
        const enabled = e.target.checked;
        try {
            const result = await window.electronAPI.saveAppSettings({ autoLaunch: enabled });
            if (result.success) {
                UIComponents.showNotification(`Auto-launch ${enabled ? 'enabled' : 'disabled'}`, 'success');
            } else {
                UIComponents.showNotification('Failed to save auto-launch setting', 'error');
                // Revert checkbox state
                e.target.checked = !enabled;
            }
        } catch (error) {
            console.error('Failed to save auto-launch setting:', error);
            UIComponents.showNotification('Failed to save auto-launch setting', 'error');
            // Revert checkbox state
            e.target.checked = !enabled;
        }
    });
}

if (minimizeTrayCheck) {
    minimizeTrayCheck.addEventListener('change', async (e) => {
        const enabled = e.target.checked;
        try {
            const result = await window.electronAPI.saveAppSettings({ minimizeToTray: enabled });
            if (result.success) {
                UIComponents.showNotification(`Minimize to tray ${enabled ? 'enabled' : 'disabled'}`, 'success');
            } else {
                UIComponents.showNotification('Failed to save minimize to tray setting', 'error');
                // Revert checkbox state
                e.target.checked = !enabled;
            }
        } catch (error) {
            console.error('Failed to save minimize to tray setting:', error);
            UIComponents.showNotification('Failed to save minimize to tray setting', 'error');
            // Revert checkbox state
            e.target.checked = !enabled;
        }
    });
}

// Theme application function
function applyTheme(theme) {
    const body = document.body;
    
    // Remove existing theme classes
    body.classList.remove('theme-light', 'theme-dark', 'theme-auto');
    
    // Apply new theme
    if (theme === 'light') {
        body.classList.add('theme-light');
    } else if (theme === 'dark') {
        body.classList.add('theme-dark');
    } else if (theme === 'auto') {
        body.classList.add('theme-auto');
        // Check system preference
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        if (prefersDark) {
            body.classList.add('theme-dark');
        } else {
            body.classList.add('theme-light');
        }
    }
    
    // Comprehensive UI refresh after theme change
    refreshUIAfterThemeChange();
}

// Function to refresh UI components after theme change
function refreshUIAfterThemeChange() {
    // Ensure login button visibility
    ensureLoginButtonVisibility();
    
    // Ensure login submit button visibility
    ensureLoginSubmitButtonVisibility();
    
    // Force refresh permission UI if user is logged in
    if (currentUser) {
        forceRefreshPermissionUI();
    }
    
    // Refresh navigation state
    refreshNavigationState();
    
    // Update launcher buttons
    updateLauncherButtons();
    
    // Update app status UI
    updateAppStatusUI();
    
    // Force reload CSS to ensure theme variables are applied
    setTimeout(() => {
        forceReloadCSS();
    }, 100);
    
    // Trigger a custom event for modules to handle theme changes
    const themeChangeEvent = new CustomEvent('themeChanged', {
        detail: { theme: document.body.className.match(/theme-\w+/)?.[0] || 'theme-light' }
    });
    document.dispatchEvent(themeChangeEvent);
    
    console.log('UI refreshed after theme change');
}

// User Preferences Implementation
async function initializeUserPreferences() {
    try {
        // Load current preferences
        const result = await window.electronAPI.getUserPreferences();
        if (result.success) {
            const preferences = result.preferences;
            
            // Update UI with current preferences
            const usernameInput = document.getElementById('pref-username');
            const emailInput = document.getElementById('pref-email');
            const notificationsCheck = document.getElementById('pref-notifications');
            const languageSelect = document.getElementById('pref-language');
            
            if (usernameInput) {
                usernameInput.value = preferences.username || '';
            }
            if (emailInput) {
                emailInput.value = preferences.email || '';
            }
            if (notificationsCheck) {
                notificationsCheck.checked = preferences.notifications !== false;
            }
            if (languageSelect) {
                languageSelect.value = preferences.language || 'en';
            }
        }
    } catch (error) {
        console.error('Failed to load user preferences:', error);
        UIComponents.showNotification('Failed to load user preferences', 'error');
    }
}

// User Preferences Event Listeners
function setupUserPreferencesListeners() {
    const usernameInput = document.getElementById('pref-username');
    const emailInput = document.getElementById('pref-email');
    const notificationsCheck = document.getElementById('pref-notifications');
    const languageSelect = document.getElementById('pref-language');
    
    // Username input
    if (usernameInput) {
        usernameInput.addEventListener('blur', async (e) => {
            const username = e.target.value.trim();
            if (username) {
                try {
                    const result = await window.electronAPI.saveUserPreferences({ username });
                    if (result.success) {
                        UIComponents.showNotification('Username updated', 'success');
                    } else {
                        UIComponents.showNotification('Failed to save username', 'error');
                    }
                } catch (error) {
                    console.error('Failed to save username:', error);
                    UIComponents.showNotification('Failed to save username', 'error');
                }
            }
        });
    }
    
    // Email input
    if (emailInput) {
        emailInput.addEventListener('blur', async (e) => {
            const email = e.target.value.trim();
            if (email) {
                // Basic email validation
                const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
                if (!emailRegex.test(email)) {
                    UIComponents.showNotification('Please enter a valid email address', 'error');
                    return;
                }
                
                try {
                    const result = await window.electronAPI.saveUserPreferences({ email });
                    if (result.success) {
                        UIComponents.showNotification('Email updated', 'success');
                    } else {
                        UIComponents.showNotification('Failed to save email', 'error');
                    }
                } catch (error) {
                    console.error('Failed to save email:', error);
                    UIComponents.showNotification('Failed to save email', 'error');
                }
            }
        });
    }
    
    // Notifications checkbox
    if (notificationsCheck) {
        notificationsCheck.addEventListener('change', async (e) => {
            const enabled = e.target.checked;
            try {
                const result = await window.electronAPI.saveUserPreferences({ notifications: enabled });
                if (result.success) {
                    UIComponents.showNotification(`Notifications ${enabled ? 'enabled' : 'disabled'}`, 'success');
                } else {
                    UIComponents.showNotification('Failed to save notification setting', 'error');
                    // Revert checkbox state
                    e.target.checked = !enabled;
                }
            } catch (error) {
                console.error('Failed to save notification setting:', error);
                UIComponents.showNotification('Failed to save notification setting', 'error');
                // Revert checkbox state
                e.target.checked = !enabled;
            }
        });
    }
    
    // Language select
    if (languageSelect) {
        languageSelect.addEventListener('change', async (e) => {
            const language = e.target.value;
            try {
                const result = await window.electronAPI.saveUserPreferences({ language });
                if (result.success) {
                    UIComponents.showNotification(`Language changed to ${language}`, 'success');
                } else {
                    UIComponents.showNotification('Failed to save language setting', 'error');
                }
            } catch (error) {
                console.error('Failed to save language setting:', error);
                UIComponents.showNotification('Failed to save language setting', 'error');
            }
        });
    }
}

// Update System Implementation
let updateState = {
    checking: false,
    available: false,
    downloading: false,
    downloaded: false,
    error: null,
    progress: 0
};

let updateListenersSetup = false;

async function initializeUpdateSystem() {
    try {
        // Load current version
        const versionResult = await window.electronAPI.getAppVersion();
        if (versionResult.success) {
            const versionElement = document.getElementById('current-version');
            if (versionElement) {
                versionElement.textContent = versionResult.version;
            }
        }
        
        // Setup update event listeners
        setupUpdateEventListeners();
        
        // Setup UI event listeners
        setupUpdateUIListeners();
        
    } catch (error) {
        console.error('Failed to initialize update system:', error);
        UIComponents.showNotification('Failed to initialize update system', 'error');
    }
}

function setupUpdateEventListeners() {
    // Prevent duplicate listeners
    if (updateListenersSetup) {
        console.log('Update event listeners already setup, skipping...');
        return;
    }

    // Remove any existing listeners first
    if (window.electronAPI && window.electronAPI.removeUpdateListeners) {
        window.electronAPI.removeUpdateListeners();
    }

    // Update checking
    window.electronAPI.onUpdateChecking(() => {
        updateState.checking = true;
        updateState.error = null;
        updateUpdateUI();
        showUpdateStatus('Checking for updates...', 'checking');
    });
    
    // Update available
    window.electronAPI.onUpdateAvailable((event, info) => {
        updateState.checking = false;
        updateState.available = true;
        updateState.updateInfo = info;
        updateUpdateUI();
        showUpdateStatus(`New version ${info.version} is available!`, 'available');
        UIComponents.showNotification(`Update available: v${info.version}`, 'success');
    });
    
    // Update not available
    window.electronAPI.onUpdateNotAvailable(() => {
        updateState.checking = false;
        updateState.available = false;
        updateUpdateUI();
        showUpdateStatus('You are using the latest version.', 'success');
        UIComponents.showNotification('You are using the latest version', 'info');
    });
    
    // Update error
    window.electronAPI.onUpdateError((event, error) => {
        updateState.checking = false;
        updateState.downloading = false;
        updateState.error = error;
        updateUpdateUI();
        showUpdateStatus(`Update error: ${error}`, 'error');
        UIComponents.showNotification(`Update error: ${error}`, 'error');
    });
    
    // Download progress
    window.electronAPI.onUpdateDownloadProgress((event, progress) => {
        updateState.progress = progress.percent;
        updateUpdateUI();
        showDownloadProgress(progress);
    });
    
    // Update downloaded
    window.electronAPI.onUpdateDownloaded((event, info) => {
        updateState.downloading = false;
        updateState.downloaded = true;
        updateState.progress = 100;
        updateUpdateUI();
        showUpdateStatus(`Update v${info.version} downloaded successfully!`, 'success');
        UIComponents.showNotification('Update downloaded! Ready to install.', 'success');
    });

    // Mark listeners as setup
    updateListenersSetup = true;
    console.log('Update event listeners setup completed');
}

function setupUpdateUIListeners() {
    const checkBtn = document.getElementById('check-updates-btn');
    const downloadBtn = document.getElementById('download-update-btn');
    const installBtn = document.getElementById('install-update-btn');
    const cancelBtn = document.getElementById('cancel-update-btn');
    
    if (checkBtn) {
        checkBtn.addEventListener('click', async () => {
            try {
                await window.electronAPI.checkForUpdates();
            } catch (error) {
                console.error('Error checking for updates:', error);
                UIComponents.showNotification('Failed to check for updates', 'error');
            }
        });
    }
    
    if (downloadBtn) {
        downloadBtn.addEventListener('click', async () => {
            try {
                updateState.downloading = true;
                updateState.progress = 0;
                updateUpdateUI();
                showUpdateStatus('Starting download...', 'downloading');
                await window.electronAPI.downloadUpdate();
            } catch (error) {
                console.error('Error downloading update:', error);
                updateState.downloading = false;
                updateUpdateUI();
                UIComponents.showNotification('Failed to download update', 'error');
            }
        });
    }
    
    if (installBtn) {
        installBtn.addEventListener('click', async () => {
            try {
                const confirmed = confirm('The application will restart to install the update. Continue?');
                if (confirmed) {
                    await window.electronAPI.installUpdate();
                }
            } catch (error) {
                console.error('Error installing update:', error);
                UIComponents.showNotification('Failed to install update', 'error');
            }
        });
    }
    
    if (cancelBtn) {
        cancelBtn.addEventListener('click', async () => {
            try {
                await window.electronAPI.cancelUpdate();
                updateState.downloading = false;
                updateState.available = false;
                updateState.downloaded = false;
                updateState.progress = 0;
                updateUpdateUI();
                hideUpdateStatus();
                UIComponents.showNotification('Update cancelled', 'info');
            } catch (error) {
                console.error('Error cancelling update:', error);
                UIComponents.showNotification('Failed to cancel update', 'error');
            }
        });
    }
}

function updateUpdateUI() {
    const checkBtn = document.getElementById('check-updates-btn');
    const downloadBtn = document.getElementById('download-update-btn');
    const installBtn = document.getElementById('install-update-btn');
    const cancelBtn = document.getElementById('cancel-update-btn');
    
    if (!checkBtn || !downloadBtn || !installBtn || !cancelBtn) return;
    
    // Reset all buttons
    checkBtn.style.display = 'inline-flex';
    downloadBtn.style.display = 'none';
    installBtn.style.display = 'none';
    cancelBtn.style.display = 'none';
    
    // Update button states based on current state
    if (updateState.checking) {
        checkBtn.disabled = true;
        checkBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Checking...';
    } else if (updateState.downloading) {
        checkBtn.style.display = 'none';
        downloadBtn.style.display = 'inline-flex';
        downloadBtn.disabled = true;
        downloadBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Downloading...';
        cancelBtn.style.display = 'inline-flex';
    } else if (updateState.downloaded) {
        checkBtn.style.display = 'none';
        installBtn.style.display = 'inline-flex';
        cancelBtn.style.display = 'inline-flex';
    } else if (updateState.available) {
        checkBtn.style.display = 'none';
        downloadBtn.style.display = 'inline-flex';
        downloadBtn.disabled = false;
        downloadBtn.innerHTML = '<i class="fas fa-download"></i> Download Update';
        cancelBtn.style.display = 'inline-flex';
    } else {
        checkBtn.disabled = false;
        checkBtn.innerHTML = '<i class="fas fa-search"></i> Check for Updates';
    }
}

function showUpdateStatus(message, type = 'info') {
    const statusElement = document.getElementById('update-status');
    const messageElement = statusElement?.querySelector('.status-message');
    
    if (statusElement && messageElement) {
        messageElement.textContent = message;
        statusElement.className = `update-status ${type}`;
        statusElement.style.display = 'block';
    }
}

function hideUpdateStatus() {
    const statusElement = document.getElementById('update-status');
    const progressContainer = statusElement?.querySelector('.progress-container');
    
    if (statusElement) {
        statusElement.style.display = 'none';
    }
    
    if (progressContainer) {
        progressContainer.style.display = 'none';
    }
}

function showDownloadProgress(progress) {
    const statusElement = document.getElementById('update-status');
    const progressContainer = statusElement?.querySelector('.progress-container');
    const progressFill = statusElement?.querySelector('.progress-fill');
    const progressText = statusElement?.querySelector('.progress-text');
    
    if (progressContainer && progressFill && progressText) {
        progressContainer.style.display = 'block';
        
        const percent = Math.round(progress.percent || 0);
        progressFill.style.width = `${percent}%`;
        progressText.textContent = `${percent}% (${formatBytes(progress.transferred || 0)} / ${formatBytes(progress.total || 0)})`;
        
        showUpdateStatus(`Downloading update... ${percent}%`, 'downloading');
    }
}

function formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// User Management
let currentPage = 1;
const usersPerPage = 10;

// Check Firebase availability and initialize
async function initializeFirebase() {
    try {
        isFirebaseAvailable = await window.electronAPI.checkFirebaseAvailability();
        if (isFirebaseAvailable) {
            console.log('Firebase is available and connected');
        } else {
            console.log('Firebase is not available, using local storage');
            initSampleUsers();
        }
    } catch (error) {
        console.error('Error checking Firebase availability:', error);
        isFirebaseAvailable = false;
        initSampleUsers();
    }
    
    // Always ensure we have sample users as fallback
    // This ensures users array is populated even if Firebase is available
    // but fails to load data later
    if (users.length === 0) {
        initSampleUsers();
    }
}

function initUserManagement() {
    // Add User Panel
    const addUserBtn = document.getElementById('add-user-btn');
    const addUserPanel = document.getElementById('add-user-panel');
    const addUserOverlay = document.getElementById('add-user-overlay');
    const closeAddUserPanel = document.getElementById('close-add-user-panel');
    const cancelAddUser = document.getElementById('cancel-add-user');
    const addUserForm = document.getElementById('add-user-form');

    // Edit User Panel
    const editUserPanel = document.getElementById('edit-user-panel');
    const editUserOverlay = document.getElementById('edit-user-overlay');
    const closeEditUserPanel = document.getElementById('close-edit-user-panel');
    const cancelEditUser = document.getElementById('cancel-edit-user');
    const editUserForm = document.getElementById('edit-user-form');

    // Export Users
    const exportUsersBtn = document.getElementById('export-users-btn');

    // Batch Import
    const batchImportBtn = document.getElementById('batch-import-btn');
    const batchImportModal = document.getElementById('batch-import-modal');
    const closeBatchImportModal = document.getElementById('close-batch-import-modal');
    const cancelBatchImport = document.getElementById('cancel-batch-import');
    const csvFileInput = document.getElementById('csv-file-input');
    const fileUploadArea = document.getElementById('file-upload-area');
    const processImportBtn = document.getElementById('process-import');
    const downloadTemplateBtn = document.getElementById('download-template');

    // Search and Filter
    const userSearch = document.getElementById('user-search');
    const roleFilter = document.getElementById('role-filter');
    const statusFilter = document.getElementById('status-filter');

    // Pagination
    const prevPageBtn = document.getElementById('prev-page');
    const nextPageBtn = document.getElementById('next-page');

    // Event Listeners
    addUserBtn?.addEventListener('click', () => openAddUserPanel());
    closeAddUserPanel?.addEventListener('click', () => closePanel(addUserPanel));
    addUserOverlay?.addEventListener('click', () => closePanel(addUserPanel));
    cancelAddUser?.addEventListener('click', () => closePanel(addUserPanel));
    addUserForm?.addEventListener('submit', handleAddUser);

    closeEditUserPanel?.addEventListener('click', () => closePanel(editUserPanel));
    editUserOverlay?.addEventListener('click', () => closePanel(editUserPanel));
    cancelEditUser?.addEventListener('click', () => closePanel(editUserPanel));
    editUserForm?.addEventListener('submit', handleEditUser);
    
    // Reset Device Binding event listener
    const resetDeviceBindingBtn = document.getElementById('reset-device-binding');
    resetDeviceBindingBtn?.addEventListener('click', handleResetDeviceBinding);

    exportUsersBtn?.addEventListener('click', exportUsers);

    // Batch Import event listeners
    batchImportBtn?.addEventListener('click', () => openBatchImportModal());
    closeBatchImportModal?.addEventListener('click', () => closeModal(batchImportModal));
    cancelBatchImport?.addEventListener('click', () => closeModal(batchImportModal));
    downloadTemplateBtn?.addEventListener('click', downloadCSVTemplate);
    processImportBtn?.addEventListener('click', processCSVImport);
    
    // File upload events
    fileUploadArea?.addEventListener('click', () => {
        if (csvFileInput) {
            csvFileInput.click();
        }
    });
    fileUploadArea?.addEventListener('dragover', handleDragOver);
    fileUploadArea?.addEventListener('drop', handleFileDrop);
    csvFileInput?.addEventListener('change', handleFileSelect);

    userSearch?.addEventListener('input', filterUsers);
    roleFilter?.addEventListener('change', filterUsers);
    statusFilter?.addEventListener('change', filterUsers);

    // Pagination event listeners
    prevPageBtn?.addEventListener('click', () => {
        if (currentPage > 1) {
            currentPage--;
            loadUserData();
        }
    });

    nextPageBtn?.addEventListener('click', () => {
        const totalPages = Math.ceil(getFilteredUsers().length / usersPerPage);
        if (currentPage < totalPages) {
            currentPage++;
            loadUserData();
        }
    });

    // Bulk Actions Event Listeners
    const selectAllUsersCheckbox = document.getElementById('select-all-users');
    const applyBulkRoleBtn = document.getElementById('apply-bulk-role');
    const applyBulkStatusBtn = document.getElementById('apply-bulk-status');
    const applyBulkPermissionsBtn = document.getElementById('apply-bulk-permissions');
    const bulkDeleteUsersBtn = document.getElementById('bulk-delete-users');
    const clearSelectionBtn = document.getElementById('clear-selection');
    
    selectAllUsersCheckbox?.addEventListener('change', handleSelectAllUsers);
    applyBulkRoleBtn?.addEventListener('click', handleBulkRoleUpdate);
    applyBulkStatusBtn?.addEventListener('click', handleBulkStatusUpdate);
    applyBulkPermissionsBtn?.addEventListener('click', handleBulkPermissionsUpdate);
    bulkDeleteUsersBtn?.addEventListener('click', handleBulkDeleteUsers);
    clearSelectionBtn?.addEventListener('click', handleClearSelection);
    
    // Bulk Permissions Modal Event Listeners
    const closeBulkPermissionsModal = document.getElementById('close-bulk-permissions-modal');
    const cancelBulkPermissions = document.getElementById('cancel-bulk-permissions');
    const applyBulkPermissionsAction = document.getElementById('apply-bulk-permissions-action');
    
    closeBulkPermissionsModal?.addEventListener('click', () => closeModal(document.getElementById('bulk-permissions-modal')));
    cancelBulkPermissions?.addEventListener('click', () => closeModal(document.getElementById('bulk-permissions-modal')));
    applyBulkPermissionsAction?.addEventListener('click', processBulkPermissionsUpdate);
    
    // Add event listener for bulk permissions select all
    const bulkSelectAllPermissions = document.getElementById('bulk-select-all-permissions');
    bulkSelectAllPermissions?.addEventListener('change', () => {
        const permissionCheckboxes = document.querySelectorAll('#bulk-permissions-modal input[type="checkbox"][value]');
        const isChecked = bulkSelectAllPermissions.checked;
        
        permissionCheckboxes.forEach(checkbox => {
            checkbox.checked = isChecked;
        });
    });
    
    // Add event listeners for individual bulk permission checkboxes
    setTimeout(() => {
        const bulkPermissionCheckboxes = document.querySelectorAll('#bulk-permissions-modal input[type="checkbox"][value]');
        bulkPermissionCheckboxes.forEach(checkbox => {
            checkbox.addEventListener('change', () => updateBulkSelectAllCheckbox());
        });
    }, 100);

    // Initialize with sample data
    initSampleUsers();
}

// Bulk Operations Functions
function handleSelectAllUsers() {
    const selectAllCheckbox = document.getElementById('select-all-users');
    const userCheckboxes = document.querySelectorAll('#user-table-body input[type="checkbox"]');
    
    userCheckboxes.forEach(checkbox => {
        checkbox.checked = selectAllCheckbox.checked;
    });
    
    updateBulkActionsPanel();
}

function updateBulkActionsPanel() {
    const selectedCheckboxes = document.querySelectorAll('#user-table-body input[type="checkbox"]:checked');
    const bulkActionsPanel = document.getElementById('bulk-actions-panel');
    const selectedCountSpan = document.getElementById('selected-count');
    const selectAllCheckbox = document.getElementById('select-all-users');
    const allCheckboxes = document.querySelectorAll('#user-table-body input[type="checkbox"]');
    
    if (selectedCheckboxes.length > 0) {
        bulkActionsPanel.style.display = 'flex';
        selectedCountSpan.textContent = selectedCheckboxes.length;
    } else {
        bulkActionsPanel.style.display = 'none';
    }
    
    // Update select all checkbox state
    if (selectedCheckboxes.length === 0) {
        selectAllCheckbox.checked = false;
        selectAllCheckbox.indeterminate = false;
    } else if (selectedCheckboxes.length === allCheckboxes.length) {
        selectAllCheckbox.checked = true;
        selectAllCheckbox.indeterminate = false;
    } else {
        selectAllCheckbox.checked = false;
        selectAllCheckbox.indeterminate = true;
    }
}

async function handleBulkRoleUpdate() {
    const selectedCheckboxes = document.querySelectorAll('#user-table-body input[type="checkbox"]:checked');
    const bulkRoleSelect = document.getElementById('bulk-role-select');
    const newRole = bulkRoleSelect.value;
    
    if (!newRole) {
        UIComponents.showNotification('Pilih role yang akan diterapkan!', 'warning');
        return;
    }
    
    if (selectedCheckboxes.length === 0) {
        UIComponents.showNotification('Pilih user yang akan diubah rolenya!', 'warning');
        return;
    }
    
    // Confirm action
    const confirmed = confirm(`Apakah Anda yakin ingin mengubah role ${selectedCheckboxes.length} user menjadi '${newRole}'?`);
    if (!confirmed) return;
    
    try {
        const selectedUserIds = Array.from(selectedCheckboxes).map(cb => cb.value);
        let successCount = 0;
        let errorCount = 0;
        
        for (const userId of selectedUserIds) {
            try {
                if (isFirebaseAvailable) {
                    const result = await window.electronAPI.updateUser(userId, { role: newRole });
                    if (result.success) {
                        successCount++;
                    } else {
                        errorCount++;
                    }
                } else {
                    // Update in local array
                    const userIndex = users.findIndex(user => user.id === userId);
                    if (userIndex !== -1) {
                        users[userIndex].role = newRole;
                        successCount++;
                    } else {
                        errorCount++;
                    }
                }
            } catch (error) {
                console.error(`Error updating user ${userId}:`, error);
                errorCount++;
            }
        }
        
        // Show result notification
        if (successCount > 0) {
            UIComponents.showNotification(`Berhasil mengubah role ${successCount} user menjadi '${newRole}'${errorCount > 0 ? `, ${errorCount} gagal` : ''}`, 'success');
        } else {
            UIComponents.showNotification('Gagal mengubah role user', 'error');
        }
        
        // Reload data and clear selection
        await loadUserData();
        updateUserStats();
        handleClearSelection();
        bulkRoleSelect.value = '';
        
    } catch (error) {
        console.error('Error in bulk role update:', error);
        UIComponents.showNotification('Error mengubah role user: ' + error.message, 'error');
    }
}

async function handleBulkStatusUpdate() {
    const selectedCheckboxes = document.querySelectorAll('#user-table-body input[type="checkbox"]:checked');
    const bulkStatusSelect = document.getElementById('bulk-status-select');
    const newStatus = bulkStatusSelect.value;
    
    if (!newStatus) {
        UIComponents.showNotification('Pilih status yang akan diterapkan!', 'warning');
        return;
    }
    
    if (selectedCheckboxes.length === 0) {
        UIComponents.showNotification('Pilih user yang akan diubah statusnya!', 'warning');
        return;
    }
    
    // Confirm action
    const confirmed = confirm(`Apakah Anda yakin ingin mengubah status ${selectedCheckboxes.length} user menjadi '${newStatus}'?`);
    if (!confirmed) return;
    
    try {
        const selectedUserIds = Array.from(selectedCheckboxes).map(cb => cb.value);
        let successCount = 0;
        let errorCount = 0;
        
        for (const userId of selectedUserIds) {
            try {
                const updateData = {
                    status: newStatus,
                    isActive: newStatus === 'active'
                };
                
                if (isFirebaseAvailable) {
                    const result = await window.electronAPI.updateUser(userId, updateData);
                    if (result.success) {
                        successCount++;
                    } else {
                        errorCount++;
                    }
                } else {
                    // Update in local array
                    const userIndex = users.findIndex(user => user.id === userId);
                    if (userIndex !== -1) {
                        users[userIndex].status = newStatus;
                        users[userIndex].isActive = newStatus === 'active';
                        successCount++;
                    } else {
                        errorCount++;
                    }
                }
            } catch (error) {
                console.error(`Error updating user ${userId}:`, error);
                errorCount++;
            }
        }
        
        // Show result notification
        if (successCount > 0) {
            UIComponents.showNotification(`Berhasil mengubah status ${successCount} user menjadi '${newStatus}'${errorCount > 0 ? `, ${errorCount} gagal` : ''}`, 'success');
        } else {
            UIComponents.showNotification('Gagal mengubah status user', 'error');
        }
        
        // Reload data and clear selection
        await loadUserData();
        updateUserStats();
        handleClearSelection();
        bulkStatusSelect.value = '';
        
    } catch (error) {
        console.error('Error in bulk status update:', error);
        UIComponents.showNotification('Error mengubah status user: ' + error.message, 'error');
    }
}

async function handleBulkDeleteUsers() {
    const selectedCheckboxes = document.querySelectorAll('#user-table-body input[type="checkbox"]:checked');
    
    if (selectedCheckboxes.length === 0) {
        UIComponents.showNotification('Pilih user yang akan dihapus!', 'warning');
        return;
    }
    
    // Confirm action
    const confirmed = confirm(`PERINGATAN: Apakah Anda yakin ingin menghapus ${selectedCheckboxes.length} user? Tindakan ini tidak dapat dibatalkan!`);
    if (!confirmed) return;
    
    try {
        const selectedUserIds = Array.from(selectedCheckboxes).map(cb => cb.value);
        let successCount = 0;
        let errorCount = 0;
        
        for (const userId of selectedUserIds) {
            try {
                if (isFirebaseAvailable) {
                    const result = await window.electronAPI.deleteUser(userId);
                    if (result.success) {
                        successCount++;
                    } else {
                        errorCount++;
                    }
                } else {
                    // Delete from local array
                    const userIndex = users.findIndex(user => user.id === userId);
                    if (userIndex !== -1) {
                        users.splice(userIndex, 1);
                        successCount++;
                    } else {
                        errorCount++;
                    }
                }
            } catch (error) {
                console.error(`Error deleting user ${userId}:`, error);
                errorCount++;
            }
        }
        
        // Show result notification
        if (successCount > 0) {
            UIComponents.showNotification(`Berhasil menghapus ${successCount} user${errorCount > 0 ? `, ${errorCount} gagal` : ''}`, 'success');
        } else {
            UIComponents.showNotification('Gagal menghapus user', 'error');
        }
        
        // Reload data and clear selection
        await loadUserData();
        updateUserStats();
        handleClearSelection();
        
    } catch (error) {
        console.error('Error in bulk delete:', error);
        UIComponents.showNotification('Error menghapus user: ' + error.message, 'error');
    }
}

function handleClearSelection() {
    const userCheckboxes = document.querySelectorAll('#user-table-body input[type="checkbox"]');
    const selectAllCheckbox = document.getElementById('select-all-users');
    
    userCheckboxes.forEach(checkbox => {
        checkbox.checked = false;
    });
    
    selectAllCheckbox.checked = false;
    selectAllCheckbox.indeterminate = false;
    
    updateBulkActionsPanel();
}

function handleBulkPermissionsUpdate() {
    const selectedCheckboxes = document.querySelectorAll('#user-table-body input[type="checkbox"]:checked');
    
    if (selectedCheckboxes.length === 0) {
        UIComponents.showNotification('Pilih user yang akan diubah izinnya!', 'warning');
        return;
    }
    
    const bulkPermissionsAction = document.getElementById('bulk-permissions-action');
    const selectedAction = bulkPermissionsAction.value;
    
    if (!selectedAction) {
        UIComponents.showNotification('Pilih aksi untuk izin!', 'warning');
        return;
    }
    
    // Show bulk permissions modal
    const modal = document.getElementById('bulk-permissions-modal');
    const actionInfo = document.getElementById('bulk-permissions-action-info');
    const countInfo = document.getElementById('bulk-permissions-count-info');
    
    // Update modal info
    let actionText = '';
    switch(selectedAction) {
        case 'add':
            actionText = 'Menambahkan izin ke';
            break;
        case 'remove':
            actionText = 'Menghapus izin dari';
            break;
        case 'replace':
            actionText = 'Mengganti semua izin untuk';
            break;
    }
    
    actionInfo.textContent = actionText;
    countInfo.textContent = `${selectedCheckboxes.length} user terpilih`;
    
    // Reset permission checkboxes
    const permissionCheckboxes = document.querySelectorAll('#bulk-permissions-modal input[type="checkbox"][value]');
    permissionCheckboxes.forEach(checkbox => {
        checkbox.checked = false;
    });
    
    const selectAllPermissions = document.getElementById('bulk-select-all-permissions');
    if (selectAllPermissions) {
        selectAllPermissions.checked = false;
        selectAllPermissions.indeterminate = false;
    }
    
    modal.style.display = 'block';
}

async function processBulkPermissionsUpdate() {
    const selectedCheckboxes = document.querySelectorAll('#user-table-body input[type="checkbox"]:checked');
    const bulkPermissionsAction = document.getElementById('bulk-permissions-action');
    const selectedAction = bulkPermissionsAction.value;
    
    // Get selected permissions
    const permissionCheckboxes = document.querySelectorAll('#bulk-permissions-modal input[type="checkbox"][value]:checked');
    const selectedPermissions = Array.from(permissionCheckboxes).map(cb => cb.value);
    
    if (selectedPermissions.length === 0) {
        UIComponents.showNotification('Pilih minimal satu izin!', 'warning');
        return;
    }
    
    try {
        const selectedUserIds = Array.from(selectedCheckboxes).map(cb => cb.value);
        let successCount = 0;
        let errorCount = 0;
        
        for (const userId of selectedUserIds) {
            try {
                let user;
                if (isFirebaseAvailable) {
                    const result = await window.electronAPI.getUser(userId);
                    if (result.success) {
                        user = result.user;
                    } else {
                        errorCount++;
                        continue;
                    }
                } else {
                    user = users.find(u => u.id === userId);
                    if (!user) {
                        errorCount++;
                        continue;
                    }
                }
                
                let newPermissions = [...(user.permissions || [])];
                
                switch(selectedAction) {
                    case 'add':
                        selectedPermissions.forEach(permission => {
                            if (!newPermissions.includes(permission)) {
                                newPermissions.push(permission);
                            }
                        });
                        break;
                    case 'remove':
                        newPermissions = newPermissions.filter(permission => 
                            !selectedPermissions.includes(permission)
                        );
                        break;
                    case 'replace':
                        newPermissions = [...selectedPermissions];
                        break;
                }
                
                const updatedUser = {
                    ...user,
                    permissions: newPermissions
                };
                
                if (isFirebaseAvailable) {
                    const result = await window.electronAPI.updateUser(userId, updatedUser);
                    if (result.success) {
                        successCount++;
                    } else {
                        errorCount++;
                    }
                } else {
                    const userIndex = users.findIndex(u => u.id === userId);
                    if (userIndex !== -1) {
                        users[userIndex] = updatedUser;
                        successCount++;
                    } else {
                        errorCount++;
                    }
                }
                
            } catch (error) {
                console.error(`Error updating permissions for user ${userId}:`, error);
                errorCount++;
            }
        }
        
        // Show result notification
        if (successCount > 0) {
            UIComponents.showNotification(`Berhasil mengubah izin ${successCount} user${errorCount > 0 ? `, ${errorCount} gagal` : ''}`, 'success');
        } else {
            UIComponents.showNotification('Gagal mengubah izin user', 'error');
        }
        
        // Close modal and reload data
        closeModal(document.getElementById('bulk-permissions-modal'));
        await loadUserData();
        updateUserStats();
        
    } catch (error) {
        console.error('Error in bulk permissions update:', error);
        UIComponents.showNotification('Error mengubah izin: ' + error.message, 'error');
    }
}

function initSampleUsers() {
    users = [
        {
            id: "1",
            email: 'admin@kadede.com',
            password: 'admin123',
            fullName: 'Administrator',
            batch: 'Admin',
            role: 'admin',
            deviceId: 'DEV-001-ADMIN',
            status: 'active',
            permissions: ['cloud_uploader', 'instagram_downloader', 'rewriter', 'video_editor', 'image_editor', 'pinterest_downloader', 'facebook_downloader', 'user_management', 'application_settings', 'user_preferences', 'export_data', 'import_users', 'view_logs', 'my_tools'],
            lastLogin: new Date().toISOString(),
            sessionId: null, // No active session initially
            ipAddress: '192.168.1.100',
            createdDate: new Date('2024-01-01').toISOString(),
            isActive: true,
            deviceFingerprint: null,
            registeredDeviceFingerprint: null,
            sessionStartTime: null
        },
        {
            id: "2",
            email: 'user@example.com',
            password: 'user123',
            fullName: 'John Doe',
            batch: 'Batch 2024',
            role: 'user',
            deviceId: 'DEV-002-USER',
            status: 'active',
            permissions: ['cloud_uploader', 'instagram_downloader', 'pinterest_downloader', 'user_preferences', 'my_tools'],
            lastLogin: new Date(Date.now() - 86400000).toISOString(),
            sessionId: null, // No active session initially
            ipAddress: '192.168.1.101',
            createdDate: new Date('2024-01-15').toISOString(),
            isActive: true,
            deviceFingerprint: null,
            registeredDeviceFingerprint: null,
            sessionStartTime: null
        },
        {
            id: "3",
            email: 'moderator@example.com',
            password: 'mod123',
            fullName: 'Jane Smith',
            batch: 'Batch 2023',
            role: 'moderator',
            deviceId: 'DEV-003-MOD',
            status: 'inactive',
            permissions: ['cloud_uploader', 'instagram_downloader', 'rewriter', 'video_editor', 'image_editor', 'user_preferences', 'export_data', 'view_logs', 'my_tools'],
            lastLogin: new Date(Date.now() - 172800000).toISOString(),
            sessionId: null,
            ipAddress: '192.168.1.102',
            createdDate: new Date('2023-12-01').toISOString(),
            isActive: false,
            deviceFingerprint: null,
            registeredDeviceFingerprint: null,
            sessionStartTime: null
        }
    ];
}

function openAddUserPanel() {
    const panel = document.getElementById('add-user-panel');
    const form = document.getElementById('add-user-form');
    form.reset();
    
    // Set default status
    document.getElementById('user-status').value = 'active';
    
    // Add event listeners for permission checkboxes
    setTimeout(() => {
        const permissionCheckboxes = document.querySelectorAll('#add-user-modal input[type="checkbox"][value]');
        permissionCheckboxes.forEach(checkbox => {
            checkbox.addEventListener('change', () => updateSelectAllCheckbox('add'));
        });
        
        // Reset select all checkbox
        const selectAllCheckbox = document.getElementById('add-select-all-permissions');
        if (selectAllCheckbox) {
            selectAllCheckbox.checked = false;
            selectAllCheckbox.indeterminate = false;
        }
    }, 100);
    
    panel.classList.add('active');
    document.body.style.overflow = 'hidden';
}

function openEditUserPanel() {
    const panel = document.getElementById('edit-user-panel');
    
    // Add event listeners for permission checkboxes
    setTimeout(() => {
        const permissionCheckboxes = document.querySelectorAll('#edit-user-modal input[type="checkbox"][value]');
        permissionCheckboxes.forEach(checkbox => {
            checkbox.addEventListener('change', () => updateSelectAllCheckbox('edit'));
        });
        
        // Update select all checkbox based on current permissions
        updateSelectAllCheckbox('edit');
    }, 100);
    
    panel.classList.add('active');
    document.body.style.overflow = 'hidden';
}

function closePanel(panel) {
    panel.classList.remove('active');
    document.body.style.overflow = '';
}

function closeModal(modal) {
    modal.style.display = 'none';
}

async function handleAddUser(e) {
    e.preventDefault();
    
    try {
        // Get password values
        const password = document.getElementById('user-password').value;
        const confirmPassword = document.getElementById('user-confirm-password').value;
        
        // Validate password
        if (!password || password.length < 6) {
            UIComponents.showNotification('Password harus minimal 6 karakter!', 'error');
            return;
        }
        
        if (password !== confirmPassword) {
            UIComponents.showNotification('Password dan konfirmasi password tidak cocok!', 'error');
            return;
        }
        
        // Collect permissions from checkboxes
        const permissions = [];
        const permissionCheckboxes = document.querySelectorAll('#add-user-form input[type="checkbox"]:checked');
        permissionCheckboxes.forEach(checkbox => {
            permissions.push(checkbox.value);
        });
        
        const newUser = {
            email: document.getElementById('user-email').value,
            password: password, // Add password to user data
            fullName: document.getElementById('user-fullname').value,
            batch: document.getElementById('user-batch').value,
            role: document.getElementById('user-role').value,
            deviceId: 'DEV-' + String(Date.now()).slice(-6) + '-' + document.getElementById('user-role').value.toUpperCase(),
            status: document.getElementById('user-status').value,
            permissions: permissions, // Add permissions array
            lastLogin: null,
            sessionId: null,
            ipAddress: null,
            createdDate: new Date().toISOString(),
            isActive: document.getElementById('user-status').value === 'active',
            deviceFingerprint: null,
            registeredDeviceFingerprint: null,
            sessionStartTime: null
        };
        
        if (isFirebaseAvailable) {
            try {
                // Try to add user to Firebase
                const result = await window.electronAPI.addUser(newUser);
                if (result.success) {
                    UIComponents.showNotification('User added successfully!', 'success');
                } else {
                    throw new Error(result.error || 'Failed to add user');
                }
            } catch (firebaseError) {
                console.warn('Firebase failed, falling back to local storage:', firebaseError);
                // Fallback to local storage if Firebase fails
                newUser.id = users.length + 1;
                users.push(newUser);
                UIComponents.showNotification('User added successfully! (Local storage - Firebase unavailable)', 'success');
            }
        } else {
            // Add user to local array
            newUser.id = users.length + 1;
            users.push(newUser);
            UIComponents.showNotification('User added successfully! (Local storage)', 'success');
        }
        
        await loadUserData();
        updateUserStats();
        closePanel(document.getElementById('add-user-panel'));
    } catch (error) {
        console.error('Error adding user:', error);
        UIComponents.showNotification('Error adding user: ' + error.message, 'error');
    }
}

async function handleEditUser(e) {
    e.preventDefault();
    
    try {
        const userId = document.getElementById('edit-user-id').value;
        
        // Get password values
        const newPassword = document.getElementById('edit-user-password').value;
        const confirmPassword = document.getElementById('edit-user-confirm-password').value;
        
        // Validate password if provided
        if (newPassword || confirmPassword) {
            if (!newPassword || newPassword.length < 6) {
                UIComponents.showNotification('Password baru harus minimal 6 karakter!', 'error');
                return;
            }
            
            if (newPassword !== confirmPassword) {
                UIComponents.showNotification('Password baru dan konfirmasi password tidak cocok!', 'error');
                return;
            }
        }
        
        // Collect permissions from checkboxes
        const permissions = [];
        const permissionCheckboxes = document.querySelectorAll('#edit-user-form input[type="checkbox"]:checked');
        permissionCheckboxes.forEach(checkbox => {
            permissions.push(checkbox.value);
        });
        
        const updatedUser = {
            email: document.getElementById('edit-user-email').value,
            fullName: document.getElementById('edit-user-fullname').value,
            batch: document.getElementById('edit-user-batch').value,
            role: document.getElementById('edit-user-role').value,
            status: document.getElementById('edit-user-status').value,
            permissions: permissions, // Add permissions array
            isActive: document.getElementById('edit-user-status').value === 'active'
        };
        
        // Add password to update if provided
        if (newPassword) {
            updatedUser.password = newPassword;
        }
        
        if (isFirebaseAvailable) {
            try {
                // Try to update user in Firebase
                const result = await window.electronAPI.updateUser(userId, updatedUser);
                if (result.success) {
                    UIComponents.showNotification('User updated successfully!', 'success');
                } else {
                    throw new Error(result.error || 'Failed to update user');
                }
            } catch (firebaseError) {
                console.warn('Firebase failed, falling back to local storage:', firebaseError);
                // Fallback to local storage if Firebase fails
                const userIndex = users.findIndex(user => user.id == userId);
                if (userIndex !== -1) {
                    users[userIndex] = {
                        ...users[userIndex],
                        ...updatedUser
                    };
                    UIComponents.showNotification('User updated successfully! (Local storage - Firebase unavailable)', 'success');
                } else {
                    throw new Error('User not found');
                }
            }
        } else {
            // Update user in local array
            const userIndex = users.findIndex(user => user.id == userId);
            if (userIndex !== -1) {
                users[userIndex] = {
                    ...users[userIndex],
                    ...updatedUser
                };
                UIComponents.showNotification('User updated successfully! (Local storage)', 'success');
            } else {
                throw new Error('User not found');
            }
        }
        
        await loadUserData();
        updateUserStats();
        closePanel(document.getElementById('edit-user-panel'));
    } catch (error) {
        console.error('Error updating user:', error);
        UIComponents.showNotification('Error updating user: ' + error.message, 'error');
    }
}

async function editUser(userId) {
    try {
        // Pastikan userId adalah string untuk konsistensi
        const userIdString = String(userId);
        let user;
        
        if (isFirebaseAvailable) {
            // Get user from Firebase
            const result = await window.electronAPI.getUserById(userIdString);
            if (result.success) {
                user = result.data;
            } else {
                throw new Error(result.error || 'User not found');
            }
        } else {
            // Get user from local array
            user = users.find(u => u.id === userIdString);
            if (!user) {
                throw new Error('User not found');
            }
        }
        
        document.getElementById('edit-user-id').value = user.id;
        document.getElementById('edit-user-email').value = user.email;
        document.getElementById('edit-user-fullname').value = user.fullName;
        document.getElementById('edit-user-batch').value = user.batch;
        document.getElementById('edit-user-role').value = user.role;
        document.getElementById('edit-user-device-id').value = user.deviceId;
        document.getElementById('edit-user-status').value = user.status;
        
        // Load permissions checkboxes
        const editPermissionCheckboxes = document.querySelectorAll('#edit-user-form input[type="checkbox"]');
        editPermissionCheckboxes.forEach(checkbox => {
            checkbox.checked = user.permissions && user.permissions.includes(checkbox.value);
        });
        
        openEditUserPanel();
    } catch (error) {
        console.error('Error loading user for edit:', error);
        UIComponents.showNotification('Error loading user: ' + error.message, 'error');
    }
}

async function deleteUser(userId) {
    if (confirm('Are you sure you want to delete this user?')) {
        try {
            // Pastikan userId adalah string untuk konsistensi
            const userIdString = String(userId);
            
            if (isFirebaseAvailable) {
                try {
                    // Try to delete user from Firebase
                    const result = await window.electronAPI.deleteUser(userIdString);
                    if (result.success) {
                        UIComponents.showNotification('User deleted successfully!', 'success');
                    } else {
                        throw new Error(result.error || 'Failed to delete user');
                    }
                } catch (firebaseError) {
                    console.warn('Firebase failed, falling back to local storage:', firebaseError);
                    // Fallback to local storage if Firebase fails
                    users = users.filter(user => user.id !== userIdString);
                    UIComponents.showNotification('User deleted successfully! (Local storage - Firebase unavailable)', 'success');
                }
            } else {
                // Delete user from local array
                users = users.filter(user => user.id !== userIdString);
                UIComponents.showNotification('User deleted successfully! (Local storage)', 'success');
            }
            
            await loadUserData();
            updateUserStats();
        } catch (error) {
            console.error('Error deleting user:', error);
            UIComponents.showNotification('Error deleting user: ' + error.message, 'error');
        }
    }
}

async function viewUser(userId) {
    try {
        // Pastikan userId adalah string untuk konsistensi
        const userIdString = String(userId);
        let user;
        
        if (isFirebaseAvailable) {
            // Get user from Firebase
            const result = await window.electronAPI.getUserById(userIdString);
            if (result.success) {
                user = result.data;
            } else {
                throw new Error(result.error || 'User not found');
            }
        } else {
            // Get user from local array
            user = users.find(u => u.id === userIdString);
            if (!user) {
                throw new Error('User not found');
            }
        }
        
        alert(`User Details:\n\nEmail: ${user.email}\nName: ${user.fullName}\nBatch: ${user.batch}\nRole: ${user.role}\nDevice ID: ${user.deviceId}\nStatus: ${user.status}\nLast Login: ${user.lastLogin ? new Date(user.lastLogin).toLocaleString() : 'Never'}\nIP Address: ${user.ipAddress || 'N/A'}\nCreated: ${new Date(user.createdDate).toLocaleString()}`);
    } catch (error) {
        console.error('Error loading user details:', error);
        UIComponents.showNotification('Error loading user details: ' + error.message, 'error');
    }
}

function getFilteredUsers() {
    const searchTerm = document.getElementById('user-search')?.value.toLowerCase() || '';
    const roleFilter = document.getElementById('role-filter')?.value || '';
    const statusFilter = document.getElementById('status-filter')?.value || '';
    
    return users.filter(user => {
        const matchesSearch = user.email.toLowerCase().includes(searchTerm) ||
                            user.fullName.toLowerCase().includes(searchTerm) ||
                            user.batch.toLowerCase().includes(searchTerm);
        const matchesRole = !roleFilter || user.role === roleFilter;
        const matchesStatus = !statusFilter || user.status === statusFilter;
        
        return matchesSearch && matchesRole && matchesStatus;
    });
}

function filterUsers() {
    currentPage = 1;
    loadUserData();
}

function updatePagination(totalUsers) {
    const totalPages = Math.ceil(totalUsers / usersPerPage);
    const startEntry = (currentPage - 1) * usersPerPage + 1;
    const endEntry = Math.min(currentPage * usersPerPage, totalUsers);
    
    document.getElementById('showing-start').textContent = totalUsers > 0 ? startEntry : 0;
    document.getElementById('showing-end').textContent = endEntry;
    document.getElementById('total-entries').textContent = totalUsers;
    
    const prevBtn = document.getElementById('prev-page');
    const nextBtn = document.getElementById('next-page');
    
    if (prevBtn) prevBtn.disabled = currentPage === 1;
    if (nextBtn) nextBtn.disabled = currentPage === totalPages || totalPages === 0;
    
    // Update page numbers
    const pageNumbers = document.getElementById('page-numbers');
    if (pageNumbers) {
        pageNumbers.innerHTML = '';
        for (let i = 1; i <= totalPages; i++) {
            const pageBtn = document.createElement('button');
            pageBtn.className = `page-number ${i === currentPage ? 'active' : ''}`;
            pageBtn.textContent = i;
            pageBtn.onclick = () => {
                currentPage = i;
                loadUserData();
            };
            pageNumbers.appendChild(pageBtn);
        }
    }
}

function getDeviceBindingStatus(user) {
    console.log(`🔍 Getting device binding status for user: ${user.email}`);
    console.log(`📱 Device ID: ${user.deviceId || 'N/A'}`);
    console.log(`🔗 Registered Fingerprint: ${user.registeredDeviceFingerprint ? 'Present' : 'None'}`);
    console.log(`📅 Reset Date: ${user.deviceResetDate || 'None'}`);
    console.log(`👤 Reset By: ${user.deviceResetBy || 'None'}`);
    
    // Check if user is admin (admins can login from any device)
    if (user.role === 'admin') {
        console.log(`👑 User is admin - returning admin access status`);
        return '<span class="device-binding-status admin"><i class="fas fa-crown"></i> Admin Access</span>';
    }
    
    // Check if device fingerprint is registered
    if (user.registeredDeviceFingerprint) {
        console.log(`🔗 Device is bound - showing bound status`);
        // Device is bound
        const deviceInfo = user.registeredDeviceFingerprint ? 
            decodeDeviceFingerprint(user.registeredDeviceFingerprint) : null;
        
        let deviceName = 'Unknown Device';
        if (deviceInfo && deviceInfo.platform && deviceInfo.platform !== 'Decode Error' && deviceInfo.platform !== 'Parse Error') {
            const browser = deviceInfo.browser && deviceInfo.browser !== 'Unknown' && deviceInfo.browser !== 'Decode Error' ? deviceInfo.browser : 'Browser';
            deviceName = `${deviceInfo.platform} - ${browser}`;
        }
        
        return `<span class="device-binding-status bound" title="Device: ${deviceName}">
                    <i class="fas fa-link"></i> Device Bound
                </span>`;
    } else {
        console.log(`🔓 No device bound - checking for reset status`);
        // No device bound yet - check if it was recently reset
        let title = 'No device registered';
        let statusText = 'Not Bound';
        
        if (user.deviceResetDate) {
            console.log(`🔄 Device was reset - showing reset status`);
            const resetDate = new Date(user.deviceResetDate);
            const resetBy = user.deviceResetBy || 'admin';
            title = `Device binding was reset on ${resetDate.toLocaleString()} by ${resetBy}`;
            statusText = 'Reset';
            console.log(`📅 Reset details - Date: ${resetDate.toLocaleString()}, By: ${resetBy}`);
        } else {
            console.log(`📝 No reset detected - showing not bound status`);
        }
        
        const resetClass = user.deviceResetDate ? ' reset-status' : '';
        console.log(`🎨 CSS classes: device-binding-status unbound${resetClass}`);
        console.log(`📄 Status text: ${statusText}`);
        
        return `<span class="device-binding-status unbound${resetClass}" title="${title}">
                    <i class="fas fa-unlink"></i> ${statusText}
                </span>`;
    }
}

function updateUserStats() {
    const totalUsers = users.length;
    const activeUsers = users.filter(user => user.status === 'active').length;
    const onlineUsers = users.filter(user => user.sessionId && user.status === 'active').length;
    const suspiciousActivities = 0; // This would be calculated based on actual security monitoring
    
    document.getElementById('total-users').textContent = totalUsers;
    document.getElementById('active-users').textContent = activeUsers;
    document.getElementById('online-users').textContent = onlineUsers;
    document.getElementById('suspicious-activities').textContent = suspiciousActivities;
}

function exportUsers() {
    const csvContent = "data:text/csv;charset=utf-8," + 
        "Email,Nama Lengkap,Batch,Role,Device ID,Status,Last Login,Session ID,IP Address,Created Date\n" +
        users.map(user => [
            user.email,
            user.fullName,
            user.batch,
            user.role,
            user.deviceId,
            user.status,
            user.lastLogin ? new Date(user.lastLogin).toLocaleString() : 'Never',
            user.sessionId || 'N/A',
            user.ipAddress || 'N/A',
            new Date(user.createdDate).toLocaleString()
        ].join(',')).join('\n');
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'users_export.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    UIComponents.showNotification('Users exported successfully!', 'success');
}

// Enhanced Reset Device Binding Function
async function handleResetDeviceBinding() {
    const editUserPanel = document.getElementById('edit-user-panel');
    const userIdInput = document.getElementById('edit-user-id');
    
    if (!userIdInput || !userIdInput.value) {
        UIComponents.showNotification('No user selected for device reset', 'error');
        return;
    }
    
    const userId = userIdInput.value;
    
    try {
        let user;
        
        // Get user data first
        if (isFirebaseAvailable) {
            const result = await window.electronAPI.getUserById(userId);
            if (result.success) {
                user = result.data;
            } else {
                throw new Error(result.error || 'User not found');
            }
        } else {
            user = users.find(u => u.id === userId);
            if (!user) {
                throw new Error('User not found');
            }
        }
        
        // Enhanced confirmation dialog with user details
        const deviceInfo = user.registeredDeviceFingerprint ? 
            (() => {
                try {
                    const fingerprintData = JSON.parse(atob(user.registeredDeviceFingerprint));
                    return `${fingerprintData.screen} (${fingerprintData.platform})`;
                } catch (e) {
                    return 'Unknown Device';
                }
            })() : 'No device registered';
        
        const confirmMessage = 
            `RESET DEVICE BINDING\n\n` +
            `User: ${user.fullName} (${user.email})\n` +
            `Current Device: ${deviceInfo}\n` +
            `Device ID: ${user.deviceId || 'N/A'}\n\n` +
            `⚠️ WARNING: This action will:\n` +
            `• Remove device binding for this user\n` +
            `• Allow login from any new device\n` +
            `• Force logout if currently active\n\n` +
            `Are you sure you want to proceed?`;
        
        const confirmed = confirm(confirmMessage);
        
        if (!confirmed) {
            return;
        }
        
        // Enhanced admin verification using current user's credentials
        console.log('🔐 Showing admin password dialog...');
        const adminPassword = await showAdminPasswordDialog();
        console.log('🔐 Admin password dialog result:', adminPassword ? 'Password entered' : 'Cancelled or empty');
        
        if (!adminPassword) {
            console.log('🚫 Admin verification cancelled');
            UIComponents.showNotification('Device reset cancelled - admin verification required', 'warning');
            return;
        }
        
        // Enhanced admin password verification
        let isValidPassword = false;
        let verificationMethod = '';
        
        // Method 1: Check if the entered password matches the login password used for current session (PRIORITY)
        if (currentUser && currentUser.password) {
            if (adminPassword === currentUser.password) {
                isValidPassword = true;
                verificationMethod = 'session_password';
                console.log(`✅ Password verified against current session password`);
            }
        }
        
        // Method 2: Check if current user is admin and verify against their stored password
        if (!isValidPassword && currentUser && currentUser.role === 'admin') {
            console.log(`🔍 Verifying admin password for current user: ${currentUser.email || currentUser.username}`);
            
            // Try to get the current user's full data from database
            try {
                let adminUserData = null;
                
                if (isFirebaseAvailable && currentUser.id) {
                    const result = await window.electronAPI.getUserById(currentUser.id);
                    if (result.success) {
                        adminUserData = result.data;
                    }
                } else if (currentUser.email) {
                    // Find admin user in local users array
                    adminUserData = users.find(u => u.email === currentUser.email && u.role === 'admin');
                }
                
                if (adminUserData && adminUserData.password) {
                    // Verify against stored password (assuming it's stored in plain text for this demo)
                    if (adminPassword === adminUserData.password) {
                        isValidPassword = true;
                        verificationMethod = 'stored_password';
                        console.log(`✅ Password verified against stored admin password`);
                    }
                }
            } catch (error) {
                console.warn('⚠️ Could not verify against stored password:', error.message);
            }
        }
        
        // Method 3: Fallback to testing passwords if other verification methods failed
        if (!isValidPassword) {
            const validPasswords = ['admin123', 'admin', 'password', 'reset123'];
            console.log(`🔍 Fallback verification with test passwords`);
            console.log('🔍 Valid test passwords:', validPasswords);
            
            if (validPasswords.includes(adminPassword)) {
                isValidPassword = true;
                verificationMethod = 'test_password';
                console.log(`✅ Password verified against test passwords`);
            }
        }
        
        if (!isValidPassword) {
            console.log('❌ Invalid admin password entered');
            let errorMessage = `❌ Invalid admin password!\n\n`;
            
            if (currentUser && currentUser.role === 'admin') {
                errorMessage += `🔐 Please enter your admin account password\n`;
                errorMessage += `👤 Current admin: ${currentUser.email || currentUser.username}\n\n`;
            }
            
            errorMessage += `💡 Alternative test passwords:\n`;
            errorMessage += `• admin123\n`;
            errorMessage += `• admin\n`;
            errorMessage += `• password\n`;
            errorMessage += `• reset123\n\n`;
            errorMessage += `🔒 You entered: "${adminPassword}"`;
            
            UIComponents.showNotification(errorMessage, 'error');
            return;
        }
        
        console.log(`✅ Admin verification successful using ${verificationMethod} method`);
        
        // Force logout user if currently active
        if (user.sessionId && user.status === 'active') {
            user.sessionId = null;
            user.status = 'inactive';
            user.lastLogout = new Date().toISOString();
            UIComponents.showNotification('User has been logged out from current session', 'info');
        }
        
        // Reset device binding
        const oldDeviceId = user.deviceId;
        const oldFingerprint = user.registeredDeviceFingerprint;
        
        console.log(`🔄 Resetting device binding for user: ${user.email}`);
        console.log(`📱 Old Device ID: ${oldDeviceId || 'N/A'}`);
        console.log(`🔗 Old Fingerprint: ${oldFingerprint ? 'Present' : 'None'}`);
        
        user.registeredDeviceFingerprint = null;
        user.deviceFingerprint = null;
        user.deviceId = null; // Also reset device ID
        user.deviceResetDate = new Date().toISOString();
        user.deviceResetBy = currentUser?.email || 'admin';
        
        console.log(`✅ Device binding fields reset to null`);
        console.log(`📅 Reset date: ${user.deviceResetDate}`);
        console.log(`👤 Reset by: ${user.deviceResetBy}`);
        
        // Update user data
        console.log(`💾 Updating user data...`);
        if (isFirebaseAvailable) {
            console.log(`🔥 Using Firebase to update user`);
            const updateResult = await window.electronAPI.updateUser(userId, user);
            if (!updateResult.success) {
                console.error(`❌ Firebase update failed:`, updateResult.error);
                throw new Error(updateResult.error || 'Failed to update user in Firebase');
            }
            console.log(`✅ Firebase update successful`);
        } else {
            console.log(`💽 Using local storage to update user`);
            // Update local array
            const userIndex = users.findIndex(u => u.id === userId);
            if (userIndex !== -1) {
                users[userIndex] = user;
                console.log(`✅ Local array updated at index ${userIndex}`);
            } else {
                console.error(`❌ User not found in local array`);
            }
            localStorage.setItem('users', JSON.stringify(users));
            console.log(`✅ Local storage updated`);
        }
        
        // Log the reset action
        console.log(`Device binding reset for user ${user.email} by ${currentUser?.email || 'admin'}`);
        
        UIComponents.showNotification(
            `🔓 Device binding reset successfully!\n\n` +
            `👤 User: ${user.fullName} (${user.email})\n` +
            `📱 Old Device ID: ${oldDeviceId || 'N/A'}\n` +
            `✅ Status: User can now login from any new device\n` +
            `📅 Reset Date: ${new Date().toLocaleString()}\n\n` +
            `💡 The table will show "Reset" status to indicate this change.`, 
            'success'
        );
        
        // Close the edit panel
        closePanel(editUserPanel);
        
        // Refresh user data with visual feedback
        console.log(`🔄 Refreshing user data...`);
        await loadUserData();
        console.log(`✅ User data refreshed`);
        
        // Highlight the updated user row for better visual feedback
        console.log(`🎨 Adding visual highlight for user: ${user.email}`);
        setTimeout(() => {
            const userRows = document.querySelectorAll('#user-table-body tr');
            console.log(`🔍 Found ${userRows.length} user rows in table`);
            
            let highlightApplied = false;
            userRows.forEach((row, index) => {
                const emailCell = row.querySelector('td:nth-child(2)');
                if (emailCell && emailCell.textContent === user.email) {
                    console.log(`✨ Highlighting row ${index} for user: ${user.email}`);
                    row.style.backgroundColor = '#e8f5e8';
                    row.style.transition = 'background-color 0.3s ease';
                    highlightApplied = true;
                    setTimeout(() => {
                        row.style.backgroundColor = '';
                        console.log(`🎨 Highlight removed for user: ${user.email}`);
                    }, 3000);
                }
            });
            
            if (!highlightApplied) {
                console.warn(`⚠️ Could not find row to highlight for user: ${user.email}`);
            }
        }, 500);
        
    } catch (error) {
        console.error('Error resetting device binding:', error);
        UIComponents.showNotification('Error resetting device binding: ' + error.message, 'error');
    }
}

// Batch Import Functions
let selectedFile = null;

function openBatchImportModal() {
    const modal = document.getElementById('batch-import-modal');
    selectedFile = null;
    document.getElementById('process-import').disabled = true;
    document.getElementById('upload-progress').style.display = 'none';
    clearCSVPreview();
    resetFileUploadUI();
    modal.style.display = 'flex';
}

function handleDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.classList.add('dragover');
}

function handleFileDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.classList.remove('dragover');
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
        const file = files[0];
        const fileName = file.name.toLowerCase();
        if (fileName.endsWith('.csv')) {
            selectedFile = file;
            updateFileUploadUI(file.name);
            console.log('CSV file dropped:', file.name, 'Type:', file.type, 'Size:', file.size);
            
            // Show preview immediately after file drop
            previewCSVFile(file);
        } else {
            UIComponents.showNotification('Please drop a valid CSV file (.csv extension)', 'error');
        }
    } else {
        UIComponents.showNotification('No file dropped', 'error');
    }
}

function handleFileSelect(e) {
    const file = e.target.files[0];
    if (file) {
        // Check file extension instead of MIME type for better compatibility
        const fileName = file.name.toLowerCase();
        if (fileName.endsWith('.csv')) {
            selectedFile = file;
            updateFileUploadUI(file.name);
            console.log('CSV file selected:', file.name, 'Type:', file.type, 'Size:', file.size);
            
            // Show preview immediately after file selection
            previewCSVFile(file);
        } else {
            UIComponents.showNotification('Please select a valid CSV file (.csv extension)', 'error');
        }
    } else {
        UIComponents.showNotification('No file selected', 'error');
    }
}

function updateFileUploadUI(fileName) {
    const uploadArea = document.getElementById('file-upload-area');
    uploadArea.innerHTML = `
        <div class="file-upload-icon">
            <i class="fas fa-file-csv" style="color: #27ae60;"></i>
        </div>
        <div class="file-upload-text">
            <strong>${fileName}</strong> selected
        </div>
        <div class="file-upload-text">
            Click "Import Users" to process the file
        </div>
    `;
    document.getElementById('process-import').disabled = false;
}

function downloadCSVTemplate() {
    const csvContent = "data:text/csv;charset=utf-8," + 
        "Email,Full Name,Batch,Role,Permission,Status,Password\n" +
        "user1@example.com,John Doe,Batch 2024,user,\"cloud_uploader,instagram_downloader\",active,password123\n" +
        "user2@example.com,Jane Smith,Batch 2024,moderator,\"cloud_uploader,instagram_downloader,rewriter,export_data\",active,moderator123\n" +
        "user3@example.com,Bob Johnson,Batch 2023,user,\"cloud_uploader,pinterest_downloader\",inactive,user123";
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'user_import_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    UIComponents.showNotification('Template downloaded successfully!', 'success');
}

async function processCSVImport() {
    if (!selectedFile) {
        UIComponents.showNotification('Please select a CSV file first', 'error');
        return;
    }
    
    const progressDiv = document.getElementById('upload-progress');
    const progressFill = document.getElementById('progress-fill');
    const statusDiv = document.getElementById('upload-status');
    
    progressDiv.style.display = 'block';
    progressFill.style.width = '0%';
    statusDiv.textContent = 'Reading file...';
    
    const reader = new FileReader();
    reader.onload = async function(e) {
        try {
            const csv = e.target.result;
            const lines = csv.split('\n');
            const headers = lines[0].split(',').map(h => h.trim());
            
            // Validate headers
            const expectedHeaders = ['Email', 'Full Name', 'Batch', 'Role', 'Permission', 'Status', 'Password'];
            const isValidFormat = expectedHeaders.every(header => 
                headers.some(h => h.toLowerCase().includes(header.toLowerCase()))
            );
            
            if (!isValidFormat) {
                throw new Error('Invalid CSV format. Please use the provided template.');
            }
            
            progressFill.style.width = '30%';
            statusDiv.textContent = 'Processing users...';
            
            const newUsers = [];
            let successCount = 0;
            let errorCount = 0;
            
            for (let i = 1; i < lines.length; i++) {
                if (lines[i].trim() === '') continue;
                
                // Handle CSV parsing with quoted values for permissions
                const values = [];
                let current = '';
                let inQuotes = false;
                
                for (let char of lines[i]) {
                    if (char === '"') {
                        inQuotes = !inQuotes;
                    } else if (char === ',' && !inQuotes) {
                        values.push(current.trim());
                        current = '';
                    } else {
                        current += char;
                    }
                }
                values.push(current.trim());
                
                if (values.length >= 7) {
                    const email = values[0];
                    const fullName = values[1];
                    const batch = values[2];
                    const role = values[3].toLowerCase();
                    const permissionString = values[4];
                    const status = values[5].toLowerCase();
                    const password = values[6];
                    
                    // Parse permissions
                    const permissions = permissionString ? permissionString.split(',').map(p => p.trim()) : [];
                    
                    // Validate data
                    if (email && fullName && batch && password &&
                        ['admin', 'moderator', 'user'].includes(role) &&
                        ['active', 'inactive', 'suspended'].includes(status)) {
                        
                        // Check if user already exists
                        const existingUser = users.find(u => u.email.toLowerCase() === email.toLowerCase());
                        if (!existingUser) {
                            newUsers.push({
                            email: email,
                            password: password,
                            fullName: fullName,
                            batch: batch,
                            role: role,
                            permissions: permissions,
                            deviceId: 'DEV-' + String(users.length + newUsers.length + 1).padStart(3, '0') + '-' + role.toUpperCase(),
                            status: status,
                            lastLogin: null,
                            sessionId: null,
                            ipAddress: null,
                            createdDate: new Date().toISOString(),
                            isActive: status === 'active'
                        });
                            successCount++;
                        } else {
                            errorCount++;
                        }
                    } else {
                        errorCount++;
                    }
                }
                
                const progress = 30 + (i / lines.length) * 60;
                progressFill.style.width = progress + '%';
            }
            
            progressFill.style.width = '90%';
            statusDiv.textContent = 'Saving users...';
            
            progressFill.style.width = '90%';
            statusDiv.textContent = 'Saving users...';
            
            if (isFirebaseAvailable && newUsers.length > 0) {
                // Batch import to Firebase
                const batchResult = await window.electronAPI.batchImportUsers(newUsers);
                if (batchResult.success) {
                    progressFill.style.width = '100%';
                    statusDiv.textContent = `Import completed! ${successCount} users added, ${errorCount} errors.`;
                } else {
                    throw new Error(batchResult.error || 'Failed to import users to Firebase');
                }
            } else {
                // Add new users to local array with string IDs
                const usersWithIds = newUsers.map((user, index) => ({
                    ...user,
                    id: String(users.length + index + 1)
                }));
                users.push(...usersWithIds);
                progressFill.style.width = '100%';
                statusDiv.textContent = `Import completed! ${successCount} users added, ${errorCount} errors.`;
            }
            
            setTimeout(async () => {
                await loadUserData();
                updateUserStats();
                closeModal(document.getElementById('batch-import-modal'));
                const storageType = isFirebaseAvailable ? '' : ' (Local storage)';
                UIComponents.showNotification(`Successfully imported ${successCount} users!${storageType}`, 'success');
                if (errorCount > 0) {
                    UIComponents.showNotification(`${errorCount} users were skipped due to errors or duplicates`, 'warning');
                }
            }, 1000);
            
        } catch (error) {
            progressDiv.style.display = 'none';
            UIComponents.showNotification('Error processing CSV file: ' + error.message, 'error');
        }
    };
    
    reader.onerror = function() {
        progressDiv.style.display = 'none';
        showNotification('Error reading file', 'error');
    };
    
    reader.readAsText(selectedFile);
}

function clearCSVPreview() {
    const previewContainer = document.getElementById('csv-preview-container');
    if (previewContainer) {
        previewContainer.remove();
    }
}

function previewCSVFile(file) {
    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const csv = e.target.result;
            const lines = csv.split('\n');
            const headers = lines[0].split(',').map(h => h.trim());
            
            // Show preview immediately
            displayCSVPreview(lines, headers);
        } catch (error) {
            console.error('Error reading CSV file:', error);
            UIComponents.showNotification('Error reading CSV file', 'error');
        }
    };
    reader.readAsText(file);
}

function resetFileUploadUI() {
    const uploadArea = document.getElementById('file-upload-area');
    uploadArea.innerHTML = `
        <div class="file-upload-icon">
            <i class="fas fa-cloud-upload-alt"></i>
        </div>
        <div class="file-upload-text">
            <strong>Click to upload</strong> or drag and drop your CSV file here
        </div>
        <div class="file-upload-text">
            CSV format: Email, Full Name, Batch, Role, Permission, Status, Password
        </div>
        <input type="file" id="csv-file-input" class="file-upload-input" accept=".csv" />
    `;
    
    // Event listeners are already attached in the main initialization
    // No need to re-attach them here to avoid duplicate listeners
}

function displayCSVPreview(lines, headers) {
    const previewContainer = document.getElementById('csv-preview-container');
    if (!previewContainer) {
        // Create preview container if it doesn't exist
        const modal = document.getElementById('batch-import-modal');
        const modalBody = modal.querySelector('.modal-body');
        const previewDiv = document.createElement('div');
        previewDiv.id = 'csv-preview-container';
        previewDiv.innerHTML = `
            <div style="margin: 20px 0;">
                <h4>Data Preview</h4>
                <div id="csv-preview-table" style="max-height: 200px; overflow-y: auto; border: 1px solid #ddd; border-radius: 4px;"></div>
                <p style="margin-top: 10px; font-size: 12px; color: #666;">Showing first 5 rows. Review the data before importing.</p>
            </div>
        `;
        modalBody.insertBefore(previewDiv, modalBody.querySelector('.upload-progress'));
    }
    
    const tableContainer = document.getElementById('csv-preview-table');
    let tableHTML = '<table style="width: 100%; border-collapse: collapse; font-size: 12px;">';
    
    // Add headers
    tableHTML += '<thead><tr>';
    headers.forEach(header => {
        tableHTML += `<th style="border: 1px solid #ddd; padding: 8px; background: #f5f5f5; text-align: left;">${header}</th>`;
    });
    tableHTML += '</tr></thead><tbody>';
    
    // Add first 5 data rows
    const maxRows = Math.min(6, lines.length); // 5 data rows + header
    for (let i = 1; i < maxRows; i++) {
        if (lines[i].trim() === '') continue;
        
        // Parse CSV row
        const values = [];
        let current = '';
        let inQuotes = false;
        
        for (let char of lines[i]) {
            if (char === '"') {
                inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
                values.push(current.trim());
                current = '';
            } else {
                current += char;
            }
        }
        values.push(current.trim());
        
        tableHTML += '<tr>';
        values.forEach((value, index) => {
            if (index < headers.length) {
                tableHTML += `<td style="border: 1px solid #ddd; padding: 8px;">${value}</td>`;
            }
        });
        tableHTML += '</tr>';
    }
    
    tableHTML += '</tbody></table>';
    tableContainer.innerHTML = tableHTML;
    
    // Show total count
    const totalRows = lines.filter(line => line.trim() !== '').length - 1; // Exclude header
    const countInfo = document.createElement('p');
    countInfo.style.cssText = 'margin-top: 10px; font-size: 12px; color: #333; font-weight: bold;';
    countInfo.textContent = `Total users to import: ${totalRows}`;
    tableContainer.parentNode.appendChild(countInfo);
}

// Function to toggle all permissions
function toggleAllPermissions(formType) {
    let selectAllCheckbox, permissionCheckboxes;
    
    if (formType === 'bulk') {
        selectAllCheckbox = document.getElementById('bulk-select-all-permissions');
        permissionCheckboxes = document.querySelectorAll('#bulk-permissions-modal input[type="checkbox"][value]');
    } else {
        selectAllCheckbox = document.getElementById(`${formType}-select-all-permissions`);
        permissionCheckboxes = document.querySelectorAll(`#${formType}-user-modal input[type="checkbox"][value]`);
    }
    
    if (selectAllCheckbox && permissionCheckboxes.length > 0) {
        const isChecked = !selectAllCheckbox.checked; // Toggle the current state
        selectAllCheckbox.checked = isChecked;
        
        permissionCheckboxes.forEach(checkbox => {
            checkbox.checked = isChecked;
        });
        
        // Update visual feedback
        const selectAllContainer = selectAllCheckbox.closest('.permission-select-all');
        if (selectAllContainer) {
            if (isChecked) {
                selectAllContainer.classList.add('selected');
            } else {
                selectAllContainer.classList.remove('selected');
            }
        }
    }
}

// Function to update select all checkbox based on individual permissions
function updateSelectAllCheckbox(formType) {
    const selectAllCheckbox = document.getElementById(`${formType}-select-all-permissions`);
    const permissionCheckboxes = document.querySelectorAll(`#${formType}-user-modal input[type="checkbox"][value]`);
    
    if (selectAllCheckbox && permissionCheckboxes.length > 0) {
        const checkedCount = Array.from(permissionCheckboxes).filter(cb => cb.checked).length;
        const totalCount = permissionCheckboxes.length;
        
        selectAllCheckbox.checked = checkedCount === totalCount;
        selectAllCheckbox.indeterminate = checkedCount > 0 && checkedCount < totalCount;
        
        const selectAllContainer = selectAllCheckbox.closest('.permission-select-all');
        if (selectAllContainer) {
            if (checkedCount === totalCount) {
                selectAllContainer.classList.add('selected');
            } else {
                selectAllContainer.classList.remove('selected');
            }
        }
    }
}

// Function to update bulk select all checkbox based on individual permissions
function updateBulkSelectAllCheckbox() {
    const selectAllCheckbox = document.getElementById('bulk-select-all-permissions');
    const permissionCheckboxes = document.querySelectorAll('#bulk-permissions-modal input[type="checkbox"][value]');
    
    if (selectAllCheckbox && permissionCheckboxes.length > 0) {
        const checkedCount = Array.from(permissionCheckboxes).filter(cb => cb.checked).length;
        const totalCount = permissionCheckboxes.length;
        
        selectAllCheckbox.checked = checkedCount === totalCount;
        selectAllCheckbox.indeterminate = checkedCount > 0 && checkedCount < totalCount;
        
        const selectAllContainer = selectAllCheckbox.closest('.permission-select-all');
        if (selectAllContainer) {
            if (checkedCount === totalCount) {
                selectAllContainer.classList.add('selected');
            } else {
                selectAllContainer.classList.remove('selected');
            }
        }
    }
}

// Function to show device mismatch dialog
async function showDeviceMismatchDialog(user, newFingerprint) {
    return new Promise((resolve) => {
        // Decode fingerprints for display
        let oldDevice = 'Unknown';
        let newDevice = 'Unknown';
        
        try {
            const oldFingerprintData = JSON.parse(atob(user.registeredDeviceFingerprint));
            oldDevice = `${oldFingerprintData.screen} (${oldFingerprintData.platform})`;
        } catch (e) {
            console.warn('Failed to decode old fingerprint:', e);
        }
        
        try {
            const newFingerprintData = JSON.parse(atob(newFingerprint));
            newDevice = `${newFingerprintData.screen} (${newFingerprintData.platform})`;
        } catch (e) {
            console.warn('Failed to decode new fingerprint:', e);
        }
        
        // Create modal HTML
        const modalHTML = `
            <div id="device-mismatch-modal" class="modal active" style="z-index: 10000;">
                <div class="modal-content" style="max-width: 500px; text-align: center;">
                    <div class="modal-header">
                        <h3 style="color: #ff6b6b; margin: 0;">⚠️ Device Tidak Dikenali</h3>
                    </div>
                    <div class="modal-body" style="padding: 20px;">
                        <p style="margin-bottom: 15px;">Akun <strong>${user.fullName}</strong> terdaftar pada device yang berbeda.</p>
                        <div style="background: #f8f9fa; padding: 15px; border-radius: 8px; margin: 15px 0; text-align: left;">
                            <p style="margin: 5px 0;"><strong>Device Terdaftar:</strong> ${oldDevice}</p>
                            <p style="margin: 5px 0;"><strong>Device Saat Ini:</strong> ${newDevice}</p>
                        </div>
                        <p style="color: #666; font-size: 14px;">Apakah Anda ingin mengizinkan login dari device baru ini?</p>
                    </div>
                    <div class="modal-footer" style="padding: 15px; border-top: 1px solid #eee;">
                        <button id="deny-device-btn" class="btn btn-secondary" style="margin-right: 10px;">Tolak</button>
                        <button id="allow-device-btn" class="btn btn-primary">Izinkan Device Baru</button>
                    </div>
                </div>
            </div>
        `;
        
        // Add modal to body
        document.body.insertAdjacentHTML('beforeend', modalHTML);
        
        const modal = document.getElementById('device-mismatch-modal');
        const allowBtn = document.getElementById('allow-device-btn');
        const denyBtn = document.getElementById('deny-device-btn');
        
        // Handle allow button
        allowBtn.addEventListener('click', () => {
            modal.remove();
            UIComponents.showNotification('Device baru telah diizinkan untuk login', 'success');
            resolve(true);
        });
        
        // Handle deny button
        denyBtn.addEventListener('click', () => {
            modal.remove();
            UIComponents.showNotification('Login ditolak. Device tidak diizinkan.', 'error');
            resolve(false);
        });
        
        // Handle escape key
        const handleEscape = (e) => {
            if (e.key === 'Escape') {
                modal.remove();
                document.removeEventListener('keydown', handleEscape);
                resolve(false);
            }
        };
        document.addEventListener('keydown', handleEscape);
    });
}

// Conditional security measures to prevent developer tools access
(function() {
    'use strict';
    
    // Check if we're in development mode
    function isDevelopmentMode() {
        // Check multiple indicators for development mode
        return (window.electronAPI && window.electronAPI.isDevMode && window.electronAPI.isDevMode()) ||
               (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'development') ||
               window.location.hostname === 'localhost' ||
               window.location.protocol === 'file:';
    }
    
    // Conditionally disable right-click context menu (only in production)
    document.addEventListener('contextmenu', function(e) {
        if (!isDevelopmentMode()) {
            e.preventDefault();
            return false;
        }
    });
    
    // Conditionally disable developer tools shortcuts
    document.addEventListener('keydown', function(e) {
        const isDevMode = isDevelopmentMode();
        
        if (!isDevMode) {
            // Only block in production mode
            
            // F12
            if (e.keyCode === 123) {
                e.preventDefault();
                return false;
            }
            // Ctrl+Shift+I (Developer Tools)
            if (e.ctrlKey && e.shiftKey && e.keyCode === 73) {
                e.preventDefault();
                return false;
            }
            // Ctrl+Shift+J (Console)
            if (e.ctrlKey && e.shiftKey && e.keyCode === 74) {
                e.preventDefault();
                return false;
            }
            // Ctrl+Shift+C (Element Inspector)
            if (e.ctrlKey && e.shiftKey && e.keyCode === 67) {
                e.preventDefault();
                return false;
            }
        }
        
        // Always block these for security regardless of mode
        // Ctrl+U (View Source)
        if (e.ctrlKey && e.keyCode === 85) {
            e.preventDefault();
            return false;
        }
        // Ctrl+S (Save Page)
        if (e.ctrlKey && e.keyCode === 83) {
            e.preventDefault();
            return false;
        }
    });
    
    // Disable text selection (except for input fields)
    document.addEventListener('selectstart', function(e) {
        // Allow text selection in input fields, textareas, and contenteditable elements
        if (e.target.tagName === 'INPUT' || 
            e.target.tagName === 'TEXTAREA' || 
            e.target.contentEditable === 'true') {
            return true;
        }
        e.preventDefault();
        return false;
    });
    
    // Disable drag and drop (except for file upload areas)
    document.addEventListener('dragstart', function(e) {
        if (!e.target.closest('.file-upload-area')) {
            e.preventDefault();
            return false;
        }
    });
    
    // Clear console periodically (configurable)
    // Load debug configuration
    let debugConfig = {
        enableConsoleClearing: false,
        consoleCleanInterval: 1000
    };
    
    try {
        // Try to load debug config from file
        if (window.electronAPI) {
            window.electronAPI.readFile('config/debug.json').then(data => {
                debugConfig = JSON.parse(data);
                if (debugConfig.enableConsoleClearing) {
                    setInterval(function() {
                        if (typeof console !== 'undefined' && console.clear) {
                            console.clear();
                        }
                    }, debugConfig.consoleCleanInterval || 1000);
                }
            }).catch(() => {
                // If config file doesn't exist, use default (disabled)
                console.log('Debug config not found, console clearing disabled');
            });
        }
    } catch (error) {
        console.log('Failed to load debug config, console clearing disabled');
    }
    
    // Detect developer tools (configurable)
    let devtools = {
        open: false,
        orientation: null
    };
    
    const threshold = 160;
    
    // Only enable developer tools detection if configured
    if (debugConfig.enableDevToolsDetection) {
        setInterval(function() {
            if (window.outerHeight - window.innerHeight > threshold || 
                window.outerWidth - window.innerWidth > threshold) {
                if (!devtools.open) {
                    devtools.open = true;
                    // Optionally show warning or take action
                    console.warn('Developer tools detected!');
                }
            } else {
                devtools.open = false;
            }
        }, 500);
    }

})();