// Pinterest Downloader - Core Logic
const axios = require('axios');
const fs = require('fs').promises;
const path = require('path');
const { shell } = require('electron');
const logger = require('../shared/logger');
const DatabaseUtils = require('../shared/database-utils');
const Utils = require('../shared/utils');

class PinterestDownloader {
    constructor() {
        this.userAgents = [
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        ];
        this.isDownloading = false;
        this.shouldStop = false;
        this.downloadHistory = [];
        this.dbUtils = null;
        // Database will be initialized separately via initializeDatabase() method
    }

    async initializeDatabase() {
        try {
            // Initialize DatabaseUtils instance
            this.dbUtils = new DatabaseUtils({
                type: 'sqlite',
                filename: path.join(__dirname, '../../data/pinterest.db')
            });
            
            // Add Pinterest downloads schema
            this.dbUtils.schemas.set('pinterest_downloads', {
                tableName: 'pinterest_downloads',
                columns: {
                    id: { type: 'INTEGER', primaryKey: true, autoIncrement: true },
                    url: { type: 'TEXT', notNull: true },
                    title: { type: 'TEXT' },
                    description: { type: 'TEXT' },
                    image_url: { type: 'TEXT' },
                    file_path: { type: 'TEXT' },
                    file_size: { type: 'INTEGER' },
                    download_date: { type: 'TIMESTAMP', default: 'CURRENT_TIMESTAMP' },
                    status: { type: 'TEXT', default: 'completed' },
                    pin_id: { type: 'TEXT' },
                    board_name: { type: 'TEXT' },
                    user_name: { type: 'TEXT' }
                },
                indexes: [
                    { name: 'idx_pinterest_url', columns: ['url'] },
                    { name: 'idx_pinterest_status', columns: ['status'] },
                    { name: 'idx_pinterest_date', columns: ['download_date'] }
                ]
            });
            
            // Connect to database
            await this.dbUtils.connect();
            
            // Create table
            await this.dbUtils.createTable(null, 'pinterest_downloads');
            
            logger.info('[PINTEREST] Database initialized successfully');
        } catch (error) {
            logger.error('[PINTEREST] Error initializing database:', error);
        }
    }

    getRandomUserAgent() {
        return this.userAgents[Math.floor(Math.random() * this.userAgents.length)];
    }

    async analyzeUrl(url) {
        try {
            logger.info(`[PINTEREST] Analyzing URL: ${url}`);
            
            // Validate Pinterest URL
            if (!this.isValidPinterestUrl(url)) {
                throw new Error('Invalid Pinterest URL');
            }

            const urlType = this.detectUrlType(url);
            logger.info(`[PINTEREST] URL type detected: ${urlType}`);

            switch (urlType) {
                case 'pin':
                    return await this.analyzePinUrl(url);
                case 'board':
                    return await this.analyzeBoardUrl(url);
                case 'user':
                    return await this.analyzeUserUrl(url);
                case 'search':
                    return await this.analyzeSearchUrl(url);
                default:
                    throw new Error('Unsupported Pinterest URL type');
            }
        } catch (error) {
            logger.error('[PINTEREST] Error analyzing URL:', error);
            throw error;
        }
    }

    isValidPinterestUrl(url) {
        const pinterestRegex = /^https?:\/\/(www\.|[a-z]{2}\.)?pinterest\.(com|co\.uk|ca|fr|de|it|es|pt|ru|jp|kr|in|au)(\/.*)?$|^https?:\/\/(www\.)?pin\.it\/.+/i;
        return pinterestRegex.test(url);
    }

    detectUrlType(url) {
        if (url.includes('/pin/')) {
            return 'pin';
        } else if (url.includes('/board/') || url.includes('/_saved/')) {
            return 'board';
        } else if (url.includes('/search/')) {
            return 'search';
        } else if (url.match(/(www\.|[a-z]{2}\.)?pinterest\.(com|co\.uk|ca|fr|de|it|es|pt|ru|jp|kr|in|au)\/[^/]+\/?$/)) {
            return 'user';
        }
        return 'unknown';
    }

    async analyzePinUrl(url) {
        try {
            const pinData = await this.fetchPinData(url);
            return {
                type: 'pin',
                url: url,
                title: pinData.title || 'Pinterest Pin',
                description: pinData.description || '',
                imageUrl: pinData.imageUrl,
                pinId: pinData.pinId,
                boardName: pinData.boardName,
                userName: pinData.userName,
                contentCount: 1
            };
        } catch (error) {
            logger.error('[PINTEREST] Error analyzing pin URL:', error);
            throw error;
        }
    }

    async analyzeBoardUrl(url) {
        try {
            const boardData = await this.fetchBoardData(url);
            return {
                type: 'board',
                url: url,
                title: boardData.title || 'Pinterest Board',
                description: boardData.description || '',
                boardName: boardData.boardName,
                userName: boardData.userName,
                contentCount: boardData.pinCount || 0,
                pins: boardData.pins || []
            };
        } catch (error) {
            logger.error('[PINTEREST] Error analyzing board URL:', error);
            throw error;
        }
    }

    async analyzeUserUrl(url) {
        try {
            const userData = await this.fetchUserData(url);
            return {
                type: 'user',
                url: url,
                title: userData.title || 'Pinterest User',
                description: userData.description || '',
                userName: userData.userName,
                contentCount: userData.pinCount || 0,
                boards: userData.boards || []
            };
        } catch (error) {
            logger.error('[PINTEREST] Error analyzing user URL:', error);
            throw error;
        }
    }

    async analyzeSearchUrl(url) {
        try {
            const searchData = await this.fetchSearchData(url);
            return {
                type: 'search',
                url: url,
                title: searchData.query || 'Pinterest Search',
                description: `Search results for: ${searchData.query}`,
                query: searchData.query,
                contentCount: searchData.results?.length || 0,
                results: searchData.results || []
            };
        } catch (error) {
            logger.error('[PINTEREST] Error analyzing search URL:', error);
            throw error;
        }
    }

    async fetchPinData(url) {
        try {
            logger.info(`[PINTEREST] Fetching pin data from: ${url}`);
            const response = await axios.get(url, {
                headers: {
                    'User-Agent': this.getRandomUserAgent(),
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
                    'Accept-Language': 'en-US,en;q=0.5',
                    'Accept-Encoding': 'gzip, deflate, br',
                    'DNT': '1',
                    'Connection': 'keep-alive',
                    'Upgrade-Insecure-Requests': '1'
                },
                timeout: 30000
            });

            const html = response.data;
            logger.info(`[PINTEREST] Received HTML response, length: ${html.length}`);
            
            // Extract pin data from HTML
            const pinData = this.extractPinDataFromHtml(html);
            logger.info(`[PINTEREST] Extracted pin data: ${JSON.stringify(pinData)}`);
            
            return pinData;
        } catch (error) {
            logger.error('[PINTEREST] Error fetching pin data:', error);
            throw new Error('Failed to fetch pin data');
        }
    }

    extractPinDataFromHtml(html) {
        try {
            logger.info('[PINTEREST] Attempting to extract pin data from HTML');
            
            // Try multiple JSON extraction patterns
            let data = null;
            
            // Pattern 1: window.__PWS_DATA__
            let jsonMatch = html.match(/<script[^>]*>\s*window\.__PWS_DATA__\s*=\s*({.+?});\s*<\/script>/s);
            if (jsonMatch) {
                logger.info('[PINTEREST] Found __PWS_DATA__ in HTML');
                try {
                    data = JSON.parse(jsonMatch[1]);
                    logger.info('[PINTEREST] __PWS_DATA__ structure keys:', Object.keys(data));
                    const pinData = this.parsePinterestData(data);
                    if (pinData && pinData.imageUrl) {
                        logger.info('[PINTEREST] Successfully extracted data from __PWS_DATA__');
                        return pinData;
                    }
                    logger.warn('[PINTEREST] __PWS_DATA__ found but no valid imageUrl extracted');
                } catch (e) {
                    logger.warn('[PINTEREST] Failed to parse __PWS_DATA__:', e.message);
                }
            }
            
            // Pattern 2: window.__INITIAL_STATE__
            jsonMatch = html.match(/<script[^>]*>\s*window\.__INITIAL_STATE__\s*=\s*({.+?});\s*<\/script>/s);
            if (jsonMatch) {
                logger.info('[PINTEREST] Found __INITIAL_STATE__ in HTML');
                try {
                    data = JSON.parse(jsonMatch[1]);
                    logger.info('[PINTEREST] __INITIAL_STATE__ structure keys:', Object.keys(data));
                    const pinData = this.parseInitialStateData(data);
                    if (pinData && pinData.imageUrl) {
                        logger.info('[PINTEREST] Successfully extracted data from __INITIAL_STATE__');
                        return pinData;
                    }
                    logger.warn('[PINTEREST] __INITIAL_STATE__ found but no valid imageUrl extracted');
                } catch (e) {
                    logger.warn('[PINTEREST] Failed to parse __INITIAL_STATE__:', e.message);
                }
            }
            
            // Pattern 2.5: JSON-LD structured data
            const jsonLdMatch = html.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
            if (jsonLdMatch) {
                logger.info(`[PINTEREST] Found ${jsonLdMatch.length} JSON-LD script(s)`);
                for (const jsonLdScript of jsonLdMatch) {
                    try {
                        const jsonContent = jsonLdScript.replace(/<script[^>]*>/i, '').replace(/<\/script>/i, '').trim();
                        const jsonLdData = JSON.parse(jsonContent);
                        logger.info('[PINTEREST] JSON-LD data type:', jsonLdData['@type']);
                        
                        if (jsonLdData.articleBody || jsonLdData.description) {
                            const description = jsonLdData.articleBody || jsonLdData.description;
                            const title = jsonLdData.headline || jsonLdData.name || 'Pinterest Pin';
                            const imageUrl = jsonLdData.image?.url || jsonLdData.image;
                            
                            if (description && description.trim() !== '') {
                                logger.info(`[PINTEREST] Found description in JSON-LD: ${description.substring(0, 100)}...`);
                                return {
                                    pinId: this.extractPinIdFromUrl(html),
                                    title: title,
                                    description: description.trim(),
                                    imageUrl: imageUrl || '',
                                    boardName: '',
                                    userName: ''
                                };
                            }
                        }
                    } catch (e) {
                        logger.warn('[PINTEREST] Failed to parse JSON-LD:', e.message);
                    }
                }
            }
            
            // Pattern 3: Search for any script containing Pinterest data
            const allScripts = html.match(/<script[^>]*>.*?<\/script>/gs) || [];
            logger.info(`[PINTEREST] Searching through ${allScripts.length} script tags for Pinterest data`);
            
            for (let i = 0; i < allScripts.length; i++) {
                const script = allScripts[i];
                
                // Debug: Log script content if it contains potential Pinterest data
                if (script.includes('"title"') || script.includes('"description"') || script.includes('pinimg.com')) {
                    logger.info(`[PINTEREST] Script ${i} contains potential data, length: ${script.length}`);
                    // Log first 500 chars for debugging
                    logger.info(`[PINTEREST] Script ${i} preview: ${script.substring(0, 500)}...`);
                }
                
                let foundData = {};
                
                // Extract title with multiple patterns
                const titlePatterns = [
                    /"title"\s*:\s*"([^"]+)"/,
                    /"grid_title"\s*:\s*"([^"]+)"/,
                    /"rich_summary"\s*:\s*{[^}]*"display_name"\s*:\s*"([^"]+)"/
                ];
                
                for (const pattern of titlePatterns) {
                    const titleMatch = script.match(pattern);
                    if (titleMatch && titleMatch[1] && titleMatch[1] !== 'Pinterest' && titleMatch[1].trim() !== '') {
                        foundData.title = titleMatch[1].trim();
                        break;
                    }
                }
                
                // Extract description with multiple patterns and better Unicode support
                const descPatterns = [
                    /"description"\s*:\s*"([^"]*)"/,
                    /"rich_summary"\s*:\s*{[^}]*"display_description"\s*:\s*"([^"]*)"/,
                    /"story_pin_data"\s*:\s*{[^}]*"pages"\s*:\s*\[[^\]]*{[^}]*"text"\s*:\s*"([^"]*)"/,
                    /"closeup_description"\s*:\s*"([^"]*)"/,
                    /"pin_description"\s*:\s*"([^"]*)"/,
                    /"aggregated_pin_data"\s*:\s*{[^}]*"description"\s*:\s*"([^"]*)"/,
                    /"seo_description"\s*:\s*"([^"]*)"/,
                    /"rich_metadata"\s*:\s*{[^}]*"description"\s*:\s*"([^"]*)"/,
                    /"pin"\s*:\s*{[^}]*"description"\s*:\s*"([^"]*)"/,
                    /"note"\s*:\s*"([^"]*)"/,
                    /"attribution"\s*:\s*{[^}]*"description"\s*:\s*"([^"]*)"/,
                    // Additional patterns for specific Pinterest structures
                    /"grid_description"\s*:\s*"([^"]*)"/,
                    /"pin_join"\s*:\s*{[^}]*"description"\s*:\s*"([^"]*)"/,
                    /"visual_annotation"\s*:\s*"([^"]*)"/,
                    /"dominant_color"\s*:\s*"[^"]*"[^}]*"description"\s*:\s*"([^"]*)"/,
                    // Look for description in nested objects
                    /"data"\s*:\s*{[^}]*"description"\s*:\s*"([^"]*)"/,
                    /"props"\s*:\s*{[^}]*"description"\s*:\s*"([^"]*)"/
                ];
                
                for (const pattern of descPatterns) {
                    const descMatch = script.match(pattern);
                    if (descMatch && descMatch[1] && descMatch[1].trim() !== '') {
                        // Decode Unicode escape sequences and clean up
                        let description = descMatch[1]
                            .replace(/\\u([0-9a-fA-F]{4})/g, (match, code) => String.fromCharCode(parseInt(code, 16)))
                            .replace(/\\n/g, ' ')
                            .replace(/\\r/g, '')
                            .replace(/\\"/g, '"')
                            .replace(/\\\\/g, '/')
                            .trim();
                        
                        if (description.length > 0) {
                            foundData.description = description;
                            break;
                        }
                    }
                }
                
                // Extract pin ID
                const idMatch = script.match(/"id"\s*:\s*"([0-9]+)"/);
                if (idMatch && idMatch[1]) {
                    foundData.pinId = idMatch[1];
                }
                
                // Extract board name
                const boardMatch = script.match(/"board"\s*:\s*{[^}]*"name"\s*:\s*"([^"]*)"/); 
                if (boardMatch && boardMatch[1]) {
                    foundData.boardName = boardMatch[1];
                }
                
                // Extract username
                const userMatch = script.match(/"pinner"\s*:\s*{[^}]*"username"\s*:\s*"([^"]*)"/); 
                if (userMatch && userMatch[1]) {
                    foundData.userName = userMatch[1];
                }
                
                // Extract image URL
                const imageMatch = script.match(/"images"\s*:\s*{[^}]*"orig"\s*:\s*{[^}]*"url"\s*:\s*"([^"]+)"/); 
                if (imageMatch && imageMatch[1]) {
                    foundData.imageUrl = imageMatch[1];
                } else {
                    // Try 736x format
                    const image736Match = script.match(/"images"\s*:\s*{[^}]*"736x"\s*:\s*{[^}]*"url"\s*:\s*"([^"]+)"/); 
                    if (image736Match && image736Match[1]) {
                        foundData.imageUrl = image736Match[1];
                    }
                }
                
                // If we found useful data, return it
                if (foundData.imageUrl && (foundData.title || foundData.description)) {
                    const pinData = {
                        pinId: foundData.pinId || this.extractPinIdFromUrl(html),
                        title: foundData.title || 'Pinterest Pin',
                        description: foundData.description || '',
                        imageUrl: foundData.imageUrl,
                        boardName: foundData.boardName || '',
                        userName: foundData.userName || ''
                    };
                    logger.info('[PINTEREST] Successfully extracted data from script patterns:', pinData);
                    return pinData;
                }
            }

            // Try to extract description directly from HTML elements before falling back to meta tags
            logger.warn('[PINTEREST] No JSON data found, trying HTML elements extraction');
            
            // Look for description in various HTML elements
            const descriptionPatterns = [
                /<p[^>]*class=["'][^"']*description[^"']*["'][^>]*>([^<]+)<\/p>/i,
                /<div[^>]*class=["'][^"']*description[^"']*["'][^>]*>([^<]+)<\/div>/i,
                /<span[^>]*class=["'][^"']*description[^"']*["'][^>]*>([^<]+)<\/span>/i,
                /<div[^>]*data-test-id=["']pin-description["'][^>]*>([^<]+)<\/div>/i,
                /<div[^>]*data-test-id=["']closeup-description["'][^>]*>([^<]+)<\/div>/i,
                /<p[^>]*data-test-id=["']pin-description["'][^>]*>([^<]+)<\/p>/i,
                /<div[^>]*class=["']tBJ dyH iFc yTZ pBj zDA IZT mWe["'][^>]*>([^<]+)<\/div>/i, // Common Pinterest description class
                /<div[^>]*class=["']tBJ dyH iFc yTZ pBj zDA IZT["'][^>]*>([^<]+)<\/div>/i  // Alternative class
            ];
            
            let description = '';
            for (const pattern of descriptionPatterns) {
                const match = html.match(pattern);
                if (match && match[1] && match[1].trim() !== '') {
                    description = match[1]
                        .replace(/\\u([0-9a-fA-F]{4})/g, (match, code) => String.fromCharCode(parseInt(code, 16)))
                        .replace(/&quot;/g, '"')
                        .replace(/&amp;/g, '&')
                        .replace(/&lt;/g, '<')
                        .replace(/&gt;/g, '>')
                        .replace(/\\n/g, ' ')
                        .replace(/\\r/g, '')
                        .replace(/\\\"/g, '"')
                        .trim();
                    
                    if (description.length > 0) {
                        logger.info(`[PINTEREST] Found description in HTML: ${description.substring(0, 100)}...`);
                        break;
                    }
                }
            }
            
            // If we found a description in HTML, extract other data from meta tags and combine
            const metaData = this.extractFromMetaTags(html);
            if (description && description.length > 0) {
                metaData.description = description;
                logger.info(`[PINTEREST] Combined HTML description with meta data`);
            }
            
            return metaData;
        } catch (error) {
            logger.error('[PINTEREST] Error extracting pin data from HTML:', error);
            return this.extractFromMetaTags(html);
        }
    }

    parsePinterestData(data) {
        try {
            // Navigate through Pinterest's data structure
            const props = data?.props?.initialReduxState?.pins;
            if (props) {
                const pinId = Object.keys(props)[0];
                const pin = props[pinId];
                
                if (pin) {
                    return {
                        pinId: pin.id,
                        title: pin.title || pin.grid_title,
                        description: pin.description,
                        imageUrl: pin.images?.orig?.url || pin.images?.['736x']?.url,
                        boardName: pin.board?.name,
                        userName: pin.pinner?.username
                    };
                }
            }
            return null;
        } catch (error) {
            logger.error('[PINTEREST] Error parsing Pinterest data:', error);
            return null;
        }
    }

    parseInitialStateData(data) {
        try {
            // Try different paths in INITIAL_STATE structure
            let pin = null;
            
            // Path 1: Direct pins object
            if (data.pins) {
                const pinId = Object.keys(data.pins)[0];
                pin = data.pins[pinId];
            }
            
            // Path 2: Nested in resources
            if (!pin && data.resources?.PinResource) {
                const pinId = Object.keys(data.resources.PinResource)[0];
                pin = data.resources.PinResource[pinId]?.data;
            }
            
            // Path 3: In app state
            if (!pin && data.app?.pins) {
                const pinId = Object.keys(data.app.pins)[0];
                pin = data.app.pins[pinId];
            }
            
            if (pin) {
                return {
                    pinId: pin.id,
                    title: pin.title || pin.grid_title || 'Pinterest Pin',
                    description: pin.description || '',
                    imageUrl: pin.images?.orig?.url || pin.images?.['736x']?.url || pin.image?.url,
                    boardName: pin.board?.name || '',
                    userName: pin.pinner?.username || pin.user?.username || ''
                };
            }
            
            return null;
        } catch (error) {
            logger.error('[PINTEREST] Error parsing initial state data:', error);
            return null;
        }
    }

    extractFromMetaTags(html) {
        const getMetaContent = (property) => {
            const regex = new RegExp(`<meta[^>]*(?:property|name)=["']${property}["'][^>]*content=["']([^"']*)["']`, 'i');
            const match = html.match(regex);
            return match ? match[1] : '';
        };

        // Try multiple meta tag patterns for image URL
        let imageUrl = getMetaContent('og:image') || 
                      getMetaContent('twitter:image') || 
                      getMetaContent('twitter:image:src') ||
                      getMetaContent('image');
        
        // If no meta tag image found, try to find image URLs in the HTML
        if (!imageUrl) {
            // Look for Pinterest CDN URLs
            const pinterestImageMatch = html.match(/https:\/\/i\.pinimg\.com\/[^"'\s]+/g);
            if (pinterestImageMatch && pinterestImageMatch.length > 0) {
                // Find the largest image (usually contains 'originals' or has larger dimensions)
                imageUrl = pinterestImageMatch.find(url => url.includes('originals')) || 
                          pinterestImageMatch.find(url => url.includes('736x')) ||
                          pinterestImageMatch[0];
            }
        }
        
        // Clean up the image URL
        if (imageUrl) {
            imageUrl = imageUrl.replace(/&amp;/g, '&');
        }
        
        // Get title and description with better fallbacks
        let title = getMetaContent('og:title') || getMetaContent('twitter:title') || getMetaContent('title');
        let description = getMetaContent('og:description') || getMetaContent('twitter:description') || getMetaContent('description');
        
        // Clean up and decode title - remove Pinterest branding and handle Unicode
        if (title) {
            title = title
                // Handle standard Unicode escape sequences
                .replace(/\\u([0-9a-fA-F]{4})/g, (match, code) => String.fromCharCode(parseInt(code, 16)))
                // Handle extended Unicode escape sequences (surrogate pairs)
                .replace(/\\u([0-9a-fA-F]{4})\\u([0-9a-fA-F]{4})/g, (match, high, low) => {
                    const highCode = parseInt(high, 16);
                    const lowCode = parseInt(low, 16);
                    if (highCode >= 0xD800 && highCode <= 0xDBFF && lowCode >= 0xDC00 && lowCode <= 0xDFFF) {
                        return String.fromCodePoint(((highCode & 0x3FF) << 10) + (lowCode & 0x3FF) + 0x10000);
                    }
                    return String.fromCharCode(highCode) + String.fromCharCode(lowCode);
                })
                // Handle HTML entities
                .replace(/&quot;/g, '"')
                .replace(/&amp;/g, '&')
                .replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>')
                .replace(/&nbsp;/g, ' ')
                .replace(/&#([0-9]+);/g, (match, numStr) => String.fromCodePoint(parseInt(numStr, 10)))
                .replace(/&#x([0-9a-fA-F]+);/g, (match, numStr) => String.fromCodePoint(parseInt(numStr, 16)))
                // Remove Pinterest branding
                .replace(/\s*-\s*Pinterest$/, '')
                .replace(/\s*\|\s*Pinterest$/, '')
                .replace(/\s*·\s*Pinterest$/, '')
                .trim();
            if (title === 'Pinterest' || title === '') {
                title = 'Pinterest Pin';
            }
        } else {
            title = 'Pinterest Pin';
        }
        
        // Clean up and decode description - handle Unicode and HTML entities
        if (description) {
            description = description
                // Handle standard Unicode escape sequences
                .replace(/\\u([0-9a-fA-F]{4})/g, (match, code) => String.fromCharCode(parseInt(code, 16)))
                // Handle extended Unicode escape sequences (surrogate pairs)
                .replace(/\\u([0-9a-fA-F]{4})\\u([0-9a-fA-F]{4})/g, (match, high, low) => {
                    const highCode = parseInt(high, 16);
                    const lowCode = parseInt(low, 16);
                    if (highCode >= 0xD800 && highCode <= 0xDBFF && lowCode >= 0xDC00 && lowCode <= 0xDFFF) {
                        return String.fromCodePoint(((highCode & 0x3FF) << 10) + (lowCode & 0x3FF) + 0x10000);
                    }
                    return String.fromCharCode(highCode) + String.fromCharCode(lowCode);
                })
                // Handle HTML entities
                .replace(/&quot;/g, '"')
                .replace(/&amp;/g, '&')
                .replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>')
                .replace(/&nbsp;/g, ' ')
                .replace(/&#([0-9]+);/g, (match, numStr) => String.fromCodePoint(parseInt(numStr, 10)))
                .replace(/&#x([0-9a-fA-F]+);/g, (match, numStr) => String.fromCodePoint(parseInt(numStr, 16)))
                // Handle escaped characters
                .replace(/\\n/g, ' ')
                .replace(/\\r/g, '')
                .replace(/\\"/g, '"')
                .replace(/\\t/g, ' ')
                .trim();
        }
        
        // Try to extract more specific data from page content
        const pinId = this.extractPinIdFromUrl(html) || this.extractPinIdFromUrl(imageUrl || '');
        
        // Try to find title in page content if meta title is generic
        if (title === 'Pinterest Pin' || title === 'Pinterest') {
            const contentTitleMatch = html.match(/<h1[^>]*>([^<]+)<\/h1>/);
            if (contentTitleMatch && contentTitleMatch[1] && contentTitleMatch[1].trim() !== '') {
                title = contentTitleMatch[1].trim();
            }
        }
        
        // Try to find description in page content if meta description is empty
        if (!description || description.trim() === '') {
            // Look for description in various HTML elements
            const descriptionPatterns = [
                /<meta[^>]*name=["']description["'][^>]*content=["']([^"']*)["']/i,
                /<p[^>]*class=["'][^"']*description[^"']*["'][^>]*>([^<]+)<\/p>/i,
                /<div[^>]*class=["'][^"']*description[^"']*["'][^>]*>([^<]+)<\/div>/i,
                /<span[^>]*class=["'][^"']*description[^"']*["'][^>]*>([^<]+)<\/span>/i,
                /<div[^>]*data-test-id=["']pin-description["'][^>]*>([^<]+)<\/div>/i,
                /<div[^>]*data-test-id=["']closeup-description["'][^>]*>([^<]+)<\/div>/i
            ];
            
            for (const pattern of descriptionPatterns) {
                const match = html.match(pattern);
                if (match && match[1] && match[1].trim() !== '') {
                    description = match[1]
                        // Handle standard Unicode escape sequences
                        .replace(/\\u([0-9a-fA-F]{4})/g, (match, code) => String.fromCharCode(parseInt(code, 16)))
                        // Handle extended Unicode escape sequences (surrogate pairs)
                        .replace(/\\u([0-9a-fA-F]{4})\\u([0-9a-fA-F]{4})/g, (match, high, low) => {
                            const highCode = parseInt(high, 16);
                            const lowCode = parseInt(low, 16);
                            if (highCode >= 0xD800 && highCode <= 0xDBFF && lowCode >= 0xDC00 && lowCode <= 0xDFFF) {
                                return String.fromCodePoint(((highCode & 0x3FF) << 10) + (lowCode & 0x3FF) + 0x10000);
                            }
                            return String.fromCharCode(highCode) + String.fromCharCode(lowCode);
                        })
                        // Handle HTML entities
                        .replace(/&quot;/g, '"')
                        .replace(/&amp;/g, '&')
                        .replace(/&lt;/g, '<')
                        .replace(/&gt;/g, '>')
                        .replace(/&nbsp;/g, ' ')
                        .replace(/&#([0-9]+);/g, (match, numStr) => String.fromCodePoint(parseInt(numStr, 10)))
                        .replace(/&#x([0-9a-fA-F]+);/g, (match, numStr) => String.fromCodePoint(parseInt(numStr, 16)))
                        // Handle escaped characters
                        .replace(/\\n/g, ' ')
                        .replace(/\\r/g, '')
                        .replace(/\\"/g, '"')
                        .replace(/\\t/g, ' ')
                        .trim();
                    if (description.length > 0) {
                        break;
                    }
                }
            }
        }
        
        const result = {
            title: title,
            description: description || '',
            imageUrl: imageUrl,
            pinId: pinId,
            boardName: '',
            userName: ''
        };
        
        logger.info(`[PINTEREST] Meta tags extraction result:`, {
            hasImage: !!imageUrl,
            hasTitle: !!title && title !== 'Pinterest Pin',
            hasDescription: !!description && description.trim() !== '',
            title: title,
            description: description && description.trim() !== '' ? description.substring(0, 100) + '...' : 'No description found',
            descriptionLength: description ? description.length : 0
        });
        return result;
    }

    extractPinIdFromUrl(html) {
        const match = html.match(/\/pin\/([0-9]+)/);
        return match ? match[1] : '';
    }

    async fetchBoardData(url) {
        // Placeholder for board data fetching
        return {
            title: 'Pinterest Board',
            description: '',
            boardName: '',
            userName: '',
            pinCount: 0,
            pins: []
        };
    }

    async fetchUserData(url) {
        // Placeholder for user data fetching
        return {
            title: 'Pinterest User',
            description: '',
            userName: '',
            pinCount: 0,
            boards: []
        };
    }

    async fetchSearchData(url) {
        // Placeholder for search data fetching
        return {
            query: '',
            results: []
        };
    }

    async downloadContent(data) {
        try {
            this.isDownloading = true;
            this.shouldStop = false;
            
            // Handle both old format (urls, saveLocation, settings) and new format (items, options, previewData)
            let items, saveLocation, settings;
            
            if (data.items && data.options) {
                // New format from UI
                items = data.items;
                saveLocation = data.options.downloadLocation;
                settings = data.options;
            } else {
                // Old format - convert to new format
                const { urls } = data;
                const urlList = Array.isArray(urls) ? urls : urls.split('\n').filter(url => url && url.trim());
                items = urlList.map((url, index) => ({
                    id: `item_${index}`,
                    title: `Pinterest Content ${index + 1}`,
                    url: url,
                    status: 'pending'
                }));
                saveLocation = data.saveLocation;
                settings = data.settings;
            }
            
            logger.info(`[PINTEREST] Starting download of ${items.length} items`);
            
            // Initialize queue with all items as pending
            const queue = items.map(item => ({ ...item, status: 'pending' }));
            
            // Emit initial progress
            this.emitProgress(0, items.length, 'Starting download...', queue);
            
            const results = [];
            
            for (let i = 0; i < items.length; i++) {
                if (this.shouldStop) {
                    logger.info('[PINTEREST] Download stopped by user');
                    break;
                }
                
                const item = items[i];
                const url = item.url || item.originalUrl || item.image_url;
                if (!url) continue;
                
                // Update item status to downloading
                queue[i].status = 'downloading';
                this.emitProgress(i, items.length, `Downloading ${item.title}...`, queue);
                
                try {
                    const result = await this.downloadSingleItem(url.trim(), saveLocation, settings);
                    results.push(result);
                    
                    // Update item status to completed
                    queue[i].status = 'completed';
                    this.emitProgress(i + 1, items.length, `Downloaded ${item.title}`, queue);
                    
                    // Emit item complete event
                    this.emitItemComplete(item, result);
                    
                } catch (error) {
                    logger.error(`[PINTEREST] Error downloading ${url}:`, error);
                    results.push({
                        url,
                        success: false,
                        error: error.message
                    });
                    
                    // Update item status to failed
                    queue[i].status = 'failed';
                    this.emitProgress(i + 1, items.length, `Failed to download ${item.title}`, queue);
                    
                    // Emit item error event
                    this.emitItemError(item, error);
                }
                
                // Add delay between downloads
                if (i < items.length - 1) {
                    await Utils.delay(1000);
                }
            }
            
            // Emit completion event
            const downloaded = results.filter(r => r.success).length;
            const failed = results.filter(r => !r.success).length;
            this.emitComplete({ downloaded, failed, total: items.length });
            
            return {
                success: true,
                downloaded,
                failed,
                results
            };
            
        } catch (error) {
            logger.error('[PINTEREST] Error in downloadContent:', error);
            this.emitError(error);
            throw error;
        } finally {
            this.isDownloading = false;
        }
    }

    async downloadSingleItem(url, saveLocation, settings) {
        try {
            const analysis = await this.analyzeUrl(url);
            
            if (!analysis.imageUrl) {
                throw new Error('No image URL found');
            }
            
            // Use simple filename generation
            const filename = this.generateSimpleFilename(analysis);
            const filePath = path.join(saveLocation, filename);
            
            // Download the image
            const response = await axios.get(analysis.imageUrl, {
                responseType: 'stream',
                headers: {
                    'User-Agent': this.getRandomUserAgent(),
                    'Referer': 'https://www.pinterest.com/'
                },
                timeout: 30000
            });
            
            // Save to file
            const writer = require('fs').createWriteStream(filePath);
            response.data.pipe(writer);
            
            await new Promise((resolve, reject) => {
                writer.on('finish', resolve);
                writer.on('error', reject);
            });
            
            // Get file size
            const stats = await fs.stat(filePath);
            
            // Save to database
            await this.saveToHistory({
                url,
                title: analysis.title,
                description: analysis.description,
                image_url: analysis.imageUrl,
                file_path: filePath,
                file_size: stats.size,
                pin_id: analysis.pinId,
                board_name: analysis.boardName,
                user_name: analysis.userName
            });
            
            return {
                url,
                success: true,
                filePath,
                fileSize: stats.size,
                title: analysis.title
            };
            
        } catch (error) {
            logger.error(`[PINTEREST] Error downloading single item ${url}:`, error);
            throw error;
        }
    }

    generateSimpleFilename(analysis) {
        const title = analysis.title ? Utils.sanitizeFilename(analysis.title) : 'pinterest-image';
        const pinId = analysis.pinId || 'unknown';
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        
        // Simple filename format: title_id_timestamp.jpg
        return `${title}_${pinId}_${timestamp}.jpg`;
    }

    async saveToHistory(data) {
        try {
            logger.info('[PINTEREST] Attempting to save to history:', JSON.stringify(data, null, 2));
            const result = await this.dbUtils.insert('pinterest_downloads', data);
            logger.info('[PINTEREST] Successfully saved to history. Insert result:', result);
            return result;
        } catch (error) {
            logger.error('[PINTEREST] Error saving to history:', error);
            throw error; // Re-throw to ensure calling code knows about the failure
        }
    }

    async getDownloadHistory() {
        try {
            logger.info('[PINTEREST] Querying download history from database...');
            const result = await this.dbUtils.select('pinterest_downloads', {
                orderBy: 'download_date DESC'
            });
            logger.info(`[PINTEREST] Retrieved ${result.length} items from database:`, result);
            return result;
        } catch (error) {
            logger.error('[PINTEREST] Error getting download history:', error);
            return [];
        }
    }

    async clearHistory() {
        try {
            // Use direct SQL query to delete all records
            await this.dbUtils.query('DELETE FROM pinterest_downloads');
            logger.info('[PINTEREST] History cleared successfully');
            return { success: true };
        } catch (error) {
            logger.error('[PINTEREST] Error clearing history:', error);
            return { success: false, error: error.message };
        }
    }

    async exportHistory(format) {
        try {
            const history = await this.getDownloadHistory();
            return await Utils.exportData(history, format, 'pinterest_downloads');
        } catch (error) {
            logger.error('[PINTEREST] Error exporting history:', error);
            throw error;
        }
    }

    async filterHistory(filters) {
        try {
            return await this.dbUtils.select('pinterest_downloads', filters, 'download_date DESC');
        } catch (error) {
            logger.error('[PINTEREST] Error filtering history:', error);
            return [];
        }
    }

    async deleteHistoryItem(id) {
        try {
            const result = await this.dbUtils.delete('pinterest_downloads', { id });
            logger.info(`[PINTEREST] History item ${id} deleted successfully`);
            return { success: true, affectedRows: result.affectedRows };
        } catch (error) {
            logger.error('[PINTEREST] Error deleting history item:', error);
            return { success: false, error: error.message };
        }
    }

    async openFileLocation(filePath) {
        try {
            await shell.showItemInFolder(filePath);
            return { success: true };
        } catch (error) {
            logger.error('[PINTEREST] Error opening file location:', error);
            throw error;
        }
    }

    async stopDownload() {
        this.shouldStop = true;
        logger.info('[PINTEREST] Download stop requested');
    }

    emitProgress(current, total, status = '', queue = []) {
        const percentage = Math.round((current / total) * 100);
        logger.info(`[PINTEREST] Progress: ${current}/${total} (${percentage}%) - ${status}`);
        
        // Emit to renderer process if available
        if (global.mainWindow && global.mainWindow.webContents) {
            logger.info(`[PINTEREST] 📊 Sending progress event to frontend: ${current}/${total}`);
            global.mainWindow.webContents.send('pinterest-download-progress', {
                current,
                total,
                percentage,
                status,
                queue
            });
        } else {
            logger.warn(`[PINTEREST] ⚠️ Cannot send progress event - mainWindow not available`);
        }
    }

    emitItemComplete(item, result) {
        logger.info(`[PINTEREST] Item completed: ${item.title}`);
        
        if (global.mainWindow && global.mainWindow.webContents) {
            global.mainWindow.webContents.send('pinterest-download-item-complete', {
                item,
                result
            });
        }
    }

    emitItemError(item, error) {
        logger.error(`[PINTEREST] Item failed: ${item.title} - ${error.message}`);
        
        if (global.mainWindow && global.mainWindow.webContents) {
            global.mainWindow.webContents.send('pinterest-download-item-error', {
                item,
                error: error.message
            });
        }
    }

    emitComplete(summary) {
        logger.info(`[PINTEREST] Download completed: ${summary.downloaded}/${summary.total} successful`);
        
        if (global.mainWindow && global.mainWindow.webContents) {
            global.mainWindow.webContents.send('pinterest-download-complete', summary);
        }
    }

    emitError(error) {
        logger.error(`[PINTEREST] Download error: ${error.message}`);
        
        if (global.mainWindow && global.mainWindow.webContents) {
            global.mainWindow.webContents.send('pinterest-download-error', {
                message: error.message
            });
        }
    }
}

module.exports = PinterestDownloader;