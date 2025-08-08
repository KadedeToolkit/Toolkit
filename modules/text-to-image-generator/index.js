// Text to Image Generator Module - Main Entry Point
const { EventEmitter } = require('events');
const path = require('path');
const fs = require('fs').promises;
const { Logger } = require('../shared');

// Override module type for compatibility with KaDeDe Toolkit
if (typeof module !== 'undefined' && module.exports) {
  // Running in CommonJS environment
}

/**
 * Text to Image Generator Module for KaDeDe Toolkit
 * Provides AI-powered text to image generation capabilities
 * using Google Gemini and Stability AI services
 */
class TextToImageGeneratorModule extends EventEmitter {
  constructor() {
    super();
    this.name = 'Text to Image Generator';
    this.version = '1.0.0';
    this.isInitialized = false;
    this.config = {
      supportedFormats: ['png', 'jpg', 'jpeg', 'webp'],
      maxFileSize: 1024 * 1024 * 10, // 10MB
      aspectRatios: ['16:9', '9:16', '4:3', '3:4', '1:1'],
    };
    this.statistics = {
      imagesGenerated: 0,
      promptsProcessed: 0,
      totalGenerationTime: 0,
      lastUsed: null,
    };
  }

  /**
   * Initialize the Text to Image Generator module
   */
  async initialize() {
    try {
      Logger.info('Initializing Text to Image Generator module...');

      // Load saved statistics if available
      await this.loadStatistics();

      // Set initialization flag
      this.isInitialized = true;

      Logger.info('Text to Image Generator module initialized successfully');

      return {
        success: true,
        message: 'Text to Image Generator module initialized successfully',
      };
    } catch (error) {
      Logger.error('Failed to initialize Text to Image Generator module:', error);
      throw error;
    }
  }

  /**
   * Cleanup module resources
   */
  async cleanup() {
    try {
      Logger.info('Cleaning up Text to Image Generator module...');

      // Save statistics before cleanup
      await this.saveStatistics();

      // Reset state
      this.isInitialized = false;

      Logger.info('Text to Image Generator module cleaned up successfully');

      return {
        success: true,
        message: 'Text to Image Generator module cleaned up successfully',
      };
    } catch (error) {
      Logger.error('Error during Text to Image Generator module cleanup:', error);
      throw error;
    }
  }

  /**
   * Get module UI content
   */
  async getUI() {
    try {
      const uiPath = path.join(__dirname, 'ui.html');
      const uiContent = await fs.readFile(uiPath, 'utf8');

      return {
        success: true,
        content: uiContent,
        scripts: [],
        styles: [],
      };
    } catch (error) {
      Logger.error('Error loading Text to Image Generator UI:', error);
      return {
        success: false,
        message: error.message,
        content: '<div class="error">Failed to load Text to Image Generator UI</div>',
      };
    }
  }

  /**
   * Handle module actions
   */
  async handleAction(action, data) {
    try {
      switch (action) {
        case 'generate-image':
          return await this.generateImage(data);
        case 'generate-prompts':
          return await this.generatePrompts(data);
        case 'get-statistics':
          return await this.getStatistics();
        default:
          throw new Error(`Unknown action: ${action}`);
      }
    } catch (error) {
      Logger.error(`Error handling action ${action}:`, error);
      throw error;
    }
  }

  /**
   * Generate image from text prompt
   */
  async generateImage(data) {
    try {
      const startTime = Date.now();
      
      // Update statistics
      this.statistics.imagesGenerated++;
      this.statistics.lastUsed = new Date().toISOString();
      
      const processingTime = Date.now() - startTime;
      this.statistics.totalGenerationTime += processingTime;
      
      await this.saveStatistics();
      
      return {
        success: true,
        message: 'Image generated successfully',
        processingTime,
      };
    } catch (error) {
      Logger.error('Error generating image:', error);
      throw error;
    }
  }

  /**
   * Generate prompts from script
   */
  async generatePrompts(data) {
    try {
      const startTime = Date.now();
      
      // Update statistics
      this.statistics.promptsProcessed++;
      this.statistics.lastUsed = new Date().toISOString();
      
      const processingTime = Date.now() - startTime;
      this.statistics.totalGenerationTime += processingTime;
      
      await this.saveStatistics();
      
      return {
        success: true,
        message: 'Prompts generated successfully',
        processingTime,
      };
    } catch (error) {
      Logger.error('Error generating prompts:', error);
      throw error;
    }
  }

  /**
   * Get module statistics
   */
  async getStatistics() {
    return {
      success: true,
      data: this.statistics,
    };
  }

  /**
   * Load statistics from file
   */
  async loadStatistics() {
    try {
      const statsPath = path.join(__dirname, '.statistics.json');
      const statsData = await fs.readFile(statsPath, 'utf8');
      this.statistics = { ...this.statistics, ...JSON.parse(statsData) };
      Logger.info('Text to Image Generator statistics loaded successfully');
    } catch (error) {
      // File doesn't exist or is corrupted, use default statistics
      Logger.info('No existing statistics found, using defaults');
    }
  }

  /**
   * Save statistics to file
   */
  async saveStatistics() {
    try {
      const statsPath = path.join(__dirname, '.statistics.json');
      await fs.writeFile(statsPath, JSON.stringify(this.statistics, null, 2));
      Logger.info('Text to Image Generator statistics saved successfully');
    } catch (error) {
      Logger.error('Error saving Text to Image Generator statistics:', error);
    }
  }

  /**
   * Get module metadata
   */
  getMetadata() {
    return {
      name: this.name,
      version: this.version,
      description: 'AI-powered text to image generation module',
      author: 'KaDeDe',
      isInitialized: this.isInitialized,
      supportedProviders: ['Gemini', 'Stability AI'],
      features: [
        'Text to image generation',
        'Prompt enhancement',
        'Multiple aspect ratios',
        'Batch processing',
        'Image style analysis',
        'File upload support'
      ],
      permissions: ['text_to_image_generator'],
      category: 'AI Tools'
    };
  }

  /**
   * Get module health status
   */
  getHealthStatus() {
    return {
      name: this.name,
      version: this.version,
      initialized: this.isInitialized,
      status: this.isInitialized ? 'healthy' : 'not initialized',
      statistics: this.statistics,
    };
  }
}

module.exports = TextToImageGeneratorModule;