// Video Editor Module - Main Entry Point
const { EventEmitter } = require('events');
const path = require('path');
const fs = require('fs').promises;
const { Logger } = require('../shared');

/**
 * Video Editor Module for KaDeDe Toolkit
 * Provides video editing capabilities including metadata operations,
 * format conversion, and various video processing tasks
 */
class VideoEditorModule extends EventEmitter {
  constructor() {
    super();
    this.name = 'Video Editor';
    this.version = '1.0.0';
    this.isInitialized = false;
    this.config = {
      supportedFormats: ['mp4', 'avi', 'mov', 'mkv', 'wmv', 'flv', 'webm'],
      maxFileSize: 1024 * 1024 * 1024 * 2, // 2GB
      outputFormats: ['mp4', 'avi', 'mov', 'mkv'],
    };
    this.statistics = {
      videosProcessed: 0,
      totalProcessingTime: 0,
      lastUsed: null,
    };
  }

  /**
   * Initialize the Video Editor module
   */
  async initialize() {
    try {
      Logger.info('Initializing Video Editor module...');

      // Load saved statistics if available
      await this.loadStatistics();

      // Set initialization flag
      this.isInitialized = true;

      Logger.info('Video Editor module initialized successfully');

      return {
        success: true,
        message: 'Video Editor module initialized successfully',
      };
    } catch (error) {
      Logger.error('Failed to initialize Video Editor module:', error);
      throw error;
    }
  }

  /**
   * Cleanup module resources
   */
  async cleanup() {
    try {
      Logger.info('Cleaning up Video Editor module...');

      // Save statistics before cleanup
      await this.saveStatistics();

      // Reset state
      this.isInitialized = false;

      Logger.info('Video Editor module cleaned up successfully');

      return {
        success: true,
        message: 'Video Editor module cleaned up successfully',
      };
    } catch (error) {
      Logger.error('Error during Video Editor module cleanup:', error);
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
        styles: ['modules/video-editor/styles.css'],
      };
    } catch (error) {
      Logger.error('Error loading Video Editor UI:', error);
      return {
        success: false,
        message: error.message,
        content: '<div class="error">Failed to load Video Editor UI</div>',
      };
    }
  }

  /**
   * Handle module actions
   */
  async handleAction(action, data = {}) {
    try {
      Logger.info(`Video Editor handling action: ${action}`);

      switch (action) {
        case 'process-video':
          return await this.processVideo(data);
        case 'process-video-sequential':
          return await this.processVideoSequential(data);
        case 'check-metadata':
          // Handle check-metadata action directly
          Logger.info('check-metadata action called with data:', data);
          const metadataResult = await this.checkVideoMetadata(data.filePath);
          Logger.info('checkVideoMetadata result:', metadataResult);
          if (metadataResult.success) {
            const response = {
              success: true,
              message: 'Metadata extracted successfully',
              metadata: metadataResult.metadata,
            };
            Logger.info('Returning success response:', response);
            return response;
          } else {
            const response = {
              success: false,
              message: metadataResult.error || 'Failed to extract metadata',
            };
            Logger.info('Returning error response:', response);
            return response;
          }
        case 'remove-metadata':
          // Handle remove-metadata action directly
          Logger.info('remove-metadata action called with data:', data);
          const removeResult = await this.removeVideoMetadata(data.filePath, data.outputPath);
          Logger.info('removeVideoMetadata result:', removeResult);
          if (removeResult.success) {
            const response = {
              success: true,
              message: 'Metadata removed successfully',
              outputPath: removeResult.outputPath,
            };
            Logger.info('Returning success response:', response);
            return response;
          } else {
            const response = {
              success: false,
              message: removeResult.error || 'Failed to remove metadata',
            };
            Logger.info('Returning error response:', response);
            return response;
          }
        case 'get-metadata':
          return await this.getVideoMetadata(data);
        case 'get-statistics':
          return this.getStatistics();
        case 'reset-statistics':
          return await this.resetStatistics();
        case 'scan-folder':
          return await this.scanFolder(data);
        default:
          throw new Error(`Unknown action: ${action}`);
      }
    } catch (error) {
      Logger.error(`Error handling Video Editor action '${action}':`, error);
      return {
        success: false,
        message: error.message,
        error: error,
      };
    }
  }

  /**
   * Get module metadata
   */
  getMetadata() {
    return {
      name: this.name,
      version: this.version,
      description: 'Video editing and processing module',
      author: 'KaDeDe',
      isInitialized: this.isInitialized,
      supportedFormats: this.config.supportedFormats,
      features: [
        'Video metadata extraction',
        'Metadata removal',
        'Audio operations',
        'Video resizing',
        'Video overlay',
        'Video splitting',
        'Image extraction',
        'Watermark addition',
      ],
    };
  }

  /**
   * Process video based on operation type
   */
  async processVideo(data) {
    try {
      const { operation, filePath, options = {} } = data;
      const fs = require('fs').promises;
      const path = require('path');
      const ffmpeg = require('fluent-ffmpeg');

      // Update statistics
      this.statistics.videosProcessed++;
      this.statistics.lastUsed = new Date().toISOString();

      // Emit processing start event
      this.emit('processing-start', { operation, filePath });

      // Handle metadata check operation specially
      if (operation === 'check-metadata') {
        try {
          const metadataResult = await this.checkVideoMetadata(filePath);

          if (metadataResult.success) {
            Logger.info(`Video ${operation} completed (metadata extracted)`);

            // Emit processing complete event
            this.emit('processing-complete', { operation, filePath, success: true });

            return {
              success: true,
              message: `Video ${operation} completed successfully`,
              metadata: metadataResult.metadata,
              outputPath: filePath,
            };
          } else {
            Logger.error('Metadata extraction failed:', metadataResult.error);
            throw new Error(`Failed to extract metadata: ${metadataResult.error}`);
          }
        } catch (metadataError) {
          Logger.error('Error extracting metadata:', metadataError);
          throw new Error(`Failed to extract metadata: ${metadataError.message}`);
        }
      }

      // If outputPath is provided, process the video with FFmpeg
      if (options.outputPath && options.outputPath !== filePath) {
        try {
          // Ensure output directory exists
          const outputDir = path.dirname(options.outputPath);
          await fs.mkdir(outputDir, { recursive: true });

          // Process video based on operation type
          await this.processVideoWithFFmpeg(operation, filePath, options.outputPath, options);

          Logger.info(`Video ${operation} completed and saved to: ${options.outputPath}`);
        } catch (processError) {
          Logger.error('Error processing video:', processError);
          throw new Error(`Failed to process video: ${processError.message}`);
        }
      } else {
        // If no output path, just return success for other operations
        Logger.info(`Video ${operation} completed (no output file required)`);
      }

      // Emit processing complete event
      this.emit('processing-complete', { operation, filePath, success: true });

      return {
        success: true,
        message: `Video ${operation} completed successfully`,
        outputPath: options.outputPath || filePath,
      };
    } catch (error) {
      this.emit('processing-error', { error: error.message });
      throw error;
    }
  }

  /**
   * Configure FFmpeg paths for both development and production environments
   */
  setupFFmpegPaths(ffmpeg) {
    try {
      const { app } = require('electron');
      const path = require('path');
      const fs = require('fs');
      
      if (app && app.isPackaged) {
        // Production environment - try multiple path strategies
        const strategies = [
          // Strategy 1: extraResources
          {
            ffmpegPath: path.join(process.resourcesPath, 'ffmpeg-installer', 'win32-x64', 'ffmpeg.exe'),
            ffprobePath: path.join(process.resourcesPath, 'ffprobe-installer', 'win32-x64', 'ffprobe.exe')
          },
          // Strategy 2: app.asar.unpacked
          {
            ffmpegPath: path.join(process.resourcesPath, 'app.asar.unpacked', 'node_modules', '@ffmpeg-installer', 'win32-x64', 'ffmpeg.exe'),
            ffprobePath: path.join(process.resourcesPath, 'app.asar.unpacked', 'node_modules', '@ffprobe-installer', 'win32-x64', 'ffprobe.exe')
          }
        ];
        
        for (const strategy of strategies) {
          if (fs.existsSync(strategy.ffmpegPath) && fs.existsSync(strategy.ffprobePath)) {
            Logger.info('Setting FFmpeg paths for production:', strategy);
            ffmpeg.setFfmpegPath(strategy.ffmpegPath);
            ffmpeg.setFfprobePath(strategy.ffprobePath);
            return true;
          }
        }
        
        throw new Error('FFmpeg binaries not found in production environment');
      } else {
        // Development environment - use normal paths
        const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path;
        const ffprobePath = require('@ffprobe-installer/ffprobe').path;
        
        Logger.info('Setting FFmpeg paths for development:', { ffmpegPath, ffprobePath });
        ffmpeg.setFfmpegPath(ffmpegPath);
        ffmpeg.setFfprobePath(ffprobePath);
      }
      
      return true;
    } catch (pathError) {
      Logger.error('Error setting FFmpeg paths:', pathError);
      // Fallback to default paths
      try {
        const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path;
        const ffprobePath = require('@ffprobe-installer/ffprobe').path;
        ffmpeg.setFfmpegPath(ffmpegPath);
        ffmpeg.setFfprobePath(ffprobePath);
        Logger.info('Using fallback FFmpeg paths');
        return true;
      } catch (fallbackError) {
        Logger.error('Failed to set FFmpeg paths even with fallback:', fallbackError);
        throw new Error('FFmpeg not available: ' + fallbackError.message);
      }
    }
  }

  /**
   * Process video with FFmpeg based on operation type
   */
  async processVideoWithFFmpeg(operation, inputPath, outputPath, options = {}) {
    return new Promise(async (resolve, reject) => {
      const ffmpeg = require('fluent-ffmpeg');
      
      // Configure FFmpeg paths using helper function
      try {
        this.setupFFmpegPaths(ffmpeg);
      } catch (error) {
        reject(error);
        return;
      }

      let command = ffmpeg(inputPath);
      let startTime = Date.now();

      switch (operation) {
        case 'check-metadata':
          // For metadata check, we'll use ffprobe instead of ffmpeg
          try {
            const result = await this.checkVideoMetadata(inputPath);
            resolve(result);
            return;
          } catch (error) {
            reject(error);
            return;
          }

        case 'remove-audio':
          command = command.noAudio();
          break;

        case 'remove-metadata':
          command = command.outputOptions(['-map_metadata', '-1']);
          break;

        case 'add-audio':
          if (options.audioPath) {
            const addedVolume = options.addedAudioVolume || 1;
            const originalVolume = options.originalAudioVolume || 1;

            // Get video and audio metadata to compare durations
            try {
              const videoMetadata = await this.extractVideoMetadata(inputPath);
              const audioMetadata = await this.extractVideoMetadata(options.audioPath);

              const videoDuration = videoMetadata.format
                ? videoMetadata.format.duration
                : videoMetadata.duration;
              const audioDuration = audioMetadata.format
                ? audioMetadata.format.duration
                : audioMetadata.duration;
              const hasVideoAudio = videoMetadata.audio !== null;

              Logger.info(`Video duration: ${videoDuration}s, Audio duration: ${audioDuration}s`);

              if (hasVideoAudio) {
                // Video has audio - mix with new audio
                let audioFilter;

                if (audioDuration < videoDuration) {
                  // Audio is shorter - loop it to match video duration
                  Logger.info('Audio is shorter than video, will loop audio');
                  // Calculate how many times we need to loop the audio
                  const loopCount = Math.ceil(videoDuration / audioDuration) - 1;
                  audioFilter = `[0:a]volume=${originalVolume}[a0];[1:a]aloop=loop=${loopCount}:size=2e+09,volume=${addedVolume}[a1];[a0][a1]amix=inputs=2:duration=longest:dropout_transition=3`;
                  command = command
                    .input(options.audioPath)
                    .complexFilter(audioFilter)
                    .audioCodec('aac');
                } else {
                  // Audio is same length or longer - trim audio to match video duration
                  Logger.info(
                    'Audio is longer than video, will trim audio to match video duration',
                  );
                  audioFilter = `[0:a]volume=${originalVolume}[a0];[1:a]atrim=duration=${videoDuration},volume=${addedVolume}[a1];[a0][a1]amix=inputs=2:duration=longest:dropout_transition=3`;
                  command = command
                    .input(options.audioPath)
                    .complexFilter(audioFilter)
                    .audioCodec('aac');
                }
              } else {
                // Video has no audio - add the new audio
                if (audioDuration < videoDuration) {
                  // Audio is shorter - loop it to match video duration
                  Logger.info('Video has no audio, audio is shorter, will loop audio');
                  // Calculate how many times we need to loop the audio
                  const loopCount = Math.ceil(videoDuration / audioDuration) - 1;
                  command = command
                    .input(options.audioPath)
                    .outputOptions([
                      '-c:v copy',
                      '-c:a aac',
                      `-filter:a aloop=loop=${loopCount}:size=2e+09,volume=${addedVolume}`,
                      '-map 0:v:0',
                      '-map 1:a:0',
                      '-shortest',
                    ]);
                } else {
                  // Audio is same length or longer - trim audio to match video duration
                  Logger.info(
                    'Video has no audio, audio is longer - trimming audio to match video duration',
                  );
                  command = command
                    .input(options.audioPath)
                    .outputOptions([
                      '-c:v copy',
                      '-c:a aac',
                      `-filter:a atrim=duration=${videoDuration},volume=${addedVolume}`,
                      '-map 0:v:0',
                      '-map 1:a:0',
                      '-shortest',
                    ]);
                }
              }
            } catch (metadataError) {
              Logger.warn(
                'Could not check audio/video metadata, using fallback:',
                metadataError.message,
              );
              // Fallback: assume no audio and add the new audio, limit to video duration
              // Get video duration for fallback case
              try {
                const videoMetadata = await this.extractVideoMetadata(inputPath);
                const videoDuration = videoMetadata.format
                  ? videoMetadata.format.duration
                  : videoMetadata.duration;

                command = command
                  .input(options.audioPath)
                  .outputOptions([
                    '-c:v copy',
                    '-c:a aac',
                    `-filter:a volume=${addedVolume}`,
                    '-map 0:v:0',
                    '-map 1:a:0',
                    '-shortest',
                  ]);
              } catch (fallbackError) {
                Logger.warn(
                  'Could not get video duration for fallback, using shortest option:',
                  fallbackError.message,
                );
                command = command
                  .input(options.audioPath)
                  .outputOptions([
                    '-c:v copy',
                    '-c:a aac',
                    `-filter:a volume=${addedVolume}`,
                    '-map 0:v:0',
                    '-map 1:a:0',
                    '-shortest',
                  ]);
              }
            }
          }
          break;

        case 'resize':
          if (options.width && options.height) {
            // Calculate aspect ratios
            const targetAspectRatio = options.width / options.height;

            // Use scale and pad filters to fit video into target aspect ratio without cropping
            // This will scale the video to fit within the target dimensions while maintaining aspect ratio
            // and add padding (letterboxing/pillarboxing) to fill the remaining space
            const scaleAndPadFilter = `scale=${options.width}:${options.height}:force_original_aspect_ratio=decrease,pad=${options.width}:${options.height}:(ow-iw)/2:(oh-ih)/2:black`;
            command = command.outputOptions([`-vf ${scaleAndPadFilter}`]);
          }
          break;

        case 'overlay':
          if (options.overlayPath) {
            const opacity = options.opacity || 0.5;

            // Get duration of main video and overlay video
            try {
              const mainMetadata = await this.extractVideoMetadata(inputPath);
              const overlayMetadata = await this.extractVideoMetadata(options.overlayPath);

              const mainDuration = mainMetadata.format
                ? mainMetadata.format.duration
                : mainMetadata.duration;
              const overlayDuration = overlayMetadata.format
                ? overlayMetadata.format.duration
                : overlayMetadata.duration;

              Logger.info(
                `Main video duration: ${mainDuration}s, Overlay video duration: ${overlayDuration}s`,
              );

              // Determine target dimensions for overlay scaling
              let targetWidth, targetHeight;

              // Check if resize dimensions are provided (from resize aspect ratio feature)
              if (options.resizeWidth && options.resizeHeight) {
                targetWidth = options.resizeWidth;
                targetHeight = options.resizeHeight;
                Logger.info(`Using resize dimensions for overlay: ${targetWidth}x${targetHeight}`);
              } else {
                // Use main video dimensions
                targetWidth = mainMetadata.video ? mainMetadata.video.width : mainMetadata.width;
                targetHeight = mainMetadata.video ? mainMetadata.video.height : mainMetadata.height;
                Logger.info(
                  `Using main video dimensions for overlay: ${targetWidth}x${targetHeight}`,
                );
              }

              let overlayFilter;

              if (overlayDuration < mainDuration) {
                // Overlay is shorter - use stream_loop for looping with duration limit and scale to target dimensions
                Logger.info(
                  `Overlay is shorter, will use stream_loop with duration limit of ${mainDuration}s`,
                );
                overlayFilter = `[1:v]scale=${targetWidth}:${targetHeight},trim=duration=${mainDuration},setpts=PTS-STARTPTS,format=rgba,colorchannelmixer=aa=${opacity}[ovr];[0:v][ovr]overlay=x=0:y=0`;

                // Use stream_loop input option for the overlay with duration limit
                command = command
                  .input(options.overlayPath)
                  .inputOptions(['-stream_loop', '-1', '-t', mainDuration.toString()])
                  .complexFilter(overlayFilter);

                // Skip the normal overlay setup since we handle it here
                break;
              } else if (overlayDuration > mainDuration) {
                // Overlay is longer - trim it to match main video duration and scale to target dimensions
                Logger.info(`Overlay is longer, will trim to ${mainDuration}s`);
                overlayFilter = `[1:v]scale=${targetWidth}:${targetHeight},trim=duration=${mainDuration},setpts=PTS-STARTPTS,format=rgba,colorchannelmixer=aa=${opacity}[ovr];[0:v][ovr]overlay=0:0`;
              } else {
                // Same duration - scale to target dimensions
                Logger.info(`Overlay has same duration as main video`);
                overlayFilter = `[1:v]scale=${targetWidth}:${targetHeight},format=rgba,colorchannelmixer=aa=${opacity}[ovr];[0:v][ovr]overlay=0:0`;
              }

              Logger.info(`Using overlay filter: ${overlayFilter}`);

              command = command.input(options.overlayPath).complexFilter(overlayFilter);
            } catch (metadataError) {
              Logger.warn(
                'Could not get video metadata for overlay duration matching, using default overlay:',
                metadataError.message,
              );
              // Fallback to original overlay without duration matching
              const overlayFilter = `[1:v]format=rgba,colorchannelmixer=aa=${opacity}[ovr];[0:v][ovr]overlay=0:0`;
              command = command.input(options.overlayPath).complexFilter(overlayFilter);
            }
          }
          break;

        case 'split':
          if (options.duration) {
            // For split, we need to create multiple output files
            try {
              const result = await this.splitVideoIntoSegments(
                inputPath,
                outputPath,
                options.duration,
              );
              resolve(result);
              return;
            } catch (error) {
              reject(error);
              return;
            }
          }
          break;

        case 'extract-images':
          const fps = options.frameRate || 1;
          const outputDir = require('path').dirname(outputPath);
          const baseName = require('path').basename(
            outputPath,
            require('path').extname(outputPath),
          );
          const imageOutput = require('path').join(outputDir, `${baseName}_%03d.png`);

          command = command.outputOptions([`-vf fps=${fps}`]).output(imageOutput);
          break;

        case 'watermark':
          const position = options.position || 'bottom-right';
          const opacity = options.opacity || 0.7;
          const size = options.size || 10; // percentage of video width

          if (options.watermarkPath) {
            // Image watermark
            let overlay = '';

            switch (position) {
              case 'top-left':
                overlay = `[1:v]scale=iw*${size / 100}:ih*${size / 100}[scaled];[scaled]format=rgba,colorchannelmixer=aa=${opacity}[ovr];[0:v][ovr]overlay=10:10`;
                break;
              case 'top-right':
                overlay = `[1:v]scale=iw*${size / 100}:ih*${size / 100}[scaled];[scaled]format=rgba,colorchannelmixer=aa=${opacity}[ovr];[0:v][ovr]overlay=main_w-overlay_w-10:10`;
                break;
              case 'bottom-left':
                overlay = `[1:v]scale=iw*${size / 100}:ih*${size / 100}[scaled];[scaled]format=rgba,colorchannelmixer=aa=${opacity}[ovr];[0:v][ovr]overlay=10:main_h-overlay_h-10`;
                break;
              case 'bottom-right':
                overlay = `[1:v]scale=iw*${size / 100}:ih*${size / 100}[scaled];[scaled]format=rgba,colorchannelmixer=aa=${opacity}[ovr];[0:v][ovr]overlay=main_w-overlay_w-10:main_h-overlay_h-10`;
                break;
              case 'center':
                overlay = `[1:v]scale=iw*${size / 100}:ih*${size / 100}[scaled];[scaled]format=rgba,colorchannelmixer=aa=${opacity}[ovr];[0:v][ovr]overlay=(main_w-overlay_w)/2:(main_h-overlay_h)/2`;
                break;
            }

            command = command.input(options.watermarkPath).complexFilter(overlay);
          } else if (options.watermarkText) {
            // Text watermark
            const text = options.watermarkText.replace(/'/g, "\\'").replace(/:/g, '\\:');
            const fontSize = options.fontSize || 24;
            const fontColor = options.fontColor || '#ffffff';

            let drawtext = `drawtext=text='${text}':fontsize=${fontSize}*min(main_w\\,main_h)*${size / 100}/100:fontcolor=${fontColor}@${opacity}:x=`;

            switch (position) {
              case 'top-left':
                drawtext += '10:y=10';
                break;
              case 'top-right':
                drawtext += 'main_w-text_w-10:y=10';
                break;
              case 'bottom-left':
                drawtext += '10:y=main_h-text_h-10';
                break;
              case 'bottom-right':
                drawtext += 'main_w-text_w-10:y=main_h-text_h-10';
                break;
              case 'center':
                drawtext += '(main_w-text_w)/2:y=(main_h-text_h)/2';
                break;
            }

            command = command.videoFilters(drawtext);
          }
          break;

        default:
          // For unknown operations, just copy the file
          command = command.videoCodec('copy').audioCodec('copy');
          break;
      }

      command
        .output(outputPath)
        .on('start', (commandLine) => {
          Logger.info(`FFmpeg command: ${commandLine}`);
          this.emit('ffmpeg-start', { operation, inputPath, outputPath });
        })
        .on('progress', (progress) => {
          // Clamp percent to maximum 100% to prevent overflow
          const rawPercent = progress.percent || 0;
          const percent = Math.min(Math.round(rawPercent), 100);
          const elapsed = Date.now() - startTime;
          let estimatedTotal = 0;
          let estimatedRemaining = 0;

          // Only calculate ETA if percent is valid and less than 100%
          if (percent > 0 && percent < 100) {
            estimatedTotal = (elapsed / percent) * 100;
            estimatedRemaining = estimatedTotal - elapsed;
          }

          const progressData = {
            percent,
            elapsed,
            estimatedRemaining: Math.max(0, estimatedRemaining),
            timemark: progress.timemark,
            currentFps: progress.currentFps,
            targetSize: progress.targetSize,
            operation: operation,
            inputPath: inputPath,
            outputPath: outputPath,
          };

          const etaSeconds = Math.round(estimatedRemaining / 1000);
          Logger.info(`Processing: ${percent}% done, ETA: ${etaSeconds >= 0 ? etaSeconds : 0}s`);
          this.emit('ffmpeg-progress', {
            operation,
            inputPath,
            outputPath,
            progress: progressData,
          });
        })
        .on('end', () => {
          const totalTime = Date.now() - startTime;
          Logger.info(
            `FFmpeg processing completed: ${operation} in ${Math.round(totalTime / 1000)}s`,
          );
          this.emit('ffmpeg-complete', { operation, inputPath, outputPath, totalTime });
          resolve();
        })
        .on('error', (err) => {
          Logger.error(`FFmpeg error: ${err.message}`);
          this.emit('ffmpeg-error', { operation, inputPath, outputPath, error: err.message });
          reject(err);
        })
        .run();
    });
  }

  /**
   * Get video metadata
   */
  async getVideoMetadata(data) {
    try {
      const { filePath } = data;

      // Use actual metadata extraction
      const metadataResult = await this.checkVideoMetadata(filePath);

      return {
        success: metadataResult.success,
        metadata: metadataResult.metadata,
        error: metadataResult.error,
      };
    } catch (error) {
      throw error;
    }
  }

  /**
   * Extract video metadata using ffprobe
   */
  async extractVideoMetadata(filePath) {
    return new Promise((resolve, reject) => {
      const ffmpeg = require('fluent-ffmpeg');

      // Configure FFmpeg paths using helper function
      try {
        this.setupFFmpegPaths(ffmpeg);
      } catch (error) {
        reject(error);
        return;
      }

      Logger.info(`Extracting metadata for: ${filePath}`);

      ffmpeg.ffprobe(filePath, (err, metadata) => {
        if (err) {
          Logger.error('FFprobe error:', err);
          reject(err);
          return;
        }

        try {
          Logger.info('FFprobe completed, processing metadata...');

          const videoStream = metadata.streams.find((stream) => stream.codec_type === 'video');
          const audioStream = metadata.streams.find((stream) => stream.codec_type === 'audio');

          Logger.info('Video stream found:', !!videoStream);
          Logger.info('Audio stream found:', !!audioStream);

          // Safely calculate frame rate
          let fps = null;
          if (videoStream && videoStream.r_frame_rate) {
            try {
              const [num, den] = videoStream.r_frame_rate.split('/');
              if (num && den && parseInt(den) !== 0) {
                fps = parseInt(num) / parseInt(den);
              }
            } catch (fpsError) {
              Logger.warn('Could not calculate FPS:', fpsError.message);
              fps = null;
            }
          }

          // Extract format-level metadata (global metadata)
          const formatMetadata = metadata.format.tags || {};

          // Extract audio metadata from streams
          const audioMetadata = {};
          if (audioStream && audioStream.tags) {
            Object.assign(audioMetadata, audioStream.tags);
          }

          // Combine and normalize metadata keys
          const allMetadata = { ...formatMetadata, ...audioMetadata };

          // Audio metadata extraction
          const audioInfo = {
            // Basic audio properties
            title: allMetadata.title || allMetadata.TIT2 || null,
            artist: allMetadata.artist || allMetadata.TPE1 || null,
            album_artist: allMetadata.album_artist || allMetadata.TPE2 || null,
            album: allMetadata.album || allMetadata.TALB || null,
            date: allMetadata.date || allMetadata.TDRC || allMetadata.TYER || null,
            track: allMetadata.track || allMetadata.TRCK || null,
            genre: allMetadata.genre || allMetadata.TCON || null,
            publisher: allMetadata.publisher || allMetadata.TPUB || null,
            composer: allMetadata.composer || allMetadata.TCOM || null,
            performer: allMetadata.performer || allMetadata.TPE3 || null,

            // Technical metadata
            encoded_by: allMetadata.encoded_by || allMetadata.TENC || null,
            copyright: allMetadata.copyright || allMetadata.TCOP || null,
            encoder: allMetadata.encoder || allMetadata.TSSE || null,

            // ID3 Tags
            TIT1: allMetadata.TIT1 || null, // Content group
            TIT3: allMetadata.TIT3 || null, // Subtitle
            disc: allMetadata.disc || allMetadata.TPOS || null,
            TKEY: allMetadata.TKEY || null, // Initial key
            TBPM: allMetadata.TBPM || null, // BPM

            // Additional metadata
            comment: allMetadata.comment || allMetadata.COMM || null,
            lyrics: allMetadata.lyrics || allMetadata.USLT || null,
            language: allMetadata.language || allMetadata.TLAN || null,
          };

          const result = {
            format: {
              duration: metadata.format.duration,
              size: metadata.format.size,
              bit_rate: metadata.format.bit_rate,
              format_name: metadata.format.format_name,
            },
            video: videoStream
              ? {
                  codec: videoStream.codec_name,
                  width: videoStream.width,
                  height: videoStream.height,
                  frame_rate: fps,
                  aspect_ratio:
                    videoStream.display_aspect_ratio ||
                    `${videoStream.width}:${videoStream.height}`,
                  bit_rate: videoStream.bit_rate,
                }
              : null,
            audio: audioStream
              ? {
                  codec: audioStream.codec_name,
                  channels: audioStream.channels,
                  sample_rate: audioStream.sample_rate,
                  bit_rate: audioStream.bit_rate,
                }
              : null,
            metadata: audioInfo,
          };

          Logger.info('Metadata extraction successful');
          Logger.info('Result structure:', JSON.stringify(result, null, 2));

          resolve(result);
        } catch (processingError) {
          Logger.error('Error processing metadata:', processingError);
          reject(processingError);
        }
      });
    });
  }

  /**
   * Check video metadata
   */
  async checkVideoMetadata(filePath) {
    try {
      const metadata = await this.extractVideoMetadata(filePath);
      return {
        success: true,
        metadata: metadata,
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * Remove video metadata
   */
  async removeVideoMetadata(filePath, outputPath) {
    return new Promise((resolve, reject) => {
      const ffmpeg = require('fluent-ffmpeg');
      const path = require('path');

      // Configure FFmpeg paths using helper function
      try {
        this.setupFFmpegPaths(ffmpeg);
      } catch (error) {
        resolve({
          success: false,
          error: error.message,
        });
        return;
      }

      Logger.info(`Removing metadata from: ${filePath}`);
      Logger.info(`Output path: ${outputPath}`);

      // Ensure output directory exists
      const outputDir = path.dirname(outputPath);
      require('fs').mkdirSync(outputDir, { recursive: true });

      this.emit('ffmpeg-start', { inputPath: filePath, outputPath });

      const command = ffmpeg(filePath)
        .outputOptions([
          '-map_metadata',
          '-1', // Remove all metadata
          '-c',
          'copy', // Copy streams without re-encoding
        ])
        .output(outputPath)
        .on('start', (commandLine) => {
          Logger.info('FFmpeg command:', commandLine);
        })
        .on('progress', (progress) => {
          this.emit('ffmpeg-progress', {
            percent: Math.min(Math.round(progress.percent || 0), 100),
            currentTime: progress.timemark,
            targetSize: progress.targetSize,
          });
        })
        .on('end', () => {
          Logger.info(`Metadata removal completed: ${outputPath}`);
          this.emit('ffmpeg-complete', { outputPath });
          resolve({
            success: true,
            outputPath: outputPath,
            message: 'Metadata removed successfully',
          });
        })
        .on('error', (err) => {
          Logger.error('FFmpeg error during metadata removal:', err);
          this.emit('ffmpeg-error', { error: err.message });
          resolve({
            success: false,
            error: err.message,
          });
        });

      command.run();
    });
  }

  /**
   * Split video into segments
   */
  async splitVideoIntoSegments(inputPath, outputPath, segmentDuration) {
    return new Promise((resolve, reject) => {
      const path = require('path');
      const ffmpeg = require('fluent-ffmpeg');

      // Configure FFmpeg paths using helper function
      try {
        this.setupFFmpegPaths(ffmpeg);
      } catch (error) {
        reject(error);
        return;
      }

      const outputDir = path.dirname(outputPath);
      const baseName = path.basename(outputPath, path.extname(outputPath));
      const extension = path.extname(outputPath);

      // Create output pattern for segments
      const segmentPattern = path.join(outputDir, `${baseName}_segment_%03d${extension}`);

      this.emit('ffmpeg-start', { inputPath, outputPath: segmentPattern });

      const command = ffmpeg(inputPath)
        .outputOptions([
          '-c copy',
          '-map 0',
          '-segment_time',
          segmentDuration.toString(),
          '-f segment',
          '-reset_timestamps 1',
        ])
        .output(segmentPattern)
        .on('start', (commandLine) => {
          Logger.info('FFmpeg command:', commandLine);
        })
        .on('progress', (progress) => {
          this.emit('ffmpeg-progress', {
            percent: Math.min(Math.round(progress.percent || 0), 100),
            currentTime: progress.timemark,
            targetSize: progress.targetSize,
          });
        })
        .on('end', () => {
          this.emit('ffmpeg-complete', { outputPath: segmentPattern });
          resolve({ success: true, outputPath: segmentPattern });
        })
        .on('error', (err) => {
          this.emit('ffmpeg-error', { error: err.message });
          reject(err);
        });

      command.run();
    });
  }

  /**
   * Process video with sequential operations
   */
  async processVideoSequential(data) {
    try {
      const { filePath, operations, outputPath, tempDir } = data;
      const fs = require('fs').promises;
      const path = require('path');

      Logger.info(`Starting sequential processing for: ${filePath}`);
      Logger.info(`Operations: ${operations.map((op) => op.operation).join(' -> ')}`);
      Logger.info(`Output path: ${outputPath}`);
      Logger.info(`Temp directory: ${tempDir}`);

      // Ensure temp directory exists
      await fs.mkdir(tempDir, { recursive: true });

      let currentInputPath = filePath;
      let currentOutputPath;
      let resizeDimensions = null; // Track resize dimensions for overlay operations

      // Process each operation sequentially
      for (let i = 0; i < operations.length; i++) {
        const operation = operations[i];
        const isLastOperation = i === operations.length - 1;

        // For the last operation, use the final output path
        if (isLastOperation) {
          currentOutputPath = outputPath;
        } else {
          // For intermediate operations, use temp files
          const tempFileName = `temp_${i + 1}_${path.basename(filePath)}`;
          currentOutputPath = path.join(tempDir, tempFileName);
        }

        Logger.info(`Processing operation ${i + 1}/${operations.length}: ${operation.operation}`);

        // Emit progress for this operation with overall progress calculation
        const overallProgress = (i / operations.length) * 100;
        this.emit('sequential-operation-start', {
          operationIndex: i,
          totalOperations: operations.length,
          operation: operation.operation,
          inputPath: currentInputPath,
          outputPath: currentOutputPath,
          overallProgress: overallProgress,
        });

        try {
          // Process the current operation
          const operationOptions = {
            ...operation.options,
            outputPath: currentOutputPath,
          };

          // If this is a resize operation, store the dimensions for overlay operations
          if (
            operation.operation === 'resize' &&
            operation.options.width &&
            operation.options.height
          ) {
            resizeDimensions = {
              width: operation.options.width,
              height: operation.options.height,
            };
            Logger.info(
              `Stored resize dimensions: ${resizeDimensions.width}x${resizeDimensions.height}`,
            );
          }

          // If this is an overlay operation and we have resize dimensions, pass them
          if (operation.operation === 'overlay' && resizeDimensions) {
            operationOptions.resizeWidth = resizeDimensions.width;
            operationOptions.resizeHeight = resizeDimensions.height;
            Logger.info(
              `Passing resize dimensions to overlay: ${resizeDimensions.width}x${resizeDimensions.height}`,
            );
          }

          await this.processVideoWithFFmpeg(
            operation.operation,
            currentInputPath,
            currentOutputPath,
            operationOptions,
          );

          // Emit operation complete with updated overall progress
          const completedProgress = ((i + 1) / operations.length) * 100;
          this.emit('sequential-operation-complete', {
            operationIndex: i,
            totalOperations: operations.length,
            operation: operation.operation,
            outputPath: currentOutputPath,
            overallProgress: completedProgress,
          });

          // Update input path for next operation
          currentInputPath = currentOutputPath;
        } catch (operationError) {
          Logger.error(`Error in operation ${operation.operation}:`, operationError);

          // Clean up temp directory on error
          try {
            await fs.rmdir(tempDir, { recursive: true });
            Logger.info(`Cleaned up temp directory: ${tempDir}`);
          } catch (cleanupError) {
            Logger.warn(`Could not clean up temp directory: ${cleanupError.message}`);
          }

          // Emit operation error
          this.emit('sequential-operation-error', {
            operationIndex: i,
            totalOperations: operations.length,
            operation: operation.operation,
            error: operationError.message,
          });

          throw new Error(`Failed at operation ${operation.operation}: ${operationError.message}`);
        }
      }

      // Clean up temp directory after successful completion
      try {
        await fs.rmdir(tempDir, { recursive: true });
        Logger.info(`Successfully cleaned up temp directory: ${tempDir}`);
      } catch (cleanupError) {
        Logger.warn(`Could not clean up temp directory: ${cleanupError.message}`);
      }

      // Update statistics
      this.statistics.videosProcessed++;
      this.statistics.lastUsed = new Date().toISOString();

      Logger.info(`Sequential processing completed. Final output: ${outputPath}`);

      return {
        success: true,
        message: 'Sequential video processing completed successfully',
        outputPath: outputPath,
        operationsProcessed: operations.length,
      };
    } catch (error) {
      Logger.error('Error in sequential video processing:', error);

      // Clean up temp directory on error
      try {
        const fs = require('fs').promises;
        await fs.rmdir(data.tempDir, { recursive: true });
        Logger.info(`Cleaned up temp directory after error: ${data.tempDir}`);
      } catch (cleanupError) {
        Logger.warn(`Could not clean up temp directory after error: ${cleanupError.message}`);
      }

      // Emit sequential processing error
      this.emit('sequential-processing-error', {
        filePath: data.filePath,
        error: error.message,
      });

      return {
        success: false,
        message: error.message,
        error: error,
      };
    }
  }

  /**
   * Get module statistics
   */
  getStatistics() {
    return {
      success: true,
      statistics: this.statistics,
    };
  }

  /**
   * Reset module statistics
   */
  async resetStatistics() {
    this.statistics = {
      videosProcessed: 0,
      totalProcessingTime: 0,
      lastUsed: null,
    };

    await this.saveStatistics();

    return {
      success: true,
      message: 'Statistics reset successfully',
    };
  }

  /**
   * Load statistics from storage
   */
  async loadStatistics() {
    try {
      // In a real implementation, this would load from electron-store or file
      // For now, we'll use default values
      Logger.info('Video Editor statistics loaded');
    } catch (error) {
      Logger.warn('Could not load Video Editor statistics:', error);
    }
  }

  /**
   * Save statistics to storage
   */
  async saveStatistics() {
    try {
      // In a real implementation, this would save to electron-store or file
      Logger.info('Video Editor statistics saved');
    } catch (error) {
      Logger.warn('Could not save Video Editor statistics:', error);
    }
  }

  /**
   * Scan folder for files with specified extensions
   */
  async scanFolder(data) {
    try {
      const { folderPath, fileTypes } = data;
      const fs = require('fs').promises;
      const path = require('path');

      Logger.info(`DEBUG scanFolder - Starting scan for folder: ${folderPath}`);
      Logger.info(`DEBUG scanFolder - Looking for file types: ${fileTypes.join(', ')}`);

      // Check if folder exists
      try {
        await fs.access(folderPath);
        Logger.info(`DEBUG scanFolder - Folder access confirmed: ${folderPath}`);
      } catch (error) {
        Logger.error(`DEBUG scanFolder - Folder access failed: ${error.message}`);
        return {
          success: false,
          message: 'Folder does not exist or is not accessible',
          files: [],
        };
      }

      // Read directory contents
      const items = await fs.readdir(folderPath, { withFileTypes: true });
      Logger.info(`DEBUG scanFolder - Found ${items.length} items in directory`);

      const files = [];

      // Filter files by extension
      for (const item of items) {
        Logger.info(`DEBUG scanFolder - Processing item: ${item.name}, isFile: ${item.isFile()}`);

        if (item.isFile()) {
          const fileName = item.name;
          const fileExtension = path.extname(fileName).toLowerCase().slice(1); // Remove the dot

          Logger.info(`DEBUG scanFolder - File: ${fileName}, extension: '${fileExtension}'`);

          if (fileTypes.includes(fileExtension)) {
            const fullPath = path.join(folderPath, fileName);
            files.push(fullPath);
            Logger.info(`DEBUG scanFolder - Added file: ${fullPath}`);
          } else {
            Logger.info(`DEBUG scanFolder - Skipped file (extension not matched): ${fileName}`);
          }
        }
      }

      Logger.info(`DEBUG scanFolder - Final result: Found ${files.length} files matching criteria`);
      Logger.info(`DEBUG scanFolder - Files list: ${JSON.stringify(files, null, 2)}`);

      const result = {
        success: true,
        message: `Found ${files.length} files`,
        files: files,
      };

      Logger.info(`DEBUG scanFolder - Returning result: ${JSON.stringify(result, null, 2)}`);

      return result;
    } catch (error) {
      Logger.error('DEBUG scanFolder - Error scanning folder:', error);
      return {
        success: false,
        message: error.message,
        files: [],
      };
    }
  }

  /**
   * Ensure directory exists
   */
  async ensureDirectory(data) {
    try {
      const { path: dirPath } = data;
      const fs = require('fs').promises;

      await fs.mkdir(dirPath, { recursive: true });

      return {
        success: true,
        message: 'Directory created successfully',
      };
    } catch (error) {
      Logger.error('Error creating directory:', error);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * Remove directory
   */
  async removeDirectory(data) {
    try {
      const { path: dirPath } = data;
      const fs = require('fs').promises;

      await fs.rmdir(dirPath, { recursive: true });

      return {
        success: true,
        message: 'Directory removed successfully',
      };
    } catch (error) {
      Logger.warn('Warning: Could not remove directory:', error);
      return {
        success: false,
        error: error.message,
      };
    }
  }
}

module.exports = VideoEditorModule;
