// Cloud Uploader Module
// Extracted from Cloud_Uploader standalone app

class CloudUploader {
  constructor() {
    this.isUploading = false;
    this.totalFiles = 0;
    this.uploadedFiles = 0;
    this.failedUploads = 0;
    this.uploadQueue = [];
    this.currentUploadLocation = '';
    this.uploadHistory = [];

    // Initialize dependencies
    this.initializeDependencies();
  }

  async initialize() {
    return await this.initializeDependencies();
  }

  async initializeDependencies() {
    try {
      // Import required modules
      this.fs = require('fs');
      this.path = require('path');

      // Firebase dependencies (if available)
      try {
        this.admin = require('firebase-admin');
        console.log('Firebase Admin SDK loaded successfully');
      } catch (error) {
        console.warn('Firebase Admin SDK not available:', error.message);
      }

      console.log('Cloud Uploader module initialized successfully');
    } catch (error) {
      console.error('Failed to initialize Cloud Uploader dependencies:', error);
    }
  }

  // Initialize Firebase connection
  async initializeFirebase(serviceAccountPath) {
    try {
      if (!this.admin) {
        throw new Error('Firebase Admin SDK not available');
      }

      const serviceAccount = require(serviceAccountPath);

      if (!this.admin.apps.length) {
        this.admin.initializeApp({
          credential: this.admin.credential.cert(serviceAccount),
          storageBucket: serviceAccount.project_id + '.appspot.com',
        });
      }

      this.bucket = this.admin.storage().bucket();
      console.log('Firebase initialized successfully');
      return true;
    } catch (error) {
      console.error('Failed to initialize Firebase:', error);
      return false;
    }
  }

  // Select files for upload
  async selectFiles(options = {}) {
    const {
      allowMultiple = true,
      fileTypes = ['*'],
      maxFileSize = 100 * 1024 * 1024, // 100MB default
    } = options;

    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.multiple = allowMultiple;

      if (fileTypes.length > 0 && !fileTypes.includes('*')) {
        input.accept = fileTypes.join(',');
      }

      input.onchange = (e) => {
        const files = Array.from(e.target.files);
        const validFiles = files.filter((file) => {
          if (file.size > maxFileSize) {
            console.warn(`File ${file.name} exceeds maximum size limit`);
            return false;
          }
          return true;
        });

        resolve(validFiles);
      };

      input.click();
    });
  }

  // Upload files to cloud storage
  async uploadFiles(files, options = {}) {
    const {
      destination = 'uploads/',
      onProgress = null,
      onComplete = null,
      onError = null,
      generatePublicUrl = true,
    } = options;

    this.isUploading = true;
    this.totalFiles = files.length;
    this.uploadedFiles = 0;
    this.failedUploads = 0;
    this.uploadQueue = [...files];
    this.currentUploadLocation = destination;

    const uploadResults = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];

        if (onProgress) {
          onProgress({
            current: i + 1,
            total: this.totalFiles,
            percentage: Math.round(((i + 1) / this.totalFiles) * 100),
            fileName: file.name,
          });
        }

        try {
          const result = await this.uploadSingleFile(file, {
            destination,
            generatePublicUrl,
          });

          uploadResults.push(result);
          this.uploadedFiles++;

          // Add to upload history
          this.uploadHistory.push({
            fileName: file.name,
            uploadPath: result.path,
            publicUrl: result.publicUrl,
            uploadTime: new Date().toISOString(),
            fileSize: file.size,
            status: 'success',
          });
        } catch (error) {
          console.error(`Failed to upload ${file.name}:`, error);
          this.failedUploads++;

          uploadResults.push({
            fileName: file.name,
            error: error.message,
            status: 'failed',
          });

          // Add to upload history
          this.uploadHistory.push({
            fileName: file.name,
            uploadPath: null,
            publicUrl: null,
            uploadTime: new Date().toISOString(),
            fileSize: file.size,
            status: 'failed',
            error: error.message,
          });

          if (onError) {
            onError({
              fileName: file.name,
              error: error.message,
              index: i,
            });
          }
        }
      }

      if (onComplete) {
        onComplete({
          total: this.totalFiles,
          successful: this.uploadedFiles,
          failed: this.failedUploads,
          results: uploadResults,
        });
      }

      return uploadResults;
    } catch (error) {
      console.error('Upload process failed:', error);
      if (onError) {
        onError({
          error: error.message,
          type: 'process_error',
        });
      }
      throw error;
    } finally {
      this.isUploading = false;
    }
  }

  // Upload single file
  async uploadSingleFile(file, options) {
    const { destination = 'uploads/', generatePublicUrl = true } = options;

    if (!this.bucket) {
      throw new Error('Firebase storage not initialized');
    }

    const fileName = `${destination}${Date.now()}_${file.name}`;
    const fileUpload = this.bucket.file(fileName);

    return new Promise((resolve, reject) => {
      const stream = fileUpload.createWriteStream({
        metadata: {
          contentType: file.type,
          metadata: {
            originalName: file.name,
            uploadTime: new Date().toISOString(),
          },
        },
      });

      stream.on('error', (error) => {
        reject(error);
      });

      stream.on('finish', async () => {
        try {
          let publicUrl = null;

          if (generatePublicUrl) {
            await fileUpload.makePublic();
            publicUrl = `https://storage.googleapis.com/${this.bucket.name}/${fileName}`;
          }

          resolve({
            fileName: file.name,
            path: fileName,
            publicUrl: publicUrl,
            size: file.size,
            contentType: file.type,
            status: 'success',
          });
        } catch (error) {
          reject(error);
        }
      });

      // Convert file to buffer and upload
      const reader = new FileReader();
      reader.onload = () => {
        const buffer = Buffer.from(reader.result);
        stream.end(buffer);
      };
      reader.readAsArrayBuffer(file);
    });
  }

  // Export upload history to CSV
  exportUploadHistory(filename = 'upload_history.csv') {
    if (this.uploadHistory.length === 0) {
      throw new Error('No upload history to export');
    }

    const csvContent = [
      'File Name,Upload Path,Public URL,Upload Time,File Size,Status,Error',
      ...this.uploadHistory.map(
        (item) =>
          `"${item.fileName}","${item.uploadPath || ''}","${item.publicUrl || ''}","${item.uploadTime}","${item.fileSize}","${item.status}","${item.error || ''}"`,
      ),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    window.URL.revokeObjectURL(url);

    return filename;
  }

  // Get upload statistics
  getUploadStats() {
    return {
      isActive: this.isUploading,
      total: this.totalFiles,
      uploaded: this.uploadedFiles,
      failed: this.failedUploads,
      percentage:
        this.totalFiles > 0 ? Math.round((this.uploadedFiles / this.totalFiles) * 100) : 0,
      historyCount: this.uploadHistory.length,
    };
  }

  // Stop upload process
  stopUpload() {
    this.isUploading = false;
    console.log('Upload process stopped by user');
  }

  // Clear upload history
  clearUploadHistory() {
    this.uploadHistory = [];
    console.log('Upload history cleared');
  }

  // Get file list from cloud storage
  async getFileList(prefix = '') {
    if (!this.bucket) {
      throw new Error('Firebase storage not initialized');
    }

    try {
      const [files] = await this.bucket.getFiles({ prefix });
      return files.map((file) => ({
        name: file.name,
        size: file.metadata.size,
        contentType: file.metadata.contentType,
        created: file.metadata.timeCreated,
        updated: file.metadata.updated,
      }));
    } catch (error) {
      console.error('Failed to get file list:', error);
      throw error;
    }
  }

  // Delete file from cloud storage
  async deleteFile(fileName) {
    if (!this.bucket) {
      throw new Error('Firebase storage not initialized');
    }

    try {
      await this.bucket.file(fileName).delete();
      console.log(`File ${fileName} deleted successfully`);
      return true;
    } catch (error) {
      console.error(`Failed to delete file ${fileName}:`, error);
      throw error;
    }
  }

  /**
   * Cleanup resources
   */
  async cleanup() {
    try {
      // Reset upload state
      this.isUploading = false;
      this.uploadQueue = [];
      this.totalFiles = 0;
      this.uploadedFiles = 0;
      this.failedUploads = 0;

      console.log('Cloud Uploader cleaned up successfully');
      return { success: true, message: 'Cloud Uploader cleaned up successfully' };
    } catch (error) {
      console.error('Error during Cloud Uploader cleanup:', error);
      throw error;
    }
  }
}

module.exports = CloudUploader;
