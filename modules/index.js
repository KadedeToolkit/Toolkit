// KaDeDe Toolkit Modules - Main Entry Point
// This file provides centralized access to all integrated modules

const CloudUploaderModule = require('./cloud-uploader');
const KaDeDeReWriterModule = require('./kadede-rewriter');
const VideoEditorModule = require('./video-editor');
const InstagramDownloaderModule = require('./instagram-downloader');
const PinterestDownloaderModule = require('./pinterest-downloader');
const FacebookDownloaderModule = require('./facebook-downloader/index');
const TextToImageGeneratorModule = require('./text-to-image-generator');
const Shared = require('./shared');
const Logger = Shared.Logger;

/**
 * Module Manager for KaDeDe Toolkit
 * Manages all integrated modules and provides centralized access
 */
class ModuleManager {
  constructor() {
    this.modules = new Map();
    this.isInitialized = false;
  }

  /**
   * Initialize all modules
   */
  async initialize() {
    try {
      if (this.isInitialized) {
        return { success: true, message: 'Modules already initialized' };
      }

      // Create module instances
      const cloudUploader = new CloudUploaderModule();
      const kaDeDeReWriter = new KaDeDeReWriterModule();
      const videoEditor = new VideoEditorModule();
      const instagramDownloader = new InstagramDownloaderModule();
      const pinterestDownloader = new PinterestDownloaderModule();
      const facebookDownloader = new FacebookDownloaderModule();
      const textToImageGenerator = new TextToImageGeneratorModule();

      // Initialize all modules
      const initResults = await Promise.allSettled([
        cloudUploader.initialize(),
        kaDeDeReWriter.initialize(),
        videoEditor.initialize(),
        instagramDownloader.initialize(),
        pinterestDownloader.initialize(),
        facebookDownloader.initialize(),
        textToImageGenerator.initialize(),
      ]);

      // Store initialized modules
      this.modules.set('cloud-uploader', cloudUploader);
      this.modules.set('kadede-rewriter', kaDeDeReWriter);
      this.modules.set('video-editor', videoEditor);
      this.modules.set('instagram-downloader', instagramDownloader);
      this.modules.set('pinterest-downloader', pinterestDownloader);
      this.modules.set('facebook-downloader', facebookDownloader);
      this.modules.set('text-to-image-generator', textToImageGenerator);

      // Check initialization results
      const failedModules = [];
      initResults.forEach((result, index) => {
        const moduleNames = [
          'cloud-uploader',
          'kadede-rewriter',
          'video-editor',
          'instagram-downloader',
          'pinterest-downloader',
          'facebook-downloader',
          'text-to-image-generator',
        ];
        if (result.status === 'rejected') {
          failedModules.push({
            name: moduleNames[index],
            error: result.reason,
          });
          Logger.error(`Module ${moduleNames[index]} failed to initialize:`, result.reason);
        }
      });

      this.isInitialized = true;

      if (failedModules.length > 0) {
        Logger.warn('Some modules failed to initialize:', failedModules);
        return {
          success: true,
          message: `${this.modules.size - failedModules.length}/${this.modules.size} modules initialized`,
          failedModules: failedModules,
        };
      }

      Logger.info('All KaDeDe Toolkit modules initialized successfully');
      return {
        success: true,
        message: 'All modules initialized successfully',
        moduleCount: this.modules.size,
      };
    } catch (error) {
      Logger.error('Failed to initialize modules:', error);
      return {
        success: false,
        message: `Module initialization failed: ${error.message}`,
        error: error,
      };
    }
  }

  /**
   * Cleanup all modules
   */
  async cleanup() {
    try {
      const cleanupPromises = [];

      for (const [name, module] of this.modules) {
        if (module && typeof module.cleanup === 'function') {
          cleanupPromises.push(
            module.cleanup().catch((error) => {
              Logger.error(`Error cleaning up module ${name}:`, error);
              return { success: false, error: error };
            }),
          );
        }
      }

      await Promise.all(cleanupPromises);

      this.modules.clear();
      this.isInitialized = false;

      Logger.info('All modules cleaned up successfully');
      return { success: true, message: 'All modules cleaned up successfully' };
    } catch (error) {
      Logger.error('Error during module cleanup:', error);
      return { success: false, message: `Cleanup failed: ${error.message}` };
    }
  }

  /**
   * Get module by name
   */
  getModule(moduleName) {
    return this.modules.get(moduleName) || null;
  }

  /**
   * Get all modules
   */
  getAllModules() {
    const moduleData = {};
    for (const [name, module] of this.modules) {
      moduleData[name] = {
        metadata: module.getMetadata(),
        isInitialized: module.isInitialized,
      };
    }
    return moduleData;
  }

  /**
   * Handle module action
   */
  async handleModuleAction(moduleName, action, data = {}) {
    try {
      Logger.info(`🔧 ModuleManager handleModuleAction called - Module: ${moduleName}, Action: ${action}`);
      Logger.info(`📦 ModuleManager action data:`, data);
      
      const module = this.getModule(moduleName);
      if (!module) {
        Logger.error(`❌ Module '${moduleName}' not found`);
        throw new Error(`Module '${moduleName}' not found`);
      }

      if (!module.isInitialized) {
        Logger.error(`❌ Module '${moduleName}' is not initialized`);
        throw new Error(`Module '${moduleName}' is not initialized`);
      }

      // Route action to module's handleAction method
      if (typeof module.handleAction !== 'function') {
        Logger.error(`❌ Module '${moduleName}' does not support action handling`);
        throw new Error(`Module '${moduleName}' does not support action handling`);
      }

      Logger.info(`✅ Calling handleAction on module '${moduleName}' with action '${action}'`);
      const result = await module.handleAction(action, data);
      Logger.info(`📤 Module '${moduleName}' handleAction result:`, result);
      return result;
    } catch (error) {
      Logger.error(`Error handling action '${action}' for module '${moduleName}':`, error);
      return {
        success: false,
        message: error.message,
        error: error,
      };
    }
  }

  /**
   * Get module UI
   */
  async getModuleUI(moduleName) {
    try {
      const module = this.getModule(moduleName);
      if (!module) {
        throw new Error(`Module '${moduleName}' not found`);
      }

      return await module.getUI();
    } catch (error) {
      Logger.error(`Error getting UI for module '${moduleName}':`, error);
      return {
        success: false,
        message: error.message,
        content: `<div class="error">Failed to load ${moduleName} UI</div>`,
      };
    }
  }

  /**
   * Get system health status
   */
  async getSystemHealth() {
    try {
      const health = {
        isHealthy: true,
        timestamp: new Date().toISOString(),
        moduleCount: this.modules.size,
        isInitialized: this.isInitialized,
        modules: {},
      };

      for (const [name, module] of this.modules) {
        try {
          const moduleHealth = await module.getHealthStatus();
          health.modules[name] = moduleHealth;

          if (!moduleHealth.isHealthy) {
            health.isHealthy = false;
          }
        } catch (error) {
          health.modules[name] = {
            isHealthy: false,
            error: error.message,
          };
          health.isHealthy = false;
        }
      }

      return health;
    } catch (error) {
      return {
        isHealthy: false,
        error: error.message,
        timestamp: new Date().toISOString(),
      };
    }
  }
}

// Create singleton instance
const moduleManager = new ModuleManager();

module.exports = {
  moduleManager,
  InstagramDownloaderModule,
  CloudUploaderModule,
  KaDeDeReWriterModule,
  PinterestDownloaderModule,
  FacebookDownloaderModule,
  TextToImageGeneratorModule,
  initialize: () => moduleManager.initialize(),
  cleanup: () => moduleManager.cleanup(),
  getModule: (name) => moduleManager.getModule(name),
  getAllModules: () => moduleManager.getAllModules(),
  handleAction: (moduleName, action, data) =>
    moduleManager.handleModuleAction(moduleName, action, data),
  getModuleUI: (moduleName) => moduleManager.getModuleUI(moduleName),
  getSystemHealth: () => moduleManager.getSystemHealth(),
};
