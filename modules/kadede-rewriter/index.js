// KaDeDe ReWriter Module Entry Point

const KaDeDeReWriter = require('./kadede-rewriter');
const path = require('path');
const fs = require('fs');
const Shared = require('../shared');
const Logger = Shared.Logger;

/**
 * Integrated KaDeDe ReWriter Module
 * Combines UI, logic, and configuration for the text rewriting module
 */
class KaDeDeReWriterModule {
  constructor() {
    this.moduleId = 'kadede-rewriter';
    this.isInitialized = false;
    this.rewriter = null;

    // Module configuration
    this.config = {
      uiPath: path.join(__dirname, 'ui.html'),
      name: 'KaDeDe ReWriter',
      version: '1.0.0',
      description: 'AI-powered text rewriting with multiple providers and styles',
      icon: 'fas fa-magic',

      // Default settings
      defaultSettings: {
        aiProvider: 'openai',
        model: 'gpt-4',
        writingMode: 'professional',
        tone: 'neutral',
        targetLanguage: 'en',
        lengthControl: 'maintain',
        preserveFormatting: false,
        improveGrammar: true,
        enhanceVocabulary: false,
        useCustomPrompt: false,
        customPrompt: '',
        maxRetries: 3,
        timeout: 30000,
      },
    };

    // Module statistics
    this.statistics = {
      totalRewrites: 0,
      wordsProcessed: 0,
      totalTime: 0,
      successfulRewrites: 0,
      failedRewrites: 0,
      averageProcessingTime: 0,
      successRate: 100,
    };

    // Processing history
    this.history = [];
    this.maxHistoryItems = 100;
  }

  loadHistory() {
    try {
      const historyPath = path.join(__dirname, '.history.json');
      if (fs.existsSync(historyPath)) {
        const data = fs.readFileSync(historyPath, 'utf8');
        this.history = JSON.parse(data);
      }
    } catch (error) {
      Logger.error('Error loading history:', error);
    }
  }

  saveHistory() {
    try {
      const historyPath = path.join(__dirname, '.history.json');
      fs.writeFileSync(
        historyPath,
        JSON.stringify(this.history.slice(0, this.maxHistoryItems), null, 2),
      );
    } catch (error) {
      Logger.error('Error saving history:', error);
    }
  }

  /**
   * Initialize the module
   */
  async initialize() {
    try {
      if (this.isInitialized) {
        return { success: true, message: 'Module already initialized' };
      }

      // Initialize the rewriter instance
      this.rewriter = new KaDeDeReWriter();
      await this.rewriter.initialize();

      // Load saved data
      this.loadStatistics();
      this.loadHistory();

      this.isInitialized = true;

      Logger.info('KaDeDe ReWriter module initialized successfully');
      return {
        success: true,
        message: 'KaDeDe ReWriter module initialized successfully',
        config: this.config,
      };
    } catch (error) {
      Logger.error('Failed to initialize KaDeDe ReWriter module:', error);
      return {
        success: false,
        message: `Initialization failed: ${error.message}`,
        error: error,
      };
    }
  }

  /**
   * Cleanup module resources
   */
  async cleanup() {
    try {
      if (this.rewriter) {
        await this.rewriter.cleanup();
        this.rewriter = null;
      }

      this.saveStatistics();
      this.saveHistory();

      this.isInitialized = false;

      Logger.info('Module cleaned up successfully');
      return { success: true, message: 'Module cleaned up successfully' };
    } catch (error) {
      Logger.error('Error during module cleanup:', error);
      return { success: false, message: `Cleanup failed: ${error.message}` };
    }
  }

  /**
   * Get module UI content
   */
  async getUI() {
    try {
      if (!fs.existsSync(this.config.uiPath)) {
        throw new Error(`UI file not found: ${this.config.uiPath}`);
      }

      const uiContent = fs.readFileSync(this.config.uiPath, 'utf8');
      return {
        success: true,
        content: uiContent,
        contentType: 'text/html',
      };
    } catch (error) {
      Logger.error('Error loading UI:', error);
      return {
        success: false,
        message: `Failed to load UI: ${error.message}`,
        content: '<div class="error">Failed to load ReWriter UI</div>',
      };
    }
  }

  /**
   * Handle module actions
   */
  async handleAction(action, data = {}) {
    try {
      Logger.info(`[KADEDE-REWRITER] Handling action: ${action}`);
      
      switch (action) {
        case 'launch':
          return await this.launch();
        
        case 'rewrite':
          return await this.handleRewrite(data);
        
        case 'get-history':
          return await this.handleGetHistory(data);
        
        case 'clear-history':
          return await this.handleClearHistory();
        
        case 'export-history':
          return await this.handleExportHistory(data);
        
        case 'get-statistics':
          return await this.handleGetStatistics();
        
        case 'update-settings':
          return await this.handleUpdateSettings(data);
        
        case 'get-settings':
          return await this.handleGetSettings();
        
        default:
          Logger.warn(`[KADEDE-REWRITER] Unknown action: ${action}`);
          return {
            success: false,
            error: `Unknown action: ${action}`
          };
      }
    } catch (error) {
      Logger.error(`[KADEDE-REWRITER] Error handling action '${action}':`, error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Launch the module
   */
  async launch() {
    try {
      Logger.info('[KADEDE-REWRITER] Launching KaDeDe ReWriter...');
      if (!this.isInitialized) {
        await this.initialize();
      }
      return {
        success: true,
        message: 'KaDeDe ReWriter launched successfully'
      };
    } catch (error) {
      Logger.error('[KADEDE-REWRITER] Failed to launch KaDeDe ReWriter:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Handle rewrite text action
   */
  async handleRewrite(data) {
    try {
      const { text, settings } = data;
      
      console.log('🔍 Backend received data:', { textType: typeof text, settingsType: typeof settings });
      console.log('🔍 Backend settings keys:', Object.keys(settings || {}));
      console.log('🔍 Backend settings values types:', Object.entries(settings || {}).map(([k,v]) => [k, typeof v]));

      if (!text || !text.trim()) {
        throw new Error('No text provided for rewriting');
      }

      if (text.length > 10000) {
        throw new Error('Text too long. Maximum 10,000 characters allowed.');
      }

      const startTime = Date.now();

      // Validate settings
      const validatedSettings = this.validateSettings(settings);
      console.log('🔍 Backend validated settings:', JSON.stringify(validatedSettings, null, 2));
      
      // Set AI provider if specified
      if (validatedSettings.aiProvider) {
        this.rewriter.setApiProvider(validatedSettings.aiProvider);
      }

      // Perform rewrite with API key
      const rewriteOptions = {
        ...validatedSettings,
        apiKey: validatedSettings.apiKey
      };
      
      const result = await this.rewriter.rewriteText(text, rewriteOptions);

      const processingTime = Date.now() - startTime;

      // Add to history
      const historyItem = {
        id: Date.now(),
        originalText: text,
        rewrittenText: result.rewrittenText,
        settings: validatedSettings,
        timestamp: new Date().toISOString(),
        processingTime: processingTime,
        confidence: result.confidence || 0.95,
      };

      this.addToHistory(historyItem);

      // Update statistics
      this.updateStatistics(text, processingTime, true);

      Logger.info('Text rewritten successfully');
      return {
        success: true,
        data: {
          rewrittenText: result.rewrittenText,
          confidence: result.confidence,
          processingTime: processingTime,
          historyId: historyItem.id,
        },
      };
    } catch (error) {
      Logger.error('Rewrite error:', error);

      // Update statistics for failed attempt
      if (data.text) {
        this.updateStatistics(data.text, 0, false);
      }

      // Create a serializable error object
      const serializableError = {
        message: error.message || 'Unknown error',
        name: error.name || 'Error',
        code: error.code || null,
        status: error.status || null,
        stack: error.stack ? error.stack.split('\n').slice(0, 10).join('\n') : null // Limit stack trace
      };

      return {
        success: false,
        message: error.message || 'Unknown error',
        error: serializableError,
      };
    }
  }

  /**
   * Handle get history action
   */
  async handleGetHistory(data = {}) {
    try {
      const { filter, search, limit = 50 } = data;

      let filteredHistory = [...this.history];

      // Apply date filter
      if (filter && filter !== 'all') {
        const now = new Date();
        const cutoff = new Date();

        switch (filter) {
          case 'today':
            cutoff.setHours(0, 0, 0, 0);
            break;
          case 'week':
            cutoff.setDate(now.getDate() - 7);
            break;
          case 'month':
            cutoff.setMonth(now.getMonth() - 1);
            break;
        }

        filteredHistory = filteredHistory.filter((item) => new Date(item.timestamp) >= cutoff);
      }

      // Apply search filter
      if (search && search.trim()) {
        const searchTerm = search.toLowerCase();
        filteredHistory = filteredHistory.filter(
          (item) =>
            item.originalText.toLowerCase().includes(searchTerm) ||
            item.rewrittenText.toLowerCase().includes(searchTerm) ||
            item.settings.writingMode.toLowerCase().includes(searchTerm),
        );
      }

      // Apply limit
      filteredHistory = filteredHistory.slice(0, limit);

      return {
        success: true,
        data: {
          history: filteredHistory,
          total: this.history.length,
          filtered: filteredHistory.length,
        },
      };
    } catch (error) {
      Logger.error('Error getting history:', error);
      return {
        success: false,
        message: `Failed to get history: ${error.message}`,
      };
    }
  }

  /**
   * Handle clear history action
   */
  async handleClearHistory() {
    try {
      this.history = [];
      this.saveHistory();

      return {
        success: true,
        message: 'History cleared successfully',
      };
    } catch (error) {
      Logger.error('Error clearing history:', error);
      return {
        success: false,
        message: `Failed to clear history: ${error.message}`,
      };
    }
  }

  /**
   * Handle export history action
   */
  async handleExportHistory(data = {}) {
    try {
      const { format = 'csv', filePath } = data;

      if (this.history.length === 0) {
        throw new Error('No history to export');
      }

      let exportData;
      let defaultFileName;

      if (format === 'csv') {
        exportData = this.createHistoryCSV();
        defaultFileName = `kadede-rewriter-history-${new Date().toISOString().split('T')[0]}.csv`;
      } else if (format === 'json') {
        exportData = JSON.stringify(this.history, null, 2);
        defaultFileName = `kadede-rewriter-history-${new Date().toISOString().split('T')[0]}.json`;
      } else {
        throw new Error('Unsupported export format');
      }

      const outputPath = filePath || path.join(process.cwd(), defaultFileName);
      fs.writeFileSync(outputPath, exportData, 'utf8');

      return {
        success: true,
        message: 'History exported successfully',
        data: {
          filePath: outputPath,
          itemCount: this.history.length,
          format: format,
        },
      };
    } catch (error) {
      Logger.error('Error exporting history:', error);
      return {
        success: false,
        message: `Failed to export history: ${error.message}`,
      };
    }
  }

  /**
   * Handle get statistics action
   */
  async handleGetStatistics() {
    try {
      return {
        success: true,
        data: { ...this.statistics },
      };
    } catch (error) {
      Logger.error('Error getting statistics:', error);
      return {
        success: false,
        message: `Failed to get statistics: ${error.message}`,
      };
    }
  }

  /**
   * Handle update settings action
   */
  async handleUpdateSettings(data) {
    try {
      const validatedSettings = this.validateSettings(data.settings);

      // Save settings (in a real implementation, this might save to a config file)
      this.config.defaultSettings = { ...this.config.defaultSettings, ...validatedSettings };

      return {
        success: true,
        message: 'Settings updated successfully',
        data: { settings: this.config.defaultSettings },
      };
    } catch (error) {
      Logger.error('Error updating settings:', error);
      return {
        success: false,
        message: `Failed to update settings: ${error.message}`,
      };
    }
  }

  /**
   * Handle get settings action
   */
  async handleGetSettings() {
    try {
      return {
        success: true,
        data: { settings: this.config.defaultSettings },
      };
    } catch (error) {
      Logger.error('Error getting settings:', error);
      return {
        success: false,
        message: `Failed to get settings: ${error.message}`,
      };
    }
  }

  /**
   * Get module metadata
   */
  getMetadata() {
    return {
      id: this.moduleId,
      name: this.config.name,
      version: this.config.version,
      description: this.config.description,
      icon: this.config.icon,
      isInitialized: this.isInitialized,
      features: [
        'Multiple AI providers (OpenAI, Anthropic, Google)',
        'Various writing modes (Academic, Professional, Creative, etc.)',
        'Multi-language support',
        'Tone adjustment',
        'Length control (expand/summarize)',
        'Custom prompts',
        'Processing history',
        'CSV export functionality',
        'Real-time progress tracking',
      ],
      dependencies: ['axios'],
      statistics: this.statistics,
    };
  }

  /**
   * Get module health status
   */
  async getHealthStatus() {
    try {
      const status = {
        isHealthy: true,
        isInitialized: this.isInitialized,
        lastError: null,
        statistics: this.statistics,
        memoryUsage: process.memoryUsage(),
        uptime: process.uptime(),
      };

      // Check if rewriter is available
      if (!this.rewriter) {
        status.isHealthy = false;
        status.lastError = 'Rewriter instance not available';
      }

      return status;
    } catch (error) {
      return {
        isHealthy: false,
        isInitialized: this.isInitialized,
        lastError: error.message,
        statistics: this.statistics,
      };
    }
  }

  // Helper methods

  validateSettings(settings) {
    // Create a clean validated object without spread operator to avoid serialization issues
    const validated = {
      aiProvider: 'openai',
      model: 'gpt-4',
      writingMode: 'professional',
      tone: 'neutral',
      targetLanguage: 'en',
      lengthControl: 'maintain',
      preserveFormatting: false,
      improveGrammar: true,
      enhanceVocabulary: false,
      useCustomPrompt: false,
      customPrompt: '',
      maxRetries: 3,
      timeout: 30000
    };

    if (settings) {
      // Validate AI provider
        const validProviders = ['openai', 'anthropic', 'google', 'google-free', 'groq', 'together', 'huggingface', 'local'];
        if (settings.aiProvider && validProviders.includes(settings.aiProvider)) {
            validated.aiProvider = settings.aiProvider;
        }
      
      // Validate and pass through API key
      if (settings.apiKey && typeof settings.apiKey === 'string') {
        validated.apiKey = settings.apiKey;
      }

      // Validate writing mode
      const validModes = [
        'academic',
        'professional',
        'creative',
        'casual',
        'formal',
        'technical',
        'marketing',
        'journalistic',
      ];
      if (settings.writingMode && validModes.includes(settings.writingMode)) {
        validated.writingMode = settings.writingMode;
      }

      // Validate tone
      const validTones = [
        'neutral',
        'friendly',
        'authoritative',
        'persuasive',
        'empathetic',
        'confident',
      ];
      if (settings.tone && validTones.includes(settings.tone)) {
        validated.tone = settings.tone;
      }

      // Validate target language
      const validLanguages = ['en', 'id', 'es', 'fr', 'de', 'zh', 'ja', 'ko'];
      if (settings.targetLanguage && validLanguages.includes(settings.targetLanguage)) {
        validated.targetLanguage = settings.targetLanguage;
      }

      // Validate length control
      const validLengthControls = ['maintain', 'expand', 'summarize', 'detailed'];
      if (settings.lengthControl && validLengthControls.includes(settings.lengthControl)) {
        validated.lengthControl = settings.lengthControl;
      }

      // Copy boolean settings
      ['preserveFormatting', 'improveGrammar', 'enhanceVocabulary', 'useCustomPrompt'].forEach(
        (key) => {
          if (typeof settings[key] === 'boolean') {
            validated[key] = settings[key];
          }
        },
      );

      // Copy string settings
      ['model', 'customPrompt'].forEach((key) => {
        if (typeof settings[key] === 'string') {
          validated[key] = settings[key];
        }
      });

      // Copy numeric settings
      ['maxRetries', 'timeout'].forEach((key) => {
        if (typeof settings[key] === 'number' && settings[key] > 0) {
          validated[key] = settings[key];
        }
      });
    }

    return validated;
  }

  addToHistory(item) {
    this.history.unshift(item);

    // Keep only the most recent items
    if (this.history.length > this.maxHistoryItems) {
      this.history = this.history.slice(0, this.maxHistoryItems);
    }

    this.saveHistory();
  }

  updateStatistics(inputText, processingTime, success) {
    this.statistics.totalRewrites++;
    this.statistics.totalTime += processingTime;

    if (success) {
      this.statistics.successfulRewrites++;
      const wordCount = inputText.trim().split(/\s+/).length;
      this.statistics.wordsProcessed += wordCount;
    } else {
      this.statistics.failedRewrites++;
    }

    // Calculate derived statistics
    this.statistics.averageProcessingTime =
      this.statistics.totalRewrites > 0
        ? Math.round(this.statistics.totalTime / this.statistics.totalRewrites)
        : 0;

    this.statistics.successRate =
      this.statistics.totalRewrites > 0
        ? Math.round((this.statistics.successfulRewrites / this.statistics.totalRewrites) * 100)
        : 100;

    this.saveStatistics();
  }

  createHistoryCSV() {
    const headers = [
      'Timestamp',
      'Writing Mode',
      'AI Provider',
      'Target Language',
      'Original Text',
      'Rewritten Text',
      'Processing Time (ms)',
      'Confidence',
    ];
    const rows = [headers.join(',')];

    this.history.forEach((item) => {
      const row = [
        item.timestamp,
        item.settings.writingMode,
        item.settings.aiProvider,
        item.settings.targetLanguage,
        `"${item.originalText.replace(/"/g, '""')}"`,
        `"${item.rewrittenText.replace(/"/g, '""')}"`,
        item.processingTime,
        item.confidence || 'N/A',
      ];
      rows.push(row.join(','));
    });

    return rows.join('\n');
  }

  saveStatistics() {
    // In a real implementation, this would save to a persistent storage
    // For now, we'll use a simple file-based approach
    try {
      const statsPath = path.join(__dirname, '.statistics.json');
      fs.writeFileSync(statsPath, JSON.stringify(this.statistics, null, 2));
    } catch (error) {
      Logger.error('Error saving statistics:', error);
    }
  }

  loadStatistics() {
    try {
      const statsPath = path.join(__dirname, '.statistics.json');
      if (fs.existsSync(statsPath)) {
        const data = fs.readFileSync(statsPath, 'utf8');
        const savedStats = JSON.parse(data);
        this.statistics = { ...this.statistics, ...savedStats };
      }
    } catch (error) {
      Logger.error('Error loading statistics:', error);
    }
  }
}

module.exports = KaDeDeReWriterModule;
