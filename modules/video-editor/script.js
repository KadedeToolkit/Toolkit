// Video Editor Script
// Prevent duplicate class declaration
if (typeof window.VideoEditor !== 'undefined') {
  console.log('VideoEditor class already exists, skipping redeclaration');
} else {

class VideoEditor {
  constructor() {
    this.selectedFiles = [];
    this.outputFolder = '';
    this.batchOutputFolder = '';
    this.currentOperation = null;
    this.isProcessing = false;
    this.processingStartTime = null;
    this.processedCount = 0;
    this.failedCount = 0;
    this.currentSelectionMode = 'single';
    this.batchMetadata = []; // Store metadata for batch processing

    this.init();
  }

  generateOutputFileName(inputFilePath, operation, fileName) {
    try {
      // Operations that don't produce output files
      const noOutputOperations = ['check-metadata'];
      if (noOutputOperations.includes(operation)) {
        return null; // No output file needed
      }

      // Extract original filename without extension
      const pathParts = inputFilePath.split(/[\\/]/);
      const originalFileName = pathParts[pathParts.length - 1];
      const nameWithoutExt = originalFileName.replace(/\.[^/.]+$/, '');

      // Generate suffix and extension based on operation
      let suffix = '';
      let extension = '.mp4'; // Default extension

      switch (operation) {
        case 'remove-metadata':
          suffix = '_no_metadata';
          break;
        case 'remove-audio':
          suffix = '_no_audio';
          break;
        case 'add-audio':
          suffix = '_with_audio';
          break;
        case 'resize': {
          const width = document.getElementById('width-input').value;
          const height = document.getElementById('height-input').value;
          suffix = `_${width}x${height}`;
          break;
        }
        case 'overlay':
          suffix = '_overlay';
          break;
        case 'watermark':
          suffix = '_watermark';
          break;
        case 'extract-images':
          suffix = '_images';
          extension = ''; // Images will be saved as PNG files in a folder
          break;
        case 'split':
          suffix = '_segments';
          extension = ''; // Multiple video files will be created
          break;
        default:
          suffix = `_${operation}`;
      }

      return `${nameWithoutExt}${suffix}${extension}`;
    } catch (error) {
      // Fallback to simple naming
      return fileName;
    }
  }

  logOperation(operation, inputPath, outputPath) {
    const timestamp = new Date().toLocaleString();
    console.log(`[${timestamp}] Video Editor Operation:`);
    console.log(`  Operation: ${operation}`);
    console.log(`  Input: ${inputPath}`);
    console.log(`  Output: ${outputPath}`);

    // Show in notification for user feedback
    this.showNotification(`File akan disimpan ke: ${outputPath}`, 'info');
  }

  openOutputFolder() {
    const outputFolder = this.getOutputFolder();
    if (outputFolder) {
      // Use Electron's shell to open the folder
      if (window.electronAPI && window.electronAPI.openPath) {
        window.electronAPI
          .openPath(outputFolder)
          .then(() => {
            this.showNotification('Folder output berhasil dibuka!', 'success');
          })
          .catch((error) => {
            console.error('Error opening folder:', error);
            this.showNotification('Gagal membuka folder output.', 'error');
          });
      } else {
        this.showNotification(`Output folder: ${outputFolder}`, 'info');
      }
    } else {
      this.showNotification('Folder output belum dipilih.', 'warning');
    }
  }

  viewLog() {
    // Show processing log in a simple alert for now
    // In a real implementation, this could open a dedicated log viewer
    const logContent = `Video Editor Processing Log\n\nOutput Folder: ${this.getOutputFolder() || 'Not specified'}\nFiles Processed: ${this.processedCount}\nFiles Failed: ${this.failedCount}\n\nCheck browser console for detailed operation logs.`;
    alert(logContent);
  }

  init() {
    console.log('DEBUG init - Video Editor init() called');
    this.setupEventListeners();
    this.setupKeyboardShortcuts();
    this.initCheckboxHandlers();
    this.updateUI();
    console.log('DEBUG init - Video Editor init() completed');
  }

  initCheckboxHandlers() {
    console.log('DEBUG initCheckboxHandlers - Setting up checkbox handlers');
    // Handle clicks on checkbox containers with better event handling
    document.addEventListener('click', (e) => {
      // Check if click is within video editor module
      const videoEditorContainer = e.target.closest('.video-editor-container');
      if (!videoEditorContainer) return;

      const checkboxContainer = e.target.closest('.checkbox-container');
      if (checkboxContainer) {
        const checkbox = checkboxContainer.querySelector('input[type="checkbox"]');
        if (checkbox) {
          // Always toggle checkbox regardless of what was clicked
          e.preventDefault();
          e.stopPropagation();

          checkbox.checked = !checkbox.checked;

          // Trigger change event
          const changeEvent = new Event('change', { bubbles: true });
          checkbox.dispatchEvent(changeEvent);

          // Update operation state
          this.updateOperationState(checkbox);

          // Visual feedback
          this.updateCheckboxVisualState(checkbox);
        }
      }
    });

    // Handle direct checkbox changes
    const checkboxes = document.querySelectorAll(
      '.video-editor-container .checkbox-container input[type="checkbox"]',
    );
    console.log(`DEBUG initCheckboxHandlers - Found ${checkboxes.length} checkboxes`);
    checkboxes.forEach((checkbox) => {
      checkbox.addEventListener('change', (e) => {
        this.updateOperationState(checkbox);
        this.updateCheckboxVisualState(checkbox);
      });

      // Initialize visual state
      this.updateCheckboxVisualState(checkbox);
    });
  }

  updateCheckboxVisualState(checkbox) {
    const container = checkbox.closest('.checkbox-container');
    if (container) {
      container.classList.toggle('checked', checkbox.checked);
    }
  }

  updateOperationState(checkbox) {
    const operation = checkbox.value;
    if (checkbox.checked) {
      console.log(`Operation selected: ${operation}`);
      // For single mode, set currentOperation
      if (this.currentSelectionMode === 'single') {
        this.currentOperation = operation;
      }
    } else {
      console.log(`Operation deselected: ${operation}`);
      // For single mode, clear currentOperation if it matches
      if (this.currentSelectionMode === 'single' && this.currentOperation === operation) {
        this.currentOperation = null;
      }
    }

    // Update UI state
    this.updateUI();
  }

  setupEventListeners() {
    // Tab handling
    const container = document.querySelector('.video-editor-container');
    if (!container) {
      console.error('Video editor container not found');
      return;
    }
    const tabButtons = container.querySelectorAll('.tab-button');
    const tabPanels = container.querySelectorAll('.tab-panel');

    console.log('DEBUG: Found', tabButtons.length, 'tab buttons');
    console.log('DEBUG: Found', tabPanels.length, 'tab panels');

    tabButtons.forEach((button, index) => {
      const tabName = button.getAttribute('data-tab');
      console.log(`DEBUG: Setting up tab ${index}: ${tabName}`);

      button.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();

        // Get target from button or its child elements
        let targetElement = e.target;
        if (!targetElement.hasAttribute('data-tab')) {
          targetElement = targetElement.closest('.tab-button');
        }

        const targetTab = targetElement.getAttribute('data-tab');
        console.log('DEBUG: Tab clicked:', targetTab);

        if (!targetTab) {
          console.error('DEBUG: No data-tab attribute found');
          return;
        }

        // Remove active class from all buttons and panels
        tabButtons.forEach((btn) => {
          btn.classList.remove('active');
          console.log('DEBUG: Removed active from button:', btn.getAttribute('data-tab'));
        });
        tabPanels.forEach((panel) => {
          panel.classList.remove('active');
          console.log('DEBUG: Removed active from panel:', panel.id);
        });

        // Add active class to clicked button and corresponding panel
        targetElement.classList.add('active');
        const targetPanel = container.querySelector('#' + targetTab + '-tab');
        if (targetPanel) {
          targetPanel.classList.add('active');
          console.log('DEBUG: Activated panel:', targetPanel.id);
        } else {
          console.error('DEBUG: Target panel not found:', '#' + targetTab + '-tab');
        }

        // Update current selection mode
        this.currentSelectionMode = targetTab;
        console.log('DEBUG: Updated selection mode to:', this.currentSelectionMode);

        // Clear previous selections when switching modes
        this.clearSelectedFiles();
        this.updateUI();
      });
    });

    // Initialize current selection mode
    this.currentSelectionMode = 'single';

    // File browsing
    document.getElementById('browse-video-btn').addEventListener('click', () => {
      this.browseVideoFile();
    });

    document.getElementById('browse-folder-btn').addEventListener('click', () => {
      this.browseVideoFolder();
    });

    document.getElementById('browse-output-btn').addEventListener('click', () => {
      this.browseOutputFolder();
    });

    document.getElementById('browse-batch-output-btn').addEventListener('click', () => {
      this.browseBatchOutputFolder();
    });

    document.getElementById('browse-audio-btn').addEventListener('click', () => {
      this.browseAudioFile();
    });

    document.getElementById('browse-overlay-btn').addEventListener('click', () => {
      this.browseOverlayFile();
    });

    document.getElementById('browse-watermark-btn').addEventListener('click', () => {
      this.browseWatermarkFile();
    });

    document.getElementById('browse-audio-folder-btn').addEventListener('click', () => {
      this.browseAudioFolder();
    });

    document.getElementById('browse-overlay-folder-btn').addEventListener('click', () => {
      this.browseOverlayFolder();
    });

    // Audio source type radio buttons
    const audioSourceRadios = document.querySelectorAll('input[name="audio-source-type"]');
    audioSourceRadios.forEach((radio) => {
      radio.addEventListener('change', (e) => {
        this.handleAudioSourceTypeChange(e.target.value);
      });
    });

    // Overlay source type radio buttons
    const overlaySourceRadios = document.querySelectorAll('input[name="overlay-source-type"]');
    overlaySourceRadios.forEach((radio) => {
      radio.addEventListener('change', (e) => {
        this.handleOverlaySourceTypeChange(e.target.value);
      });
    });

    // Operation checkboxes - no individual button handlers needed
    // Operations will be handled by Start Processing button based on checked options

    // Processing controls
    document.getElementById('start-processing').addEventListener('click', () => {
      this.startProcessing();
    });

    document.getElementById('stop-processing').addEventListener('click', () => {
      this.stopProcessing();
    });

    // Reset settings button
    document.getElementById('reset-settings').addEventListener('click', () => {
      this.resetSettings();
    });

    // Aspect ratio selector
    const aspectRatioSelect = document.getElementById('aspect-ratio-select');
    if (aspectRatioSelect) {
      aspectRatioSelect.addEventListener('change', (e) => {
        this.handleAspectRatioChange(e.target.value);
      });
    }

    // Initialize aspect ratio functionality
    this.initAspectRatioPresets();

    // Opacity sliders
    const opacitySlider = document.getElementById('opacity-slider');
    const opacityValue = document.getElementById('opacity-value');
    if (opacitySlider && opacityValue) {
      opacitySlider.addEventListener('input', (e) => {
        opacityValue.textContent = e.target.value;
      });
    }

    const watermarkOpacitySlider = document.getElementById('watermark-opacity');
    const watermarkOpacityValue = document.getElementById('watermark-opacity-value');
    if (watermarkOpacitySlider && watermarkOpacityValue) {
      watermarkOpacitySlider.addEventListener('input', (e) => {
        watermarkOpacityValue.textContent = e.target.value;
      });
    }

    // Watermark type selection
    const watermarkTypeRadios = document.querySelectorAll('input[name="watermark-type"]');
    watermarkTypeRadios.forEach((radio) => {
      radio.addEventListener('change', (e) => {
        this.handleWatermarkTypeChange(e.target.value);
      });
    });

    // Watermark size slider
    const watermarkSizeSlider = document.getElementById('watermark-size');
    const watermarkSizeValue = document.getElementById('watermark-size-value');
    if (watermarkSizeSlider && watermarkSizeValue) {
      watermarkSizeSlider.addEventListener('input', (e) => {
        watermarkSizeValue.textContent = e.target.value + '%';
      });
    }

    // Watermark font size slider
    const watermarkFontSizeSlider = document.getElementById('watermark-font-size');
    const watermarkFontSizeValue = document.getElementById('watermark-font-size-value');
    if (watermarkFontSizeSlider && watermarkFontSizeValue) {
      watermarkFontSizeSlider.addEventListener('input', (e) => {
        watermarkFontSizeValue.textContent = e.target.value + 'px';
      });
    }

    // Volume sliders
    const addedAudioVolumeSlider = document.getElementById('added-audio-volume');
    const addedAudioVolumeValue = document.getElementById('added-audio-volume-value');
    if (addedAudioVolumeSlider && addedAudioVolumeValue) {
      addedAudioVolumeSlider.addEventListener('input', (e) => {
        const percentage = Math.round(parseFloat(e.target.value) * 100);
        addedAudioVolumeValue.textContent = percentage + '%';
      });
    }

    const originalAudioVolumeSlider = document.getElementById('original-audio-volume');
    const originalAudioVolumeValue = document.getElementById('original-audio-volume-value');
    if (originalAudioVolumeSlider && originalAudioVolumeValue) {
      originalAudioVolumeSlider.addEventListener('input', (e) => {
        const percentage = Math.round(parseFloat(e.target.value) * 100);
        originalAudioVolumeValue.textContent = percentage + '%';
      });
    }

    // Help modal
    document.getElementById('help-btn').addEventListener('click', () => {
      this.showHelpModal();
    });

    document.getElementById('help-modal-close').addEventListener('click', () => {
      this.hideHelpModal();
    });

    // Clear button
    document.getElementById('clear-btn').addEventListener('click', () => {
      this.clearAll();
    });

    // Reset settings button
    document.getElementById('reset-settings').addEventListener('click', () => {
      this.resetSettings();
    });

    // Results actions
    document.getElementById('open-output-folder').addEventListener('click', () => {
      this.openOutputFolder();
    });

    document.getElementById('view-log').addEventListener('click', () => {
      this.viewLog();
    });

    // Modal click outside to close
    document.getElementById('help-modal').addEventListener('click', (e) => {
      if (e.target.id === 'help-modal') {
        this.hideHelpModal();
      }
    });
  }

  setupKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
      // Ctrl+O - Open file browser
      if (e.ctrlKey && e.key === 'o') {
        e.preventDefault();
        this.browseVideoFile();
      }

      // Ctrl+S - Start processing
      if (e.ctrlKey && e.key === 's') {
        e.preventDefault();
        this.startProcessing();
      }

      // Ctrl+C - Clear all
      if (e.ctrlKey && e.key === 'c') {
        e.preventDefault();
        this.clearAll();
      }

      // F1 - Show help
      if (e.key === 'F1') {
        e.preventDefault();
        this.showHelpModal();
      }

      // Escape - Close modal
      if (e.key === 'Escape') {
        this.hideHelpModal();
      }
    });
  }

  handleSelectionModeChange(mode) {
    this.selectionMode = mode;
    // Tab switching is now handled by the tab buttons
    // This method is kept for compatibility
    this.clearSelectedFiles();
  }

  async browseVideoFile() {
    try {
      const result = await window.electronAPI.browseVideoFile();

      if (result.success && result.filePath) {
        document.getElementById('video-file-path').value = result.filePath;
        this.selectedFiles = [result.filePath];
        this.showNotification('Video file selected successfully.', 'success');
        this.updateUI();
      } else if (result.canceled) {
        this.showNotification('File selection canceled.', 'info');
      } else {
        this.showNotification(
          'Error selecting video file: ' + (result.error || 'Unknown error'),
          'error',
        );
      }
    } catch (error) {
      this.showNotification('Error browsing for video file: ' + error.message, 'error');
    }
  }

  async browseVideoFolder() {
    try {
      const result = await window.electronAPI.browseVideoFolder();

      if (result.success && result.folderPath) {
        document.getElementById('video-folder-path').value = result.folderPath;

        // Scan folder for video files
        console.log('DEBUG browseVideoFolder - About to scan folder:', result.folderPath);
        const videoFiles = await this.scanFolderForVideos(result.folderPath);
        console.log('DEBUG browseVideoFolder - Scan result:', videoFiles.length, 'files');

        if (videoFiles.length > 0) {
          this.selectedFiles = videoFiles;
          console.log(
            'DEBUG browseVideoFolder - selectedFiles set to:',
            this.selectedFiles.length,
            'files',
          );
          this.showNotification(
            `Video folder selected successfully. Found ${videoFiles.length} video files.`,
            'success',
          );
        } else {
          this.selectedFiles = [];
          console.log('DEBUG browseVideoFolder - No files found, selectedFiles cleared');
          this.showNotification('No video files found in the selected folder.', 'warning');
        }

        console.log(
          'DEBUG browseVideoFolder - About to call updateUI, selectedFiles.length:',
          this.selectedFiles.length,
        );
        this.updateUI();
      } else if (result.canceled) {
        this.showNotification('Folder selection canceled.', 'info');
      } else {
        this.showNotification(
          'Error selecting video folder: ' + (result.error || 'Unknown error'),
          'error',
        );
      }
    } catch (error) {
      this.showNotification('Error browsing for video folder: ' + error.message, 'error');
    }
  }

  async browseOutputFolder() {
    try {
      const result = await window.electronAPI.browseOutputFolder();

      if (result.success && result.folderPath) {
        document.getElementById('output-folder-path').value = result.folderPath;
        this.outputFolder = result.folderPath;
        this.showNotification('Output folder selected successfully.', 'success');
        this.updateUI();
      } else if (result.canceled) {
        this.showNotification('Folder selection canceled.', 'info');
      } else {
        this.showNotification(
          'Error selecting output folder: ' + (result.error || 'Unknown error'),
          'error',
        );
      }
    } catch (error) {
      this.showNotification('Error browsing for output folder: ' + error.message, 'error');
    }
  }

  async browseBatchOutputFolder() {
    try {
      const result = await window.electronAPI.browseOutputFolder();

      if (result.success && result.folderPath) {
        document.getElementById('batch-output-folder-path').value = result.folderPath;
        this.batchOutputFolder = result.folderPath;
        this.showNotification('Batch output folder selected successfully.', 'success');
        this.updateUI();
      } else if (result.canceled) {
        this.showNotification('Folder selection canceled.', 'info');
      } else {
        this.showNotification(
          'Error selecting batch output folder: ' + (result.error || 'Unknown error'),
          'error',
        );
      }
    } catch (error) {
      this.showNotification('Error browsing for batch output folder: ' + error.message, 'error');
    }
  }

  async browseAudioFile() {
    try {
      const result = await window.electronAPI.browseAudioFile();

      if (result.success && result.filePath) {
        document.getElementById('audio-file-path').value = result.filePath;
        this.showNotification('Audio file selected successfully.', 'success');
      } else if (result.canceled) {
        this.showNotification('File selection canceled.', 'info');
      } else {
        this.showNotification(
          'Error selecting audio file: ' + (result.error || 'Unknown error'),
          'error',
        );
      }
    } catch (error) {
      this.showNotification('Error browsing for audio file: ' + error.message, 'error');
    }
  }

  async browseOverlayFile() {
    try {
      const result = await window.electronAPI.browseVideoFile();

      if (result.success && result.filePath) {
        document.getElementById('overlay-file-path').value = result.filePath;
        this.showNotification('Overlay video file selected successfully.', 'success');
      } else if (result.canceled) {
        this.showNotification('File selection canceled.', 'info');
      } else {
        this.showNotification(
          'Error selecting overlay video file: ' + (result.error || 'Unknown error'),
          'error',
        );
      }
    } catch (error) {
      this.showNotification('Error browsing for overlay file: ' + error.message, 'error');
    }
  }

  async browseWatermarkFile() {
    try {
      const result = await window.electronAPI.browseImageFile();

      if (result.success && result.filePath) {
        document.getElementById('watermark-file-path').value = result.filePath;
        this.showNotification('Watermark image file selected successfully.', 'success');
      } else if (result.canceled) {
        this.showNotification('File selection canceled.', 'info');
      } else {
        this.showNotification(
          'Error selecting watermark image file: ' + (result.error || 'Unknown error'),
          'error',
        );
      }
    } catch (error) {
      this.showNotification('Error browsing for watermark file: ' + error.message, 'error');
    }
  }

  async browseAudioFolder() {
    try {
      const result = await window.electronAPI.browseAudioFolder();

      if (result.success && result.folderPath) {
        document.getElementById('audio-folder-path').value = result.folderPath;

        // Scan folder for audio files
        console.log('DEBUG browseAudioFolder - About to scan folder:', result.folderPath);
        const audioFiles = await this.scanFolderForAudio(result.folderPath);
        console.log('DEBUG browseAudioFolder - Scan result:', audioFiles.length, 'files');

        if (audioFiles.length > 0) {
          this.showNotification(
            `Audio folder selected successfully. Found ${audioFiles.length} audio files.`,
            'success',
          );
        } else {
          this.showNotification('No audio files found in the selected folder.', 'warning');
        }
      } else if (result.canceled) {
        this.showNotification('Folder selection canceled.', 'info');
      } else {
        this.showNotification(
          'Error selecting audio folder: ' + (result.error || 'Unknown error'),
          'error',
        );
      }
    } catch (error) {
      this.showNotification('Error browsing for audio folder: ' + error.message, 'error');
    }
  }

  async browseOverlayFolder() {
    try {
      const result = await window.electronAPI.browseOverlayFolder();

      if (result.success && result.folderPath) {
        document.getElementById('overlay-folder-path').value = result.folderPath;

        // Scan folder for video files (overlay videos)
        console.log('DEBUG browseOverlayFolder - About to scan folder:', result.folderPath);
        const overlayFiles = await this.scanFolderForVideos(result.folderPath);
        console.log('DEBUG browseOverlayFolder - Scan result:', overlayFiles.length, 'files');

        if (overlayFiles.length > 0) {
          this.showNotification(
            `Overlay folder selected successfully. Found ${overlayFiles.length} video files.`,
            'success',
          );
        } else {
          this.showNotification('No video files found in the selected folder.', 'warning');
        }
      } else if (result.canceled) {
        this.showNotification('Folder selection canceled.', 'info');
      } else {
        this.showNotification(
          'Error selecting overlay folder: ' + (result.error || 'Unknown error'),
          'error',
        );
      }
    } catch (error) {
      this.showNotification('Error browsing for overlay folder: ' + error.message, 'error');
    }
  }

  async scanFolderForVideos(folderPath) {
    try {
      console.log('DEBUG scanFolderForVideos - Starting scan for folder:', folderPath);
      const result = await window.electronAPI.moduleAction('video-editor', 'scan-folder', {
        folderPath: folderPath,
        fileTypes: ['mp4', 'avi', 'mov', 'mkv', 'wmv', 'flv', 'webm'],
      });

      console.log('DEBUG scanFolderForVideos - Backend result:', JSON.stringify(result, null, 2));

      if (result.success && result.data && result.data.success) {
        const files = result.data.files || [];
        console.log('DEBUG scanFolderForVideos - Returning files:', files.length, 'files:', files);
        return files;
      } else {
        console.error(
          'Error scanning folder:',
          result.message || (result.data && result.data.message),
        );
        return [];
      }
    } catch (error) {
      console.error('Error scanning folder for videos:', error);
      return [];
    }
  }

  async scanFolderForAudio(folderPath) {
    try {
      const result = await window.electronAPI.moduleAction('video-editor', 'scan-folder', {
        folderPath: folderPath,
        fileTypes: ['mp3', 'wav', 'aac', 'flac', 'ogg', 'm4a', 'wma'],
      });

      if (result.success && result.data && result.data.success) {
        return result.data.files || [];
      } else {
        console.error(
          'Error scanning folder:',
          result.message || (result.data && result.data.message),
        );
        return [];
      }
    } catch (error) {
      console.error('Error scanning folder for audio:', error);
      return [];
    }
  }

  getRandomFileFromArray(filesArray) {
    if (!filesArray || filesArray.length === 0) {
      return null;
    }
    const randomIndex = Math.floor(Math.random() * filesArray.length);
    return filesArray[randomIndex];
  }

  handleOperation(operation) {
    if (!this.validateInputs()) {
      return;
    }

    this.currentOperation = operation;

    switch (operation) {
      case 'check-metadata':
        this.showMetadata();
        break;
      case 'remove-metadata':
        this.showNotification(
          'Remove metadata operation selected. Click Start Processing to begin.',
          'info',
        );
        break;
      case 'remove-audio':
        this.showNotification(
          'Remove audio operation selected. Click Start Processing to begin.',
          'info',
        );
        break;
      case 'add-audio':
        if (!document.getElementById('audio-file-path').value) {
          this.showNotification('Please select an audio file first.', 'warning');
          return;
        }
        this.showNotification(
          'Add audio operation selected. Click Start Processing to begin.',
          'info',
        );
        break;
      case 'resize':
        if (!this.validateDimensions()) {
          return;
        }
        this.showNotification(
          'Resize operation selected. Click Start Processing to begin.',
          'info',
        );
        break;
      case 'overlay':
        if (!document.getElementById('overlay-file-path').value) {
          this.showNotification('Please select an overlay video file first.', 'warning');
          return;
        }
        this.showNotification(
          'Overlay operation selected. Click Start Processing to begin.',
          'info',
        );
        break;
      case 'split':
        if (!document.getElementById('split-duration').value) {
          this.showNotification('Please enter split duration in seconds.', 'warning');
          return;
        }
        this.showNotification(
          'Split video operation selected. Click Start Processing to begin.',
          'info',
        );
        break;
      case 'extract-images':
        if (!document.getElementById('frame-rate').value) {
          this.showNotification('Please enter frame rate for extraction.', 'warning');
          return;
        }
        this.showNotification(
          'Extract images operation selected. Click Start Processing to begin.',
          'info',
        );
        break;
      case 'watermark':
        if (!this.validateWatermarkInputs()) {
          return;
        }
        this.showNotification(
          'Watermark operation selected. Click Start Processing to begin.',
          'info',
        );
        break;
      default:
        this.showNotification('Unknown operation: ' + operation, 'error');
    }
  }

  getOutputFolder() {
    if (this.currentSelectionMode === 'batch') {
      const batchElement = document.getElementById('batch-output-folder-path');
      return this.batchOutputFolder || (batchElement ? batchElement.value : '');
    }
    const outputElement = document.getElementById('output-folder-path');
    return this.outputFolder || (outputElement ? outputElement.value : '');
  }

  // Helper methods for formatting metadata
  formatDuration(seconds) {
    if (!seconds || isNaN(seconds)) return 'Unknown';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  formatFileSize(bytes) {
    if (!bytes || isNaN(bytes)) return 'Unknown';
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    if (bytes === 0) return '0 Bytes';
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return Math.round((bytes / Math.pow(1024, i)) * 100) / 100 + ' ' + sizes[i];
  }

  formatBitrate(bitrate) {
    if (!bitrate || isNaN(bitrate)) return 'Unknown';
    if (bitrate >= 1000000) {
      return (bitrate / 1000000).toFixed(2) + ' Mbps';
    } else if (bitrate >= 1000) {
      return (bitrate / 1000).toFixed(2) + ' Kbps';
    } else {
      return bitrate + ' bps';
    }
  }

  getSelectedOperations() {
    const selectedOps = [];

    // Check all operation checkboxes
    if (document.getElementById('check-metadata-option')?.checked) {
      selectedOps.push('check-metadata');
    }
    if (document.getElementById('remove-metadata-option')?.checked) {
      selectedOps.push('remove-metadata');
    }
    if (document.getElementById('remove-audio-option')?.checked) {
      selectedOps.push('remove-audio');
    }
    if (document.getElementById('add-audio-option')?.checked) {
      selectedOps.push('add-audio');
    }
    if (document.getElementById('resize-option')?.checked) {
      selectedOps.push('resize');
    }
    if (document.getElementById('overlay-option')?.checked) {
      selectedOps.push('overlay');
    }
    if (document.getElementById('split-option')?.checked) {
      selectedOps.push('split');
    }
    if (document.getElementById('extract-images-option')?.checked) {
      selectedOps.push('extract-images');
    }
    if (document.getElementById('watermark-option')?.checked) {
      selectedOps.push('watermark');
    }

    return selectedOps;
  }

  validateSelectedOperations(operations) {
    for (const operation of operations) {
      switch (operation) {
        case 'check-metadata':
        case 'remove-metadata':
        case 'remove-audio':
          // These operations don't require additional input
          break;

        case 'add-audio':
          // Check if we're in batch mode and using folder source
          if (
            this.currentSelectionMode === 'batch' &&
            document.getElementById('audio-source-folder')?.checked
          ) {
            const audioFolderPath = document.getElementById('audio-folder-path')?.value;
            if (!audioFolderPath) {
              this.showNotification(
                'Please select an audio folder for Add Audio operation',
                'error',
              );
              return false;
            }
          } else {
            // Single file mode or batch mode with file source
            const audioPath = document.getElementById('audio-file-path')?.value;
            if (!audioPath) {
              this.showNotification('Please select an audio file for Add Audio operation', 'error');
              return false;
            }
          }
          break;

        case 'resize':
          const width = document.getElementById('width-input')?.value;
          const height = document.getElementById('height-input')?.value;
          if (!width || !height) {
            this.showNotification('Please enter width and height for Resize operation', 'error');
            return false;
          }
          break;

        case 'overlay':
          // Check if we're in batch mode and using folder source
          if (
            this.currentSelectionMode === 'batch' &&
            document.getElementById('overlay-source-folder')?.checked
          ) {
            const overlayFolderPath = document.getElementById('overlay-folder-path')?.value;
            if (!overlayFolderPath) {
              this.showNotification(
                'Please select an overlay folder for Overlay operation',
                'error',
              );
              return false;
            }
          } else {
            // Single file mode or batch mode with file source
            const overlayPath = document.getElementById('overlay-file-path')?.value;
            if (!overlayPath) {
              this.showNotification(
                'Please select an overlay video for Overlay operation',
                'error',
              );
              return false;
            }
          }
          break;

        case 'split':
          const duration = document.getElementById('split-duration')?.value;
          if (!duration || duration <= 0) {
            this.showNotification('Please enter a valid duration for Split operation', 'error');
            return false;
          }
          break;

        case 'extract-images':
          const frameRate = document.getElementById('frame-rate')?.value;
          if (!frameRate || frameRate <= 0) {
            this.showNotification(
              'Please enter a valid frame rate for Extract Images operation',
              'error',
            );
            return false;
          }
          break;

        case 'watermark':
          if (!this.validateWatermarkInputs()) {
            return false;
          }
          break;

        default:
          break;
      }
    }
    return true;
  }

  validateInputs() {
    if (this.selectedFiles.length === 0) {
      this.showNotification('Please select video file(s) first.', 'warning');
      return false;
    }

    if (!this.getOutputFolder()) {
      this.showNotification('Please select an output folder.', 'warning');
      return false;
    }

    return true;
  }

  validateDimensions() {
    const width = document.getElementById('width-input').value;
    const height = document.getElementById('height-input').value;

    if (!width || !height) {
      this.showNotification('Please enter both width and height dimensions.', 'warning');
      return false;
    }

    if (width < 1 || height < 1) {
      this.showNotification('Dimensions must be greater than 0.', 'warning');
      return false;
    }

    return true;
  }

  handleWatermarkTypeChange(type) {
    const imageOptions = document.getElementById('watermark-image-options');
    const textOptions = document.getElementById('watermark-text-options');
    const imageTypeOption = document.querySelector(
      '.watermark-type-option:has(#watermark-type-image)',
    );
    const textTypeOption = document.querySelector(
      '.watermark-type-option:has(#watermark-type-text)',
    );

    // Remove active class from all options
    document.querySelectorAll('.watermark-type-option').forEach((option) => {
      option.classList.remove('active');
    });

    if (type === 'image') {
      imageOptions.style.display = 'block';
      textOptions.style.display = 'none';
      if (imageTypeOption) imageTypeOption.classList.add('active');
    } else if (type === 'text') {
      imageOptions.style.display = 'none';
      textOptions.style.display = 'block';
      if (textTypeOption) textTypeOption.classList.add('active');
    }
  }

  validateWatermarkInputs() {
    const watermarkType =
      document.querySelector('input[name="watermark-type"]:checked')?.value || 'image';

    if (watermarkType === 'image') {
      const watermarkPath = document.getElementById('watermark-file-path')?.value;
      if (!watermarkPath) {
        this.showNotification('Please select a watermark image first.', 'warning');
        return false;
      }
    } else if (watermarkType === 'text') {
      const watermarkText = document.getElementById('watermark-text')?.value;
      if (!watermarkText || watermarkText.trim() === '') {
        this.showNotification('Please enter watermark text first.', 'warning');
        return false;
      }
    }

    return true;
  }

  async showMetadata() {
    console.log('showMetadata called - checking metadata for selected files');

    if (this.selectedFiles.length === 0) {
      this.showNotification('Please select video file(s) first.', 'warning');
      return;
    }

    try {
      // Clear previous batch metadata
      this.batchMetadata = [];

      // Process each selected file
      for (const filePath of this.selectedFiles) {
        const fileName = filePath.split(/[\\/]/).pop();
        console.log('Getting metadata for:', fileName);

        const processResult = await window.electronAPI.moduleAction(
          'video-editor',
          'process-video',
          {
            operation: 'check-metadata',
            filePath: filePath,
            options: {},
          },
        );

        console.log('Metadata result for', fileName, ':', processResult);

        if (processResult.success && processResult.metadata) {
          this.batchMetadata.push({
            fileName: fileName,
            filePath: filePath,
            metadata: processResult.metadata,
          });
        } else {
          this.showNotification(
            `Failed to get metadata for ${fileName}: ${processResult.message || 'Unknown error'}`,
            'error',
          );
        }
      }

      // Show metadata modal
      if (this.batchMetadata.length > 0) {
        console.log('Showing metadata modal for', this.batchMetadata.length, 'files');
        if (this.batchMetadata.length === 1) {
          // Single file - show individual modal
          const item = this.batchMetadata[0];
          this.showMetadataModal(item.fileName, item.metadata);
        } else {
          // Multiple files - show batch modal
          this.showBatchMetadataModal();
        }
      } else {
        this.showNotification('No metadata could be retrieved from the selected files.', 'error');
      }
    } catch (error) {
      console.error('Error in showMetadata:', error);
      this.showNotification('Error retrieving metadata: ' + error.message, 'error');
    }
  }

  showBatchMetadataModal() {
    if (!this.batchMetadata || this.batchMetadata.length === 0) {
      console.log('No batch metadata to show');
      return;
    }

    console.log('Showing batch metadata modal for', this.batchMetadata.length, 'files');

    if (this.batchMetadata.length === 1) {
      // For single file, use the dedicated metadata modal
      const item = this.batchMetadata[0];
      this.showMetadataModal(item.fileName, item.metadata);
      return;
    }

    // Create modal content for multiple files
    let modalContent = `<h3>Metadata for ${this.batchMetadata.length} Files</h3>`;

    this.batchMetadata.forEach((item, index) => {
      modalContent += `<div class="file-metadata-section" style="margin-bottom: 20px; padding: 15px; border: 1px solid #ddd; border-radius: 5px;">`;
      modalContent += `<h4 style="color: #333; margin-bottom: 10px;">File ${index + 1}: ${item.fileName}</h4>`;

      const metadata = item.metadata;

      // Format metadata properly
      if (metadata.format) {
        modalContent += '<h5 style="color: #666;">Format Information</h5>';
        modalContent += '<table class="table table-sm" style="margin-bottom: 10px;">';
        modalContent += `<tr><td><strong>Duration:</strong></td><td>${this.formatDuration(metadata.format.duration)}</td></tr>`;
        modalContent += `<tr><td><strong>Size:</strong></td><td>${this.formatFileSize(metadata.format.size)}</td></tr>`;
        modalContent += `<tr><td><strong>Bitrate:</strong></td><td>${this.formatBitrate(metadata.format.bit_rate)}</td></tr>`;
        modalContent += `<tr><td><strong>Format:</strong></td><td>${metadata.format.format_name || 'Unknown'}</td></tr>`;
        modalContent += '</table>';
      }

      if (metadata.video) {
        modalContent += '<h5 style="color: #666;">Video Information</h5>';
        modalContent += '<table class="table table-sm" style="margin-bottom: 10px;">';
        modalContent += `<tr><td><strong>Codec:</strong></td><td>${metadata.video.codec}</td></tr>`;
        modalContent += `<tr><td><strong>Resolution:</strong></td><td>${metadata.video.width}x${metadata.video.height}</td></tr>`;
        modalContent += `<tr><td><strong>Frame Rate:</strong></td><td>${metadata.video.fps ? metadata.video.fps.toFixed(2) : 'Unknown'} fps</td></tr>`;
        if (metadata.video.bitrate) {
          modalContent += `<tr><td><strong>Bitrate:</strong></td><td>${this.formatBitrate(metadata.video.bitrate)}</td></tr>`;
        }
        modalContent += '</table>';
      }

      if (metadata.audio) {
        modalContent += '<h5 style="color: #666;">Audio Information</h5>';
        modalContent += '<table class="table table-sm">';
        modalContent += `<tr><td><strong>Codec:</strong></td><td>${metadata.audio.codec}</td></tr>`;
        modalContent += `<tr><td><strong>Channels:</strong></td><td>${metadata.audio.channels}</td></tr>`;
        modalContent += `<tr><td><strong>Sample Rate:</strong></td><td>${metadata.audio.sample_rate} Hz</td></tr>`;
        if (metadata.audio.bitrate) {
          modalContent += `<tr><td><strong>Bitrate:</strong></td><td>${this.formatBitrate(metadata.audio.bitrate)}</td></tr>`;
        }
        modalContent += '</table>';
      }

      modalContent += '</div>';
    });

    // Add export button
    modalContent += `<div class="modal-actions" style="margin-top: 20px; text-align: center;"><button id="export-batch-metadata-btn" class="btn btn-primary"><i class="fas fa-download"></i> Export as TXT</button></div>`;

    // Show modal using existing modal system
    this.showModal('Video Metadata', modalContent);

    // Add event listener for export button
    setTimeout(() => {
      const exportBtn = document.getElementById('export-batch-metadata-btn');
      if (exportBtn) {
        exportBtn.addEventListener('click', () => {
          this.exportBatchMetadataAsTxt();
        });
        console.log('Export button event listener added');
      } else {
        console.log('Export button not found');
      }
    }, 100);

    console.log('Batch metadata modal displayed');
  }

  async exportBatchMetadataAsTxt() {
    if (!this.batchMetadata || this.batchMetadata.length === 0) {
      this.showNotification('No metadata to export', 'warning');
      return;
    }

    try {
      // Generate text content
      let textContent = 'Video Metadata Export\n';
      textContent += '='.repeat(50) + '\n\n';
      textContent += `Export Date: ${new Date().toLocaleString()}\n`;
      textContent += `Total Files: ${this.batchMetadata.length}\n\n`;

      this.batchMetadata.forEach((item, index) => {
        textContent += `File ${index + 1}: ${item.fileName}\n`;
        textContent += `Path: ${item.filePath}\n`;
        textContent += '-'.repeat(30) + '\n';

        for (const [key, value] of Object.entries(item.metadata)) {
          textContent += `${key.charAt(0).toUpperCase() + key.slice(1)}: ${value}\n`;
        }
        textContent += '\n';
      });

      // Get output folder
      const outputFolder = this.getOutputFolder();
      if (!outputFolder) {
        this.showNotification('Please select an output folder first', 'warning');
        return;
      }

      // Generate filename
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
      const filename = `metadata_export_${timestamp}.txt`;
      const outputPath = await window.electronAPI.pathJoin(outputFolder, filename);

      // Save file
      await window.electronAPI.writeFile(outputPath, textContent);

      this.showNotification(`Metadata exported to: ${filename}`, 'success');

      // Close modal
      this.closeModal();
    } catch (error) {
      console.error('Error exporting metadata:', error);
      this.showNotification(`Error exporting metadata: ${error.message}`, 'error');
    }
  }

  async startProcessing() {
    // Get selected operations from checkboxes
    const selectedOperations = this.getSelectedOperations();

    if (selectedOperations.length === 0) {
      this.showNotification('Please select at least one operation to perform.', 'warning');
      return;
    }

    if (!this.validateInputs()) {
      return;
    }

    // Validate specific operation requirements
    if (!this.validateSelectedOperations(selectedOperations)) {
      return;
    }

    this.selectedOperations = selectedOperations;
    this.isProcessing = true;
    this.processingStartTime = Date.now();
    this.processedCount = 0;
    this.failedCount = 0;

    // Reset batch metadata for new processing session
    this.batchMetadata = [];

    // Update UI
    document.getElementById('start-processing').style.display = 'none';
    document.getElementById('stop-processing').style.display = 'inline-flex';
    document.getElementById('progress-container').style.display = 'block';
    document.getElementById('results-section').style.display = 'none';

    // Show selected operations
    this.showNotification(
      `Starting processing with operations: ${selectedOperations.join(', ')}`,
      'info',
    );

    // Process operations
    this.processOperations(selectedOperations);
  }

  stopProcessing() {
    this.isProcessing = false;

    // Update UI
    document.getElementById('start-processing').style.display = 'inline-flex';
    document.getElementById('stop-processing').style.display = 'none';

    this.showNotification('Processing stopped by user.', 'warning');
    this.showResults();
  }

  async processOperations(selectedOperations) {
    const totalFiles = this.selectedFiles.length;
    let currentFileIndex = 0;

    const processNextFile = async () => {
      if (!this.isProcessing) return;

      if (currentFileIndex >= totalFiles) {
        this.completeProcessing();
        return;
      }

      const inputFilePath = this.selectedFiles[currentFileIndex];
      const fileName = `video_${currentFileIndex + 1}.mp4`;

      try {
        // Process all operations sequentially on this single video
        await this.processVideoSequentially(
          inputFilePath,
          fileName,
          selectedOperations,
          currentFileIndex,
        );
        this.processedCount++;
      } catch (error) {
        this.showNotification(`Error processing ${fileName}: ${error.message}`, 'error');
        this.failedCount++;
      }

      currentFileIndex++;

      // Update overall progress
      const overallProgress = (currentFileIndex / totalFiles) * 100;
      document.getElementById('progress-fill').style.width = overallProgress + '%';
      document.getElementById('progress-percentage').textContent =
        Math.round(overallProgress) + '%';

      // Update elapsed time
      const elapsed = Date.now() - this.processingStartTime;
      document.getElementById('elapsed-time').textContent = this.formatTime(elapsed);

      // Update estimated time
      if (currentFileIndex > 0) {
        const avgTimePerFile = elapsed / currentFileIndex;
        const remainingFiles = totalFiles - currentFileIndex;
        const estimatedRemaining = avgTimePerFile * remainingFiles;
        document.getElementById('estimated-time').textContent = this.formatTime(estimatedRemaining);
      }

      // Continue with next file
      setTimeout(processNextFile, 500);
    };

    // Start processing
    setTimeout(processNextFile, 500);
  }

  async processVideoSequentially(inputFilePath, fileName, operations, fileIndex) {
    console.log('processVideoSequentially called with operations:', operations);
    const outputFolder = this.getOutputFolder();

    if (!outputFolder) {
      throw new Error('Output folder not specified');
    }

    // Check if we have any operations that produce output files
    const outputOperations = operations.filter((op) => op !== 'check-metadata');

    // Create temporary directory for intermediate files (only if needed)
    let tempDir = null;
    let finalOutputPath = null;

    if (outputOperations.length > 0) {
      tempDir = await window.electronAPI.pathJoin(outputFolder, `temp_${Date.now()}_${fileIndex}`);

      // Generate final output path only for operations that produce output
      const finalFileName = this.generateFinalOutputFileName(inputFilePath, outputOperations);
      finalOutputPath = await window.electronAPI.pathJoin(outputFolder, finalFileName);
    }

    try {
      // Prepare operations data for backend
      const operationsData = [];

      for (const operation of operations) {
        console.log('Processing operation:', operation);
        // Handle special operations that don't go through sequential processing
        if (operation === 'check-metadata') {
          console.log('Found check-metadata operation, calling executeMetadataCheck');
          console.log('About to call executeMetadataCheck with:', { inputFilePath, fileName });
          console.log('Current batchMetadata before call:', this.batchMetadata);
          try {
            const result = await this.executeMetadataCheck(inputFilePath, fileName);
            console.log('executeMetadataCheck returned:', result);
            console.log('batchMetadata after executeMetadataCheck:', this.batchMetadata);
            console.log('executeMetadataCheck completed successfully');
          } catch (error) {
            console.error('Error in executeMetadataCheck:', error);
            throw error;
          }
          continue;
        }

        // Remove the special handling for remove-metadata to allow sequential processing

        // Prepare operation options
        let operationOptions = {};

        switch (operation) {
          case 'remove-metadata':
            // No additional options needed for metadata removal
            break;

          case 'remove-audio':
            // No additional options needed for audio removal
            break;

          case 'add-audio':
            let audioPath;

            // Check if we're in batch mode and using folder source
            if (
              this.currentSelectionMode === 'batch' &&
              document.getElementById('audio-source-folder')?.checked
            ) {
              const audioFolderPath = document.getElementById('audio-folder-path').value;
              if (!audioFolderPath) {
                throw new Error('Audio folder not selected');
              }

              // Get random audio file from folder
              const audioFiles = await this.scanFolderForAudio(audioFolderPath);
              if (audioFiles.length === 0) {
                throw new Error('No audio files found in selected folder');
              }

              audioPath = this.getRandomFileFromArray(audioFiles);
              console.log(`Selected random audio file: ${audioPath}`);
            } else {
              // Use single file selection
              audioPath = document.getElementById('audio-file-path').value;
              if (!audioPath) {
                throw new Error('Audio file not selected');
              }
            }

            operationOptions.audioPath = audioPath;
            operationOptions.addedAudioVolume =
              parseFloat(document.getElementById('added-audio-volume').value) || 1;
            operationOptions.originalAudioVolume =
              parseFloat(document.getElementById('original-audio-volume').value) || 1;
            break;

          case 'resize':
            const width = document.getElementById('width-input').value;
            const height = document.getElementById('height-input').value;
            if (!width || !height) {
              throw new Error('Width and height must be specified');
            }
            operationOptions.width = parseInt(width);
            operationOptions.height = parseInt(height);
            break;

          case 'overlay':
            let overlayPath;

            // Check if we're in batch mode and using folder source
            if (
              this.currentSelectionMode === 'batch' &&
              document.getElementById('overlay-source-folder')?.checked
            ) {
              const overlayFolderPath = document.getElementById('overlay-folder-path').value;
              if (!overlayFolderPath) {
                throw new Error('Overlay folder not selected');
              }

              // Get random overlay file from folder
              const overlayFiles = await this.scanFolderForVideos(overlayFolderPath);
              if (overlayFiles.length === 0) {
                throw new Error('No overlay files found in selected folder');
              }

              overlayPath = this.getRandomFileFromArray(overlayFiles);
              console.log(`Selected random overlay file: ${overlayPath}`);
            } else {
              // Use single file selection
              overlayPath = document.getElementById('overlay-file-path').value;
              if (!overlayPath) {
                throw new Error('Overlay file not selected');
              }
            }

            operationOptions.overlayPath = overlayPath;
            operationOptions.opacity =
              parseFloat(document.getElementById('opacity-slider').value) || 0.5;
            break;

          case 'split':
            const duration = document.getElementById('split-duration').value;
            if (!duration) {
              throw new Error('Split duration must be specified');
            }
            operationOptions.duration = parseInt(duration);
            break;

          case 'extract-images':
            const frameRate = document.getElementById('frame-rate').value;
            operationOptions.frameRate = parseInt(frameRate) || 1;
            break;

          case 'watermark':
            const watermarkType =
              document.querySelector('input[name="watermark-type"]:checked')?.value || 'image';
            operationOptions.watermarkType = watermarkType;

            if (watermarkType === 'image') {
              const watermarkPath = document.getElementById('watermark-file-path').value;
              if (!watermarkPath) {
                throw new Error('Watermark file not selected');
              }
              operationOptions.watermarkPath = watermarkPath;
            } else if (watermarkType === 'text') {
              const watermarkText = document.getElementById('watermark-text').value;
              if (!watermarkText) {
                throw new Error('Watermark text not specified');
              }
              operationOptions.watermarkText = watermarkText;
              operationOptions.fontSize =
                parseInt(document.getElementById('watermark-font-size').value) || 24;
              operationOptions.fontColor =
                document.getElementById('watermark-font-color').value || '#ffffff';
            }

            operationOptions.position =
              document.querySelector('input[name="watermark-position"]:checked')?.value ||
              'bottom-right';
            operationOptions.opacity =
              parseFloat(document.getElementById('watermark-opacity').value) || 0.7;
            operationOptions.size = parseInt(document.getElementById('watermark-size').value) || 15;
            break;
        }

        operationsData.push({
          operation: operation,
          options: operationOptions,
        });
      }

      // Set up event listeners for sequential processing progress
      const progressHandler = (eventData) => {
        if (eventData.module === 'video-editor') {
          switch (eventData.event) {
            case 'sequential-operation-start':
              const startData = eventData.data;
              document.getElementById('current-file').textContent =
                `${fileName} - ${startData.operation} (${startData.operationIndex + 1}/${startData.totalOperations})`;

              // Update overall progress based on operation start
              if (startData.overallProgress !== undefined) {
                this.updateRealTimeProgress({ percent: startData.overallProgress });
              }
              break;

            case 'sequential-operation-complete':
              const completeData = eventData.data;
              this.showNotification(
                `✓ ${completeData.operation} completed for ${fileName} (${completeData.operationIndex + 1}/${completeData.totalOperations})`,
                'info',
              );

              // Update overall progress based on operation completion
              if (completeData.overallProgress !== undefined) {
                this.updateRealTimeProgress({ percent: completeData.overallProgress });
              }
              break;

            case 'ffmpeg-progress':
              const eventProgressData = eventData.data;
              const progressData = eventProgressData.progress || eventProgressData;

              // Calculate combined progress: overall operation progress + current operation progress
              let combinedProgress = progressData.percent || 0;

              // If we have operation context, calculate more accurate progress
              if (eventProgressData.operation && operations.length > 1) {
                const currentOpIndex = operations.findIndex(
                  (op) => op === eventProgressData.operation,
                );
                if (currentOpIndex >= 0) {
                  const baseProgress = (currentOpIndex / operations.length) * 100;
                  const operationProgress = (progressData.percent || 0) / operations.length;
                  combinedProgress = baseProgress + operationProgress;
                }
              }

              this.updateRealTimeProgress({
                percent: Math.min(combinedProgress, 100),
                elapsed: progressData.elapsed,
                estimatedRemaining: progressData.estimatedRemaining,
              });
              break;

            case 'ffmpeg-complete':
              const completeEventData = eventData.data;
              console.log('FFmpeg operation completed:', completeEventData.operation);
              // Set progress to 100% when operation completes
              this.updateRealTimeProgress({ percent: 100 });
              break;

            case 'ffmpeg-error':
              const errorEventData = eventData.data;
              console.error('FFmpeg operation failed:', errorEventData.error);
              this.showNotification(`❌ FFmpeg error: ${errorEventData.error}`, 'error');
              break;
          }
        }
      };

      // Listen for progress events
      if (window.electronAPI && window.electronAPI.onModuleEvent) {
        window.electronAPI.onModuleEvent(progressHandler);
      }

      // Call backend sequential processing only if there are operations that produce output
      if (operationsData.length > 0) {
        const processResult = await window.electronAPI.moduleAction(
          'video-editor',
          'process-video-sequential',
          {
            filePath: inputFilePath,
            operations: operationsData,
            outputPath: finalOutputPath,
            tempDir: tempDir,
          },
        );

        if (!processResult.success) {
          throw new Error(processResult.message || 'Sequential processing failed');
        }
      }

      // Clean up event listener
      if (window.electronAPI && window.electronAPI.removeModuleEventListener) {
        window.electronAPI.removeModuleEventListener(progressHandler);
      }

      // Log the final result
      const operationsText = operations.join(' → ');
      if (finalOutputPath) {
        this.logOperation('sequential-processing', inputFilePath, finalOutputPath);
      } else {
        this.logOperation('sequential-processing', inputFilePath, 'Metadata only - no output file');
      }
      this.showNotification(
        `✅ All operations completed for ${fileName}: ${operationsText}`,
        'success',
      );
    } catch (error) {
      this.showNotification(`❌ Error processing ${fileName}: ${error.message}`, 'error');
      throw error;
    }
  }

  async executeMetadataCheck(inputFilePath, fileName) {
    console.log('=== executeMetadataCheck START ===');
    console.log('executeMetadataCheck called for:', fileName);
    console.log('Input file path:', inputFilePath);
    console.log('this.batchMetadata before:', this.batchMetadata);

    try {
      console.log('About to call backend moduleAction for metadata check');

      // Call backend to get metadata
      let processResult;
      try {
        processResult = await window.electronAPI.moduleAction('video-editor', 'check-metadata', {
          filePath: inputFilePath,
        });
        console.log('Backend call completed successfully');
      } catch (backendError) {
        console.error('Backend call failed:', backendError);
        throw new Error(`Backend call failed: ${backendError.message}`);
      }

      console.log('Full processResult for metadata check:', JSON.stringify(processResult, null, 2));
      console.log('processResult.success:', processResult.success);
      console.log('processResult.data:', processResult.data);
      console.log('processResult type:', typeof processResult);
      console.log('processResult keys:', Object.keys(processResult || {}));

      // Additional validation
      if (!processResult) {
        throw new Error('No response received from backend');
      }

      // Extract the actual result from the IPC wrapper
      const actualResult = processResult.data || processResult;
      console.log('actualResult:', actualResult);
      console.log('actualResult.success:', actualResult.success);
      console.log('actualResult.metadata exists:', !!actualResult.metadata);

      if (actualResult.success && actualResult.metadata) {
        console.log('Metadata found, saving to txt file');
        console.log('Metadata to be saved:', actualResult.metadata);
        console.log('actualResult object structure:', Object.keys(actualResult));

        // Get output folder
        const outputFolder = this.getOutputFolder();
        console.log('Output folder:', outputFolder);
        if (!outputFolder) {
          throw new Error('Output folder not specified');
        }

        // Generate metadata txt filename
        const baseFileName = fileName.replace(/\.[^/.]+$/, ''); // Remove extension
        const metadataFileName = `${baseFileName}_metadata.txt`;
        console.log('Generated metadata filename:', metadataFileName);
        const metadataFilePath = await window.electronAPI.pathJoin(outputFolder, metadataFileName);
        console.log('Full metadata file path:', metadataFilePath);

        // Format metadata as readable text using the updated metadataToText function
        const metadataText = this.metadataToText(fileName, actualResult.metadata);

        // Add file path information at the beginning
        const finalMetadataText = metadataText.replace(
          `File: ${fileName}\n`,
          `File: ${fileName}\nFile Path: ${inputFilePath}\n`,
        );

        // Save metadata to file
        console.log('About to save metadata file...');
        console.log('File path:', metadataFilePath);
        console.log('Content length:', metadataText.length);
        console.log('Content preview:', metadataText.substring(0, 200) + '...');

        try {
          console.log('Calling window.electronAPI.writeFile...');
          await window.electronAPI.writeFile(metadataFilePath, finalMetadataText);
          console.log('writeFile completed successfully');
          console.log('Metadata saved to:', metadataFilePath);
          this.showNotification(`✓ Metadata saved to ${metadataFileName}`, 'success');
        } catch (writeError) {
          console.error('Error saving metadata file:', writeError);
          console.error('writeError details:', writeError);
          throw new Error(`Failed to save metadata file: ${writeError.message}`);
        }

        console.log('=== executeMetadataCheck END SUCCESS ===');
        return { success: true, outputPath: metadataFilePath };
      } else {
        console.log('No metadata in actualResult or operation failed');
        console.log('actualResult.message:', actualResult.message);
        const errorMsg = actualResult.message || 'Failed to get metadata';
        console.log('=== executeMetadataCheck END FAILURE ===');
        throw new Error(errorMsg);
      }
    } catch (error) {
      console.error('Error checking metadata:', error);
      console.error('Error stack:', error.stack);
      this.showNotification(
        `❌ Error checking metadata for ${fileName}: ${error.message}`,
        'error',
      );
      console.log('=== executeMetadataCheck END ERROR ===');
      throw error;
    }
  }

  async executeMetadataRemoval(inputFilePath, fileName) {
    console.log('=== executeMetadataRemoval START ===');
    console.log('executeMetadataRemoval called for:', fileName);
    console.log('Input file path:', inputFilePath);

    try {
      // Get output folder
      const outputFolder = this.getOutputFolder();
      if (!outputFolder) {
        throw new Error('Output folder not specified');
      }

      // Generate output filename
      const outputFileName = this.generateOutputFileName(
        inputFilePath,
        'remove-metadata',
        fileName,
      );
      const outputPath = await window.electronAPI.pathJoin(outputFolder, outputFileName);

      console.log('About to call backend moduleAction for metadata removal');
      console.log('Output path:', outputPath);

      // Call backend to remove metadata
      let processResult;
      try {
        processResult = await window.electronAPI.moduleAction('video-editor', 'remove-metadata', {
          filePath: inputFilePath,
          outputPath: outputPath,
        });
        console.log('Backend call completed successfully');
      } catch (backendError) {
        console.error('Backend call failed:', backendError);
        throw new Error(`Backend call failed: ${backendError.message}`);
      }

      console.log(
        'Full processResult for metadata removal:',
        JSON.stringify(processResult, null, 2),
      );

      // Additional validation
      if (!processResult) {
        throw new Error('No response received from backend');
      }

      // Extract the actual result from the IPC wrapper
      const actualResult = processResult.data || processResult;
      console.log('actualResult:', actualResult);
      console.log('actualResult.success:', actualResult.success);

      if (actualResult.success) {
        console.log('Metadata removal successful');
        this.showNotification(`✓ Metadata removed from ${fileName}`, 'success');
        this.logOperation('remove-metadata', inputFilePath, actualResult.outputPath || outputPath);

        console.log('=== executeMetadataRemoval END SUCCESS ===');
        return { success: true, outputPath: actualResult.outputPath || outputPath };
      } else {
        console.log('Metadata removal failed');
        console.log('actualResult.message:', actualResult.message);
        const errorMsg = actualResult.message || 'Failed to remove metadata';
        console.log('=== executeMetadataRemoval END FAILURE ===');
        throw new Error(errorMsg);
      }
    } catch (error) {
      console.error('Error removing metadata:', error);
      console.error('Error stack:', error.stack);
      this.showNotification(
        `❌ Error removing metadata from ${fileName}: ${error.message}`,
        'error',
      );
      console.log('=== executeMetadataRemoval END ERROR ===');
      throw error;
    }
  }

  async executeOperation(operation, fileName) {
    return new Promise(async (resolve, reject) => {
      try {
        // Get the output folder
        const outputFolder = this.getOutputFolder();
        if (!outputFolder) {
          reject(new Error('Output folder not specified'));
          return;
        }

        // Get the current file being processed
        const currentFileIndex = this.processedCount;
        const inputFilePath = this.selectedFiles[currentFileIndex];

        // Generate output file path (only for operations that produce output)
        const outputFileName = this.generateOutputFileName(inputFilePath, operation, fileName);
        let outputPath = null;
        if (outputFileName) {
          outputPath = await window.electronAPI.pathJoin(outputFolder, outputFileName);
        }

        // Simulate operation execution time
        const executionTime = 1000 + Math.random() * 2000; // 1-3 seconds

        setTimeout(async () => {
          try {
            // Set up progress tracking for this specific operation
            const progressHandler = (eventData) => {
              if (eventData.module === 'video-editor') {
                switch (eventData.event) {
                  case 'ffmpeg-progress':
                    const data = eventData.data;
                    if (data.inputPath === inputFilePath && data.operation === operation) {
                      this.updateRealTimeProgress(data.progress);
                    }
                    break;

                  case 'ffmpeg-complete':
                    const completeData = eventData.data;
                    if (
                      completeData.inputPath === inputFilePath &&
                      completeData.operation === operation
                    ) {
                      console.log('FFmpeg operation completed:', completeData.operation);
                      this.updateRealTimeProgress({ percent: 100 });
                    }
                    break;

                  case 'ffmpeg-error':
                    const errorData = eventData.data;
                    if (
                      errorData.inputPath === inputFilePath &&
                      errorData.operation === operation
                    ) {
                      console.error('FFmpeg operation failed:', errorData.error);
                      this.showNotification(`❌ FFmpeg error: ${errorData.error}`, 'error');
                    }
                    break;
                }
              }
            };

            // Listen for FFmpeg progress events
            if (window.electronAPI && window.electronAPI.onModuleEvent) {
              window.electronAPI.onModuleEvent(progressHandler);
            }

            // Prepare operation options based on operation type
            let operationOptions = {};

            // Only add outputPath for operations that produce output files
            if (outputPath) {
              operationOptions.outputPath = outputPath;
            }

            // Add specific options for each operation
            switch (operation) {
              case 'add-audio':
                let audioPath;

                // Check if we're in batch mode and using folder source
                if (
                  this.currentSelectionMode === 'batch' &&
                  document.getElementById('audio-source-folder')?.checked
                ) {
                  const audioFolderPath = document.getElementById('audio-folder-path').value;
                  if (!audioFolderPath) {
                    reject(new Error('Audio folder not selected'));
                    return;
                  }

                  // Get random audio file from folder
                  const audioFiles = await this.scanFolderForAudio(audioFolderPath);
                  if (audioFiles.length === 0) {
                    reject(new Error('No audio files found in selected folder'));
                    return;
                  }

                  audioPath = this.getRandomFileFromArray(audioFiles);
                  console.log(`Selected random audio file: ${audioPath}`);
                } else {
                  // Use single file selection
                  audioPath = document.getElementById('audio-file-path').value;
                  if (!audioPath) {
                    reject(new Error('Audio file not selected'));
                    return;
                  }
                }

                operationOptions.audioPath = audioPath;
                operationOptions.addedAudioVolume =
                  parseFloat(document.getElementById('added-audio-volume').value) || 1;
                operationOptions.originalAudioVolume =
                  parseFloat(document.getElementById('original-audio-volume').value) || 1;
                break;

              case 'resize':
                const width = document.getElementById('width-input').value;
                const height = document.getElementById('height-input').value;
                if (!width || !height) {
                  reject(new Error('Width and height must be specified'));
                  return;
                }
                operationOptions.width = parseInt(width);
                operationOptions.height = parseInt(height);
                break;

              case 'overlay':
                let overlayPath;

                // Check if we're in batch mode and using folder source
                if (
                  this.currentSelectionMode === 'batch' &&
                  document.getElementById('overlay-source-folder')?.checked
                ) {
                  const overlayFolderPath = document.getElementById('overlay-folder-path').value;
                  if (!overlayFolderPath) {
                    reject(new Error('Overlay folder not selected'));
                    return;
                  }

                  // Get random overlay file from folder
                  const overlayFiles = await this.scanFolderForVideos(overlayFolderPath);
                  if (overlayFiles.length === 0) {
                    reject(new Error('No overlay files found in selected folder'));
                    return;
                  }

                  overlayPath = this.getRandomFileFromArray(overlayFiles);
                  console.log(`Selected random overlay file: ${overlayPath}`);
                } else {
                  // Use single file selection
                  overlayPath = document.getElementById('overlay-file-path').value;
                  if (!overlayPath) {
                    reject(new Error('Overlay file not selected'));
                    return;
                  }
                }

                operationOptions.overlayPath = overlayPath;
                operationOptions.opacity =
                  parseFloat(document.getElementById('opacity-slider').value) || 0.5;
                break;

              case 'split':
                const duration = document.getElementById('split-duration').value;
                if (!duration) {
                  reject(new Error('Split duration must be specified'));
                  return;
                }
                operationOptions.duration = parseInt(duration);
                break;

              case 'extract-images':
                const frameRate = document.getElementById('frame-rate').value;
                operationOptions.frameRate = parseInt(frameRate) || 1;
                break;

              case 'watermark':
                if (!this.validateWatermarkInputs()) {
                  reject(new Error('Watermark input not provided'));
                  return;
                }

                const watermarkType =
                  document.querySelector('input[name="watermark-type"]:checked')?.value || 'image';

                if (watermarkType === 'image') {
                  operationOptions.watermarkPath =
                    document.getElementById('watermark-file-path').value;
                } else {
                  operationOptions.watermarkText = document.getElementById('watermark-text').value;
                  operationOptions.fontSize =
                    parseInt(document.getElementById('watermark-font-size').value) || 24;
                  operationOptions.fontColor =
                    document.getElementById('watermark-font-color').value || '#ffffff';
                }

                operationOptions.position =
                  document.querySelector('input[name="watermark-position"]:checked')?.value ||
                  'bottom-right';
                operationOptions.opacity =
                  parseFloat(document.getElementById('watermark-opacity').value) || 0.7;
                operationOptions.size =
                  parseInt(document.getElementById('watermark-size').value) || 10;
                break;
            }

            // Call the backend processing function
            const processResult = await window.electronAPI.moduleAction(
              'video-editor',
              'process-video',
              {
                operation: operation,
                filePath: inputFilePath,
                options: operationOptions,
              },
            );

            // Clean up event listener
            if (window.electronAPI && window.electronAPI.removeModuleEventListener) {
              window.electronAPI.removeModuleEventListener(progressHandler);
            }

            if (processResult.success) {
              switch (operation) {
                case 'check-metadata':
                  // For metadata check, show the metadata in a modal
                  console.log('check-metadata case reached, processResult:', processResult);
                  console.log('metadata exists:', !!processResult.metadata);

                  if (processResult.metadata) {
                    // Store metadata for batch export
                    this.batchMetadata.push({
                      fileName: fileName,
                      filePath: inputFilePath,
                      metadata: processResult.metadata,
                    });

                    console.log('Modal display condition check:');
                    console.log('selectedFiles.length:', this.selectedFiles.length);
                    console.log('processedCount:', this.processedCount);
                    console.log('selectedFiles.length - 1:', this.selectedFiles.length - 1);

                    // Show modal for single file or last file in batch
                    if (
                      this.selectedFiles.length === 1 ||
                      this.processedCount === this.selectedFiles.length - 1
                    ) {
                      console.log('Calling showMetadataModal');
                      this.showMetadataModal(fileName, processResult.metadata);
                    } else {
                      console.log('Modal not shown - condition not met');
                    }
                  } else {
                    console.log('No metadata in processResult');
                  }
                  this.showNotification(`✓ Metadata checked for ${fileName}`, 'success');
                  this.logOperation(operation, inputFilePath, 'Metadata displayed');
                  resolve();
                  break;

                case 'remove-audio':
                  this.showNotification(
                    `✓ Audio removed from ${fileName} → ${outputPath}`,
                    'success',
                  );
                  this.logOperation(operation, inputFilePath, outputPath);
                  resolve();
                  break;

                case 'add-audio':
                  this.showNotification(`✓ Audio added to ${fileName} → ${outputPath}`, 'success');
                  this.logOperation(operation, inputFilePath, outputPath);
                  resolve();
                  break;

                case 'resize':
                  const width = document.getElementById('width-input').value;
                  const height = document.getElementById('height-input').value;
                  this.showNotification(
                    `✓ ${fileName} resized to ${width}x${height} → ${outputPath}`,
                    'success',
                  );
                  this.logOperation(operation, inputFilePath, outputPath);
                  resolve();
                  break;

                case 'overlay':
                  this.showNotification(
                    `✓ Overlay applied to ${fileName} → ${outputPath}`,
                    'success',
                  );
                  this.logOperation(operation, inputFilePath, outputPath);
                  resolve();
                  break;

                case 'split':
                  const duration = document.getElementById('split-duration').value;
                  this.showNotification(
                    `✓ ${fileName} split into ${duration}s segments → ${outputFolder}`,
                    'success',
                  );
                  this.logOperation(operation, inputFilePath, outputFolder);
                  resolve();
                  break;

                case 'extract-images':
                  const frameRate = document.getElementById('frame-rate').value;
                  this.showNotification(
                    `✓ Images extracted from ${fileName} at ${frameRate} fps → ${outputFolder}`,
                    'success',
                  );
                  this.logOperation(operation, inputFilePath, outputFolder);
                  resolve();
                  break;

                case 'watermark':
                  this.showNotification(
                    `✓ Watermark added to ${fileName} → ${outputPath}`,
                    'success',
                  );
                  this.logOperation(operation, inputFilePath, outputPath);
                  resolve();
                  break;

                default:
                  reject(new Error(`Unknown operation: ${operation}`));
              }
            } else {
              reject(new Error(processResult.message || 'Processing failed'));
            }
          } catch (error) {
            reject(error);
          }
        }, executionTime);
      } catch (error) {
        reject(error);
      }
    });
  }

  async executeSequentialOperation(operation, inputPath, outputPath, fileName) {
    return new Promise(async (resolve, reject) => {
      try {
        // Set up progress tracking for this specific operation
        const progressHandler = (eventData) => {
          if (eventData.module === 'video-editor') {
            switch (eventData.event) {
              case 'ffmpeg-progress':
                const data = eventData.data;
                if (data.inputPath === inputPath && data.operation === operation) {
                  this.updateRealTimeProgress(data.progress);
                }
                break;

              case 'ffmpeg-complete':
                const completeData = eventData.data;
                if (completeData.inputPath === inputPath && completeData.operation === operation) {
                  console.log('FFmpeg operation completed:', completeData.operation);
                  this.updateRealTimeProgress({ percent: 100 });
                }
                break;

              case 'ffmpeg-error':
                const errorData = eventData.data;
                if (errorData.inputPath === inputPath && errorData.operation === operation) {
                  console.error('FFmpeg operation failed:', errorData.error);
                  this.showNotification(`❌ FFmpeg error: ${errorData.error}`, 'error');
                }
                break;
            }
          }
        };

        // Listen for FFmpeg progress events
        if (window.electronAPI && window.electronAPI.onModuleEvent) {
          window.electronAPI.onModuleEvent(progressHandler);
        }

        // Prepare operation options based on operation type
        let operationOptions = {
          outputPath: outputPath,
        };

        // Add specific options for each operation
        switch (operation) {
          case 'add-audio':
            const audioPath = document.getElementById('audio-file-path').value;
            if (!audioPath) {
              reject(new Error('Audio file not selected'));
              return;
            }
            operationOptions.audioPath = audioPath;
            operationOptions.addedAudioVolume =
              parseFloat(document.getElementById('added-audio-volume').value) || 1;
            operationOptions.originalAudioVolume =
              parseFloat(document.getElementById('original-audio-volume').value) || 1;
            break;

          case 'resize':
            const width = document.getElementById('width-input').value;
            const height = document.getElementById('height-input').value;
            if (!width || !height) {
              reject(new Error('Width and height must be specified'));
              return;
            }
            operationOptions.width = parseInt(width);
            operationOptions.height = parseInt(height);
            break;

          case 'overlay':
            const overlayPath = document.getElementById('overlay-file-path').value;
            if (!overlayPath) {
              reject(new Error('Overlay file not selected'));
              return;
            }
            operationOptions.overlayPath = overlayPath;
            operationOptions.opacity =
              parseFloat(document.getElementById('opacity-slider').value) || 0.5;
            break;

          case 'split':
            const duration = document.getElementById('split-duration').value;
            if (!duration) {
              reject(new Error('Split duration must be specified'));
              return;
            }
            operationOptions.duration = parseInt(duration);
            break;

          case 'extract-images':
            const frameRate = document.getElementById('frame-rate').value;
            operationOptions.frameRate = parseInt(frameRate) || 1;
            break;

          case 'watermark':
            if (!this.validateWatermarkInputs()) {
              reject(new Error('Watermark input not provided'));
              return;
            }

            const watermarkType =
              document.querySelector('input[name="watermark-type"]:checked')?.value || 'image';

            if (watermarkType === 'image') {
              operationOptions.watermarkPath = document.getElementById('watermark-file-path').value;
            } else {
              operationOptions.watermarkText = document.getElementById('watermark-text').value;
              operationOptions.fontSize =
                parseInt(document.getElementById('watermark-font-size').value) || 24;
              operationOptions.fontColor =
                document.getElementById('watermark-font-color').value || '#ffffff';
            }

            operationOptions.position =
              document.querySelector('input[name="watermark-position"]:checked')?.value ||
              'bottom-right';
            operationOptions.opacity =
              parseFloat(document.getElementById('watermark-opacity').value) || 0.7;
            operationOptions.size = parseInt(document.getElementById('watermark-size').value) || 10;
            break;
        }

        // Call the backend processing function
        const processResult = await window.electronAPI.moduleAction(
          'video-editor',
          'process-video',
          {
            operation: operation,
            filePath: inputPath,
            options: operationOptions,
          },
        );

        // Clean up event listener
        if (window.electronAPI && window.electronAPI.removeModuleEventListener) {
          window.electronAPI.removeModuleEventListener(progressHandler);
        }

        if (processResult.success) {
          resolve(processResult);
        } else {
          reject(new Error(processResult.message || 'Processing failed'));
        }
      } catch (error) {
        reject(error);
      }
    });
  }

  // executeMetadataCheck method is already defined earlier in the class with full implementation

  generateFinalOutputFileName(inputFilePath, operations) {
    try {
      const pathParts = inputFilePath.split(/[\\/]/);
      const fileName = pathParts[pathParts.length - 1];
      const baseName = fileName.replace(/\.[^/.]+$/, ''); // Remove extension
      const fileExtension = fileName.match(/\.[^/.]+$/)?.[0] || '.mp4'; // Get original extension or default to .mp4

      // Generate unique code (timestamp + random)
      const timestamp = Date.now();
      const randomCode = Math.random().toString(36).substring(2, 8).toUpperCase();
      const uniqueCode = `${timestamp}_${randomCode}`;

      // Use original filename with unique code
      return `${baseName}_${uniqueCode}${fileExtension}`;
    } catch (error) {
      const timestamp = Date.now();
      const randomCode = Math.random().toString(36).substring(2, 8).toUpperCase();
      return `processed_video_${timestamp}_${randomCode}.mp4`;
    }
  }

  async ensureDirectoryExists(dirPath) {
    try {
      if (window.electronAPI && window.electronAPI.ensureDirectory) {
        await window.electronAPI.ensureDirectory(dirPath);
      } else {
        // Fallback: try to create using moduleAction
        await window.electronAPI.moduleAction('video-editor', 'ensure-directory', {
          path: dirPath,
        });
      }
    } catch (error) {
      console.error('Error creating directory:', error);
      throw error;
    }
  }

  async cleanupTempDirectory(tempDir) {
    try {
      if (window.electronAPI && window.electronAPI.removeDirectory) {
        await window.electronAPI.removeDirectory(tempDir);
      } else {
        // Fallback: try to remove using moduleAction
        await window.electronAPI.moduleAction('video-editor', 'remove-directory', {
          path: tempDir,
        });
      }
    } catch (error) {
      console.warn('Warning: Could not clean up temporary directory:', error);
    }
  }

  completeProcessing() {
    this.isProcessing = false;
    this.processedCount = this.selectedFiles.length;
    this.failedCount = 0; // Simulate no failures for demo

    console.log('completeProcessing called');
    console.log(
      'batchMetadata length:',
      this.batchMetadata ? this.batchMetadata.length : 'undefined',
    );
    console.log('batchMetadata content:', this.batchMetadata);

    // Update UI
    document.getElementById('start-processing').style.display = 'inline-flex';
    document.getElementById('stop-processing').style.display = 'none';
    document.getElementById('progress-container').style.display = 'none';

    this.showNotification(
      `Processing completed! ${this.selectedOperations.length} operations applied to ${this.processedCount} files.`,
      'success',
    );

    // Show metadata modal if metadata was collected during processing
    if (this.batchMetadata && this.batchMetadata.length > 0) {
      console.log('Calling showBatchMetadataModal');
      this.showBatchMetadataModal();
    } else {
      console.log('No metadata to show or batchMetadata is empty');
    }

    this.showResults();
  }

  showResults() {
    const totalTime = Date.now() - this.processingStartTime;

    document.getElementById('processed-count').textContent = this.processedCount;
    document.getElementById('failed-count').textContent = this.failedCount;
    document.getElementById('total-time').textContent = this.formatTime(totalTime);

    // Display detailed results
    const summary = {
      operations: this.getSelectedOperations(),
      filesProcessed: this.processedCount,
      filesFailed: this.failedCount,
      totalTime: this.formatTime(totalTime),
    };
    this.displayResults(summary);

    document.getElementById('results-section').style.display = 'block';
    document.getElementById('results-section').scrollIntoView({ behavior: 'smooth' });
  }

  displayResults(summary) {
    const resultsContent = document.getElementById('results-content');
    const operationsText = summary.operations ? summary.operations.join(', ') : 'None';
    const outputFolder = this.getOutputFolder();

    resultsContent.innerHTML = `
            <div class="result-item">
                <span class="result-label">Operations:</span>
                <span class="result-value">${operationsText}</span>
            </div>
            <div class="result-item">
                <span class="result-label">Files Processed:</span>
                <span class="result-value">${summary.filesProcessed}</span>
            </div>
            <div class="result-item">
                <span class="result-label">Files Failed:</span>
                <span class="result-value">${summary.filesFailed}</span>
            </div>
            <div class="result-item">
                <span class="result-label">Total Time:</span>
                <span class="result-value">${summary.totalTime}</span>
            </div>
            <div class="result-item">
                <span class="result-label">Output Folder:</span>
                <span class="result-value">${outputFolder || 'Not specified'}</span>
            </div>
        `;
  }

  formatTime(milliseconds) {
    const seconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;

    return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
  }

  updateRealTimeProgress(progressData) {
    if (!progressData) return;

    // Handle both number and object input
    const percent = typeof progressData === 'number' ? progressData : progressData.percent || 0;
    const elapsed = progressData.elapsed || 0;
    const estimatedRemaining = progressData.estimatedRemaining || 0;

    // Update progress bar
    const progressFill = document.getElementById('progress-fill');
    const progressPercentage = document.getElementById('progress-percentage');
    const elapsedTime = document.getElementById('elapsed-time');
    const estimatedTime = document.getElementById('estimated-time');

    if (progressFill) {
      progressFill.style.width = Math.round(percent) + '%';
    }

    if (progressPercentage) {
      progressPercentage.textContent = Math.round(percent) + '%';
    }

    if (elapsedTime && elapsed > 0) {
      elapsedTime.textContent = this.formatTime(elapsed);
    }

    if (estimatedTime && estimatedRemaining > 0) {
      estimatedTime.textContent = this.formatTime(estimatedRemaining);
    }

    // Log detailed progress for debugging
    if (elapsed > 0 || estimatedRemaining > 0) {
      console.log(
        `Progress: ${Math.round(percent)}% - Elapsed: ${this.formatTime(elapsed)} - ETA: ${this.formatTime(estimatedRemaining)}`,
      );
    } else {
      console.log(`Progress: ${Math.round(percent)}%`);
    }
  }

  clearAll() {
    // Clear file selections
    document.getElementById('video-file-path').value = '';
    document.getElementById('video-folder-path').value = '';
    document.getElementById('output-folder-path').value = '';
    document.getElementById('batch-output-folder-path').value = '';
    document.getElementById('audio-file-path').value = '';
    document.getElementById('overlay-file-path').value = '';
    document.getElementById('watermark-file-path').value = '';

    // Clear operation inputs
    document.getElementById('width-input').value = '';
    document.getElementById('height-input').value = '';
    document.getElementById('split-duration').value = '';
    document.getElementById('frame-rate').value = '1';
    document.getElementById('opacity-slider').value = '0.5';
    document.getElementById('opacity-value').textContent = '0.5';
    document.getElementById('watermark-opacity').value = '0.7';
    document.getElementById('watermark-opacity-value').textContent = '0.7';
    document.getElementById('watermark-position').value = 'top-left';

    // Reset volume controls
    document.getElementById('added-audio-volume').value = '1';
    document.getElementById('added-audio-volume-value').textContent = '100%';
    document.getElementById('original-audio-volume').value = '1';
    document.getElementById('original-audio-volume-value').textContent = '100%';

    // Reset aspect ratio selector
    const aspectRatioSelect = document.getElementById('aspect-ratio-select');
    if (aspectRatioSelect) {
      aspectRatioSelect.value = 'custom';
      this.handleAspectRatioChange('custom');
    }

    // Clear all operation checkboxes
    const checkboxes = [
      'check-metadata-option',
      'remove-metadata-option',
      'remove-audio-option',
      'add-audio-option',
      'resize-option',
      'overlay-option',
      'split-option',
      'extract-images-option',
      'watermark-option',
    ];
    checkboxes.forEach((id) => {
      const checkbox = document.getElementById(id);
      if (checkbox) checkbox.checked = false;
    });

    // Reset to single mode
    this.currentSelectionMode = 'single';
    const container = document.querySelector('#module-ui-content .video-editor-container');
    const tabButtons = container.querySelectorAll('.tab-button');
    const tabPanels = container.querySelectorAll('.tab-panel');

    // Reset tab states
    tabButtons.forEach((btn) => btn.classList.remove('active'));
    tabPanels.forEach((panel) => panel.classList.remove('active'));

    // Activate single tab
    const singleTabBtn = container.querySelector('[data-tab="single"]');
    const singleTabPanel = container.querySelector('#single-tab');
    if (singleTabBtn) singleTabBtn.classList.add('active');
    if (singleTabPanel) singleTabPanel.classList.add('active');

    // Clear internal state
    this.selectedFiles = [];
    this.outputFolder = '';
    this.batchOutputFolder = '';
    this.currentOperation = null;
    this.selectedOperations = [];

    // Hide results
    document.getElementById('results-section').style.display = 'none';
    document.getElementById('progress-container').style.display = 'none';

    this.showNotification('All selections cleared.', 'info');
    this.updateUI();
  }

  resetSettings() {
    // Clear ALL file selections
    document.getElementById('video-file-path').value = '';
    document.getElementById('video-folder-path').value = '';
    document.getElementById('output-folder-path').value = '';
    document.getElementById('batch-output-folder-path').value = '';
    document.getElementById('audio-file-path').value = '';
    document.getElementById('overlay-file-path').value = '';
    document.getElementById('watermark-file-path').value = '';

    // Clear operation inputs
    document.getElementById('width-input').value = '';
    document.getElementById('height-input').value = '';
    document.getElementById('split-duration').value = '';
    document.getElementById('frame-rate').value = '1';
    document.getElementById('opacity-slider').value = '0.5';
    document.getElementById('opacity-value').textContent = '0.5';
    document.getElementById('watermark-opacity').value = '0.7';
    document.getElementById('watermark-opacity-value').textContent = '0.7';

    // Reset watermark position radio buttons
    const watermarkPositionRadios = document.querySelectorAll('input[name="watermark-position"]');
    watermarkPositionRadios.forEach((radio) => {
      radio.checked = radio.value === 'bottom-right'; // Set default
    });

    // Reset watermark type radio buttons
    const watermarkTypeRadios = document.querySelectorAll('input[name="watermark-type"]');
    watermarkTypeRadios.forEach((radio) => {
      radio.checked = radio.value === 'image'; // Set default
    });

    // Reset watermark text and styling
    const watermarkText = document.getElementById('watermark-text');
    if (watermarkText) watermarkText.value = '';

    const watermarkFontSize = document.getElementById('watermark-font-size');
    const watermarkFontSizeValue = document.getElementById('watermark-font-size-value');
    if (watermarkFontSize && watermarkFontSizeValue) {
      watermarkFontSize.value = '24';
      watermarkFontSizeValue.textContent = '24px';
    }

    const watermarkFontColor = document.getElementById('watermark-font-color');
    if (watermarkFontColor) watermarkFontColor.value = '#ffffff';

    const watermarkSize = document.getElementById('watermark-size');
    const watermarkSizeValue = document.getElementById('watermark-size-value');
    if (watermarkSize && watermarkSizeValue) {
      watermarkSize.value = '15';
      watermarkSizeValue.textContent = '15%';
    }

    // Reset volume controls
    document.getElementById('added-audio-volume').value = '1';
    document.getElementById('added-audio-volume-value').textContent = '100%';
    document.getElementById('original-audio-volume').value = '1';
    document.getElementById('original-audio-volume-value').textContent = '100%';

    // Reset aspect ratio selector
    const aspectRatioSelect = document.getElementById('aspect-ratio-select');
    if (aspectRatioSelect) {
      aspectRatioSelect.value = 'custom';
      this.handleAspectRatioChange('custom');
    }

    // Clear all operation checkboxes
    const checkboxes = [
      'check-metadata-option',
      'remove-metadata-option',
      'remove-audio-option',
      'add-audio-option',
      'resize-option',
      'overlay-option',
      'split-option',
      'extract-images-option',
      'watermark-option',
    ];
    checkboxes.forEach((id) => {
      const checkbox = document.getElementById(id);
      if (checkbox) {
        checkbox.checked = false;
        // Update visual state
        this.updateCheckboxVisualState(checkbox);
      }
    });

    // Clear internal operation state
    this.currentOperation = null;
    this.selectedOperations = [];
    this.selectedFiles = [];

    // Reset to single mode
    this.currentSelectionMode = 'single';
    const container = document.querySelector('#module-ui-content .video-editor-container');
    if (container) {
      const tabButtons = container.querySelectorAll('.tab-button');
      const tabPanels = container.querySelectorAll('.tab-panel');

      // Reset tab states
      tabButtons.forEach((btn) => btn.classList.remove('active'));
      tabPanels.forEach((panel) => panel.classList.remove('active'));

      // Activate single tab
      const singleTabBtn = container.querySelector('[data-tab="single"]');
      const singleTabPanel = container.querySelector('#single-tab');
      if (singleTabBtn) singleTabBtn.classList.add('active');
      if (singleTabPanel) singleTabPanel.classList.add('active');
    }

    // Hide results
    document.getElementById('results-section').style.display = 'none';
    document.getElementById('progress-container').style.display = 'none';

    this.showNotification('All settings reset successfully.', 'info');
    this.updateUI();
  }

  initAspectRatioPresets() {
    // Initialize with custom aspect ratio selected
    this.handleAspectRatioChange('custom');
  }

  handleAspectRatioChange(aspectRatio) {
    const presetButtonsContainer = document.getElementById('preset-buttons');
    const customInputs = document.querySelector('.dimension-inputs');

    if (!presetButtonsContainer || !customInputs) return;

    // Clear existing preset buttons
    presetButtonsContainer.innerHTML = '';

    if (aspectRatio === 'custom') {
      // Show custom inputs, hide presets
      customInputs.style.display = 'flex';
      document.querySelector('.resolution-presets').style.display = 'none';
    } else {
      // Hide custom inputs, show presets
      customInputs.style.display = 'none';
      document.querySelector('.resolution-presets').style.display = 'block';

      // Generate resolution presets based on aspect ratio
      const resolutions = this.getResolutionsForAspectRatio(aspectRatio);

      resolutions.forEach((resolution) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn btn-outline-secondary btn-preset';
        button.textContent = `${resolution.width}x${resolution.height}`;
        button.dataset.dimensions = `${resolution.width}x${resolution.height}`;

        button.addEventListener('click', () => {
          document.getElementById('width-input').value = resolution.width;
          document.getElementById('height-input').value = resolution.height;
        });

        presetButtonsContainer.appendChild(button);
      });
    }
  }

  getResolutionsForAspectRatio(aspectRatio) {
    const resolutions = {
      '16:9': [
        { width: 1920, height: 1080 },
        { width: 1280, height: 720 },
        { width: 854, height: 480 },
        { width: 640, height: 360 },
      ],
      '9:16': [
        { width: 1080, height: 1920 },
        { width: 720, height: 1280 },
        { width: 480, height: 854 },
        { width: 360, height: 640 },
      ],
      '1:1': [
        { width: 1080, height: 1080 },
        { width: 720, height: 720 },
        { width: 480, height: 480 },
        { width: 360, height: 360 },
      ],
      '4:5': [
        { width: 1080, height: 1350 },
        { width: 864, height: 1080 },
        { width: 720, height: 900 },
        { width: 480, height: 600 },
      ],
    };

    return resolutions[aspectRatio] || [];
  }

  clearSelectedFiles() {
    this.selectedFiles = [];

    // Clear input fields based on current mode
    if (this.currentSelectionMode === 'single') {
      document.getElementById('video-file-path').value = '';
    } else if (this.currentSelectionMode === 'batch') {
      document.getElementById('video-folder-path').value = '';
    }

    this.updateUI();
  }

  showHelpModal() {
    document.getElementById('help-modal').classList.add('show');
  }

  hideHelpModal() {
    document.getElementById('help-modal').classList.remove('show');
  }

  showMetadataModal(fileName, metadata) {
    console.log(
      'showMetadataModal called with:',
      fileName,
      'batchMetadata length:',
      this.batchMetadata.length,
    );

    // Create metadata modal if it doesn't exist
    let metadataModal = document.getElementById('metadata-modal');
    if (!metadataModal) {
      console.log('Creating new metadata modal');
      metadataModal = this.createMetadataModal();
      document.body.appendChild(metadataModal);
    } else {
      console.log('Using existing metadata modal');
    }

    // Store metadata for export
    this.currentMetadata = { fileName, metadata };

    // Update batch export button visibility
    const exportBatchBtn = metadataModal.querySelector('#export-batch-btn');
    const exportTxtBtn = metadataModal.querySelector('#export-metadata-btn');

    console.log('Export buttons found:', {
      exportBatchBtn: !!exportBatchBtn,
      exportTxtBtn: !!exportTxtBtn,
    });

    if (exportBatchBtn) {
      if (this.batchMetadata.length > 1) {
        exportBatchBtn.style.display = 'inline-block';
        console.log('Showing batch export button');
      } else {
        exportBatchBtn.style.display = 'none';
        console.log('Hiding batch export button');
      }
    }

    // Populate metadata content
    const modalTitle = metadataModal.querySelector('.modal-title');
    const modalBody = metadataModal.querySelector('.modal-body');

    modalTitle.textContent = `Metadata: ${fileName}`;

    let metadataHtml = '<div class="metadata-content">';

    // Format metadata
    if (metadata.format) {
      metadataHtml += '<h5>Format Information</h5>';
      metadataHtml += '<table class="table table-sm">';
      metadataHtml += `<tr><td><strong>Duration:</strong></td><td>${this.formatDuration(metadata.format.duration)}</td></tr>`;
      metadataHtml += `<tr><td><strong>Size:</strong></td><td>${this.formatFileSize(metadata.format.size)}</td></tr>`;
      metadataHtml += `<tr><td><strong>Bitrate:</strong></td><td>${this.formatBitrate(metadata.format.bit_rate)}</td></tr>`;
      metadataHtml += `<tr><td><strong>Format:</strong></td><td>${metadata.format.format_name || 'Unknown'}</td></tr>`;
      metadataHtml += '</table>';
    }

    if (metadata.video) {
      metadataHtml += '<h5>Video Information</h5>';
      metadataHtml += '<table class="table table-sm">';
      metadataHtml += `<tr><td><strong>Codec:</strong></td><td>${metadata.video.codec}</td></tr>`;
      metadataHtml += `<tr><td><strong>Resolution:</strong></td><td>${metadata.video.width}x${metadata.video.height}</td></tr>`;
      metadataHtml += `<tr><td><strong>Frame Rate:</strong></td><td>${metadata.video.fps ? metadata.video.fps.toFixed(2) : 'Unknown'} fps</td></tr>`;
      if (metadata.video.bitrate) {
        metadataHtml += `<tr><td><strong>Bitrate:</strong></td><td>${this.formatBitrate(metadata.video.bitrate)}</td></tr>`;
      }
      metadataHtml += '</table>';
    }

    if (metadata.audio) {
      metadataHtml += '<h5>Audio Information</h5>';
      metadataHtml += '<table class="table table-sm">';
      metadataHtml += `<tr><td><strong>Codec:</strong></td><td>${metadata.audio.codec}</td></tr>`;
      metadataHtml += `<tr><td><strong>Channels:</strong></td><td>${metadata.audio.channels}</td></tr>`;
      metadataHtml += `<tr><td><strong>Sample Rate:</strong></td><td>${metadata.audio.sample_rate} Hz</td></tr>`;
      if (metadata.audio.bitrate) {
        metadataHtml += `<tr><td><strong>Bitrate:</strong></td><td>${this.formatBitrate(metadata.audio.bitrate)}</td></tr>`;
      }
      metadataHtml += '</table>';
    }

    metadataHtml += '</div>';
    modalBody.innerHTML = metadataHtml;

    // Show modal
    metadataModal.classList.add('show');
  }

  createMetadataModal() {
    console.log('Creating metadata modal with export buttons');

    const modal = document.createElement('div');
    modal.id = 'metadata-modal';
    modal.className = 'modal';
    modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3 class="modal-title">Video Metadata</h3>
                    <button type="button" class="modal-close" onclick="this.closest('.modal').classList.remove('show')">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body">
                    <!-- Metadata content will be populated here -->
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-primary" id="export-metadata-btn">
                        <i class="fas fa-download"></i> Export to TXT
                    </button>
                    <button type="button" class="btn btn-success" id="export-batch-btn" style="display: none;">
                        <i class="fas fa-file-archive"></i> Export Batch
                    </button>
                    <button type="button" class="btn btn-secondary" onclick="this.closest('.modal').classList.remove('show')">Close</button>
                </div>
            </div>
        `;

    // Add export button event listener
    modal.addEventListener('click', (e) => {
      console.log('Modal clicked, target:', e.target.id, e.target.className);

      if (e.target.id === 'export-metadata-btn' || e.target.closest('#export-metadata-btn')) {
        console.log('Export metadata button clicked');
        this.exportMetadataToTxt();
      } else if (e.target.id === 'export-batch-btn' || e.target.closest('#export-batch-btn')) {
        console.log('Export batch button clicked');
        this.exportBatchMetadataToTxt();
      } else if (e.target === modal) {
        modal.classList.remove('show');
      }
    });

    // Show batch export button if there are multiple files
    const exportBatchBtn = modal.querySelector('#export-batch-btn');
    if (this.batchMetadata.length > 1) {
      exportBatchBtn.style.display = 'inline-block';
    }

    return modal;
  }

  exportMetadataToTxt() {
    if (!this.currentMetadata) {
      this.showNotification('No metadata available to export', 'error');
      return;
    }

    const { fileName, metadata } = this.currentMetadata;
    const textContent = this.metadataToText(fileName, metadata);

    // Create and download the file
    const blob = new Blob([textContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName.replace(/\.[^/.]+$/, '')}_metadata.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    this.showNotification(`Metadata exported to ${a.download}`, 'success');
  }

  exportBatchMetadataToTxt() {
    if (!this.batchMetadata || this.batchMetadata.length === 0) {
      this.showNotification('No batch metadata available to export', 'error');
      return;
    }

    let textContent = `BATCH VIDEO METADATA REPORT\n`;
    textContent += `${'='.repeat(60)}\n\n`;
    textContent += `Total Files: ${this.batchMetadata.length}\n`;
    textContent += `Generated: ${new Date().toLocaleString()}\n\n`;

    this.batchMetadata.forEach((item, index) => {
      textContent += `${'#'.repeat(60)}\n`;
      textContent += `FILE ${index + 1}: ${item.fileName}\n`;
      textContent += `Path: ${item.filePath}\n`;
      textContent += `${'#'.repeat(60)}\n\n`;

      const metadata = item.metadata;

      if (metadata.format) {
        textContent += `FORMAT INFORMATION\n`;
        textContent += `${'-'.repeat(30)}\n`;
        textContent += `Duration: ${this.formatDuration(metadata.format.duration)}\n`;
        textContent += `File Size: ${this.formatFileSize(metadata.format.size)}\n`;
        textContent += `Bitrate: ${this.formatBitrate(metadata.format.bit_rate)}\n`;
        textContent += `Format: ${metadata.format.format_name || 'Unknown'}\n\n`;
      }

      if (metadata.video) {
        textContent += `VIDEO INFORMATION\n`;
        textContent += `${'-'.repeat(30)}\n`;
        textContent += `Codec: ${metadata.video.codec}\n`;
        textContent += `Resolution: ${metadata.video.width}x${metadata.video.height}\n`;
        textContent += `Frame Rate: ${metadata.video.fps ? metadata.video.fps.toFixed(2) : 'Unknown'} fps\n`;
        if (metadata.video.bitrate) {
          textContent += `Video Bitrate: ${this.formatBitrate(metadata.video.bitrate)}\n`;
        }
        textContent += `\n`;
      }

      if (metadata.audio) {
        textContent += `AUDIO INFORMATION\n`;
        textContent += `${'-'.repeat(30)}\n`;
        textContent += `Codec: ${metadata.audio.codec}\n`;
        textContent += `Channels: ${metadata.audio.channels}\n`;
        textContent += `Sample Rate: ${metadata.audio.sample_rate} Hz\n`;
        if (metadata.audio.bitrate) {
          textContent += `Audio Bitrate: ${this.formatBitrate(metadata.audio.bitrate)}\n`;
        }
        textContent += `\n`;
      }

      if (index < this.batchMetadata.length - 1) {
        textContent += `\n\n`;
      }
    });

    textContent += `\n${'='.repeat(60)}\n`;
    textContent += `Batch report generated by KaDeDe Video Editor\n`;

    // Create and download the file
    const blob = new Blob([textContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `batch_metadata_${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    this.showNotification(`Batch metadata exported to ${a.download}`, 'success');
  }

  metadataToText(fileName, metadata) {
    let text = `VIDEO METADATA REPORT\n`;
    text += `${'='.repeat(50)}\n\n`;
    text += `File: ${fileName}\n`;
    text += `Generated: ${new Date().toLocaleString()}\n\n`;

    if (metadata.format) {
      text += `FORMAT INFORMATION\n`;
      text += `${'-'.repeat(30)}\n`;
      text += `Duration: ${this.formatDuration(metadata.format.duration)}\n`;
      text += `File Size: ${this.formatFileSize(metadata.format.size)}\n`;
      text += `Bitrate: ${this.formatBitrate(metadata.format.bit_rate)}\n`;
      text += `Format: ${metadata.format.format_name || 'Unknown'}\n\n`;
    }

    if (metadata.video) {
      text += `VIDEO INFORMATION\n`;
      text += `${'-'.repeat(30)}\n`;
      text += `Codec: ${metadata.video.codec}\n`;
      text += `Resolution: ${metadata.video.width}x${metadata.video.height}\n`;
      text += `Frame Rate: ${metadata.video.fps ? metadata.video.fps.toFixed(2) : 'Unknown'} fps\n`;
      if (metadata.video.bitrate) {
        text += `Video Bitrate: ${this.formatBitrate(metadata.video.bitrate)}\n`;
      }
      text += `\n`;
    }

    if (metadata.audio) {
      text += `AUDIO INFORMATION\n`;
      text += `${'-'.repeat(30)}\n`;
      text += `Codec: ${metadata.audio.codec}\n`;
      text += `Channels: ${metadata.audio.channels}\n`;
      text += `Sample Rate: ${metadata.audio.sample_rate} Hz\n`;
      if (metadata.audio.bitrate) {
        text += `Audio Bitrate: ${this.formatBitrate(metadata.audio.bitrate)}\n`;
      }
      text += `\n`;
    }

    // Add detailed metadata information
    if (metadata.metadata) {
      const meta = metadata.metadata;

      // Audio Metadata Section
      text += `AUDIO METADATA\n`;
      text += `${'-'.repeat(30)}\n`;
      if (meta.title) text += `Title: ${meta.title}\n`;
      if (meta.artist) text += `Artist: ${meta.artist}\n`;
      if (meta.album_artist) text += `Album Artist: ${meta.album_artist}\n`;
      if (meta.album) text += `Album: ${meta.album}\n`;
      if (meta.date) text += `Date: ${meta.date}\n`;
      if (meta.track) text += `Track: ${meta.track}\n`;
      if (meta.genre) text += `Genre: ${meta.genre}\n`;
      if (meta.publisher) text += `Publisher: ${meta.publisher}\n`;
      if (meta.composer) text += `Composer: ${meta.composer}\n`;
      if (meta.performer) text += `Performer: ${meta.performer}\n`;
      text += `\n`;

      // Technical Metadata Section
      text += `TECHNICAL METADATA\n`;
      text += `${'-'.repeat(30)}\n`;
      if (meta.encoded_by) text += `Encoded By: ${meta.encoded_by}\n`;
      if (meta.copyright) text += `Copyright: ${meta.copyright}\n`;
      if (meta.encoder) text += `Encoder: ${meta.encoder}\n`;
      text += `\n`;

      // ID3 Tags Section
      text += `ID3 TAGS\n`;
      text += `${'-'.repeat(30)}\n`;
      if (meta.TIT1) text += `TIT1 (Content Group): ${meta.TIT1}\n`;
      if (meta.TIT3) text += `TIT3 (Subtitle): ${meta.TIT3}\n`;
      if (meta.disc) text += `Disc: ${meta.disc}\n`;
      if (meta.TKEY) text += `TKEY (Initial Key): ${meta.TKEY}\n`;
      if (meta.TBPM) text += `TBPM (BPM): ${meta.TBPM}\n`;
      text += `\n`;

      // Additional Metadata Section
      if (meta.comment || meta.lyrics || meta.language) {
        text += `ADDITIONAL METADATA\n`;
        text += `${'-'.repeat(30)}\n`;
        if (meta.comment) text += `Comment: ${meta.comment}\n`;
        if (meta.lyrics)
          text += `Lyrics: ${meta.lyrics.substring(0, 100)}${meta.lyrics.length > 100 ? '...' : ''}\n`;
        if (meta.language) text += `Language: ${meta.language}\n`;
        text += `\n`;
      }
    }

    text += `${'='.repeat(50)}\n`;
    text += `Report generated by KaDeDe Video Editor\n`;

    return text;
  }

  // Duplicate formatDuration method removed - using the one defined earlier in the class

  // Duplicate methods removed - using the ones defined earlier in the class

  // viewLog() method is already defined earlier in the class

  updateUI() {
    console.log('DEBUG updateUI - Function called');
    console.trace('DEBUG updateUI - Call stack');

    // Update button states based on current state
    const hasFiles = this.selectedFiles.length > 0;
    const hasOutput = this.getOutputFolder() !== '';

    // Check for operations based on mode
    let hasOperations = false;
    if (this.currentSelectionMode === 'batch') {
      // For batch mode, check if any operations are selected
      const selectedOps = this.getSelectedOperations();
      hasOperations = selectedOps.length > 0;
      console.log(
        `DEBUG updateUI - Batch mode: selectedOps=${JSON.stringify(selectedOps)}, hasOperations=${hasOperations}`,
      );
    } else {
      // For single mode, use currentOperation
      hasOperations = this.currentOperation !== null;
      console.log(
        `DEBUG updateUI - Single mode: currentOperation=${this.currentOperation}, hasOperations=${hasOperations}`,
      );
    }

    const canProcess = hasFiles && hasOutput && hasOperations && !this.isProcessing;

    console.log(
      `DEBUG updateUI - hasFiles=${hasFiles}, hasOutput=${hasOutput}, hasOperations=${hasOperations}, isProcessing=${this.isProcessing}, canProcess=${canProcess}`,
    );
    console.log(
      `DEBUG updateUI - selectedFiles.length=${this.selectedFiles.length}, outputFolder='${this.getOutputFolder()}', currentSelectionMode='${this.currentSelectionMode}'`,
    );

    const startBtn = document.getElementById('start-processing');
    if (startBtn) {
      startBtn.disabled = !canProcess;
      console.log(`DEBUG updateUI - Start button disabled=${startBtn.disabled}`);
    }

    // Update file count display based on mode
    this.updateFileCountDisplay();

    // Show/hide batch-specific options
    this.updateBatchOptionsVisibility();
  }

  updateFileCountDisplay() {
    // This method can be used to show file count or folder info
    // Implementation can be added later if needed
  }

  handleAudioSourceTypeChange(sourceType) {
    const audioFileSelection = document.getElementById('audio-file-selection');
    const audioFolderSelection = document.getElementById('audio-folder-selection');

    if (sourceType === 'file') {
      audioFileSelection.style.display = 'flex';
      audioFolderSelection.style.display = 'none';
    } else if (sourceType === 'folder') {
      audioFileSelection.style.display = 'none';
      audioFolderSelection.style.display = 'flex';
    }
  }

  handleOverlaySourceTypeChange(sourceType) {
    const overlayFileSelection = document.getElementById('overlay-file-selection');
    const overlayFolderSelection = document.getElementById('overlay-folder-selection');

    if (sourceType === 'file') {
      overlayFileSelection.style.display = 'flex';
      overlayFolderSelection.style.display = 'none';
    } else if (sourceType === 'folder') {
      overlayFileSelection.style.display = 'none';
      overlayFolderSelection.style.display = 'flex';
    }
  }

  updateBatchOptionsVisibility() {
    // Show/hide batch-specific options based on current selection mode
    const batchOnlyElements = ['audio-source-selector', 'overlay-source-selector'];

    batchOnlyElements.forEach((elementId) => {
      const element = document.getElementById(elementId);
      if (element) {
        if (this.currentSelectionMode === 'batch') {
          element.style.display = 'block';
        } else {
          element.style.display = 'none';
        }
      }
    });

    // Initialize default selections when switching to batch mode
    if (this.currentSelectionMode === 'batch') {
      // Set default audio source to file if not already set
      const audioSourceFile = document.getElementById('audio-source-file');
      if (audioSourceFile && !document.querySelector('input[name="audio-source-type"]:checked')) {
        audioSourceFile.checked = true;
        this.handleAudioSourceTypeChange('file');
      }

      // Set default overlay source to file if not already set
      const overlaySourceFile = document.getElementById('overlay-source-file');
      if (
        overlaySourceFile &&
        !document.querySelector('input[name="overlay-source-type"]:checked')
      ) {
        overlaySourceFile.checked = true;
        this.handleOverlaySourceTypeChange('file');
      }
    }
  }

  showNotification(message, type = 'info') {
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
            <div class="notification-content">
                <i class="fas fa-${this.getNotificationIcon(type)}"></i>
                <span>${message}</span>
                <button class="notification-close">
                    <i class="fas fa-times"></i>
                </button>
            </div>
        `;

    // Add styles
    notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: ${this.getNotificationColor(type)};
            color: white;
            padding: 15px 20px;
            border-radius: 8px;
            box-shadow: 0 4px 20px rgba(0,0,0,0.15);
            z-index: 1001;
            max-width: 400px;
            animation: slideInRight 0.3s ease;
        `;

    // Add to page
    document.body.appendChild(notification);

    // Auto remove after 5 seconds
    setTimeout(() => {
      if (notification.parentNode) {
        notification.style.animation = 'slideOutRight 0.3s ease';
        setTimeout(() => {
          if (notification.parentNode) {
            notification.parentNode.removeChild(notification);
          }
        }, 300);
      }
    }, 5000);

    // Close button
    notification.querySelector('.notification-close').addEventListener('click', () => {
      if (notification.parentNode) {
        notification.style.animation = 'slideOutRight 0.3s ease';
        setTimeout(() => {
          if (notification.parentNode) {
            notification.parentNode.removeChild(notification);
          }
        }, 300);
      }
    });
  }

  getNotificationIcon(type) {
    const icons = {
      success: 'check-circle',
      error: 'exclamation-circle',
      warning: 'exclamation-triangle',
      info: 'info-circle',
    };
    return icons[type] || 'info-circle';
  }

  getNotificationColor(type) {
    const colors = {
      success: '#28a745',
      error: '#dc3545',
      warning: '#ffc107',
      info: '#17a2b8',
    };
    return colors[type] || '#17a2b8';
  }

  showModal(title, content) {
    // Create modal if it doesn't exist
    let modal = document.getElementById('generic-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'generic-modal';
      modal.className = 'modal';
      modal.innerHTML = `
                <div class="modal-content">
                    <div class="modal-header">
                        <h3 class="modal-title"></h3>
                        <button type="button" class="modal-close" onclick="this.closest('.modal').classList.remove('show')">
                            <i class="fas fa-times"></i>
                        </button>
                    </div>
                    <div class="modal-body">
                        <!-- Content will be populated here -->
                    </div>
                </div>
            `;
      document.body.appendChild(modal);

      // Close modal when clicking outside
      modal.addEventListener('click', (e) => {
        if (e.target === modal) {
          modal.classList.remove('show');
        }
      });
    }

    // Update modal content
    modal.querySelector('.modal-title').textContent = title;
    modal.querySelector('.modal-body').innerHTML = content;

    // Show modal
    modal.classList.add('show');
  }

  closeModal() {
    const modal = document.getElementById('generic-modal');
    if (modal) {
      modal.classList.remove('show');
    }
  }
}

// Add notification animations to head
const style = document.createElement('style');
style.textContent = `
    @keyframes slideInRight {
        from {
            transform: translateX(100%);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
    
    @keyframes slideOutRight {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(100%);
            opacity: 0;
        }
    }
    
    #module-ui-content .video-editor-container .notification-content {
        display: flex;
        align-items: center;
        gap: 10px;
    }
    
    #module-ui-content .video-editor-container .notification-close {
        background: none;
        border: none;
        color: white;
        cursor: pointer;
        padding: 2px;
        margin-left: auto;
    }
`;
document.head.appendChild(style);

// Close the if block for duplicate class prevention
  // Export VideoEditor class to window for manual initialization
  window.VideoEditor = VideoEditor;
}

// Module initialization function
window.initVideoEditorModule = async function () {
  console.log('Video Editor module initialized');

  // Always create a new Video Editor instance to ensure fresh state
  try {
    // Clean up existing instance if any
    if (window.videoEditor) {
      console.log('Cleaning up existing Video Editor instance');
      window.videoEditor = null;
    }
    
    // Create new instance
    window.videoEditor = new VideoEditor();
    console.log('Video Editor instance created successfully');
  } catch (error) {
    console.error('Error creating Video Editor instance:', error);
  }

  console.log('Video Editor module functions available globally');
};

// Add theme change event listener for Video Editor module
document.addEventListener('themeChanged', function() {
  console.log('Video Editor: Theme changed, refreshing UI components');
  
  // Refresh Video Editor UI components after theme change
  if (window.videoEditor) {
    try {
      // Update UI to reflect new theme
      window.videoEditor.updateUI();
      
      // Re-initialize aspect ratio presets to apply new theme
      window.videoEditor.initAspectRatioPresets();
      
      // Update file count display with new theme
      window.videoEditor.updateFileCountDisplay();
      
      // Update batch options visibility with new theme
      window.videoEditor.updateBatchOptionsVisibility();
      
      console.log('Video Editor: UI components refreshed for new theme');
    } catch (error) {
      console.error('Video Editor: Error refreshing UI after theme change:', error);
    }
  }
});
