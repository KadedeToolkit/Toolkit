// Shared Utilities for KaDeDe Toolkit Modules
// Common functions and helpers used across all modules

class SharedUtils {
  // File validation utilities
  static validateFile(file, options = {}) {
    const {
      maxSize = 100 * 1024 * 1024, // 100MB default
      allowedTypes = [],
      allowedExtensions = [],
    } = options;

    const errors = [];

    // Check file size
    if (file.size > maxSize) {
      errors.push(
        `File size (${this.formatFileSize(file.size)}) exceeds maximum allowed size (${this.formatFileSize(maxSize)})`,
      );
    }

    // Check file type
    if (allowedTypes.length > 0 && !allowedTypes.includes(file.type)) {
      errors.push(`File type '${file.type}' is not allowed`);
    }

    // Check file extension
    if (allowedExtensions.length > 0) {
      const extension = this.getFileExtension(file.name);
      if (!allowedExtensions.includes(extension)) {
        errors.push(`File extension '${extension}' is not allowed`);
      }
    }

    return {
      isValid: errors.length === 0,
      errors: errors,
    };
  }

  // Format file size in human readable format
  static formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';

    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  // Get file extension
  static getFileExtension(filename) {
    return filename.slice(((filename.lastIndexOf('.') - 1) >>> 0) + 2).toLowerCase();
  }

  // Generate unique filename
  static generateUniqueFilename(originalName, prefix = '') {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 8);
    const extension = this.getFileExtension(originalName);
    const nameWithoutExt = originalName.replace(/\.[^/.]+$/, '');

    return `${prefix}${timestamp}_${random}_${nameWithoutExt}.${extension}`;
  }

  // URL validation utilities
  static validateUrl(url, patterns = []) {
    try {
      new URL(url);

      if (patterns.length === 0) {
        return { isValid: true, errors: [] };
      }

      const isPatternMatch = patterns.some((pattern) => {
        if (typeof pattern === 'string') {
          return url.includes(pattern);
        } else if (pattern instanceof RegExp) {
          return pattern.test(url);
        }
        return false;
      });

      if (!isPatternMatch) {
        return {
          isValid: false,
          errors: ['URL does not match required patterns'],
        };
      }

      return { isValid: true, errors: [] };
    } catch (error) {
      return {
        isValid: false,
        errors: ['Invalid URL format'],
      };
    }
  }

  // Instagram URL validation
  static validateInstagramUrl(url) {
    const patterns = [/^https?:\/\/(www\.)?instagram\.com\/.+/i];

    return this.validateUrl(url, patterns);
  }

  // Progress calculation utilities
  static calculateProgress(current, total) {
    if (total === 0) return 0;
    return Math.round((current / total) * 100);
  }

  // Time formatting utilities
  static formatDuration(milliseconds) {
    const seconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);

    if (hours > 0) {
      return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
    } else if (minutes > 0) {
      return `${minutes}m ${seconds % 60}s`;
    } else {
      return `${seconds}s`;
    }
  }

  // Date formatting utilities
  static formatDate(date, format = 'YYYY-MM-DD HH:mm:ss') {
    const d = new Date(date);

    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const seconds = String(d.getSeconds()).padStart(2, '0');

    return format
      .replace('YYYY', year)
      .replace('MM', month)
      .replace('DD', day)
      .replace('HH', hours)
      .replace('mm', minutes)
      .replace('ss', seconds);
  }

  // CSV utilities
  static arrayToCSV(data, headers = []) {
    if (!Array.isArray(data) || data.length === 0) {
      return '';
    }

    const csvHeaders = headers.length > 0 ? headers : Object.keys(data[0]);
    const csvRows = [csvHeaders.join(',')];

    data.forEach((row) => {
      const values = csvHeaders.map((header) => {
        const value = row[header] || '';
        // Escape quotes and wrap in quotes if contains comma or quote
        if (
          typeof value === 'string' &&
          (value.includes(',') || value.includes('"') || value.includes('\n'))
        ) {
          return `"${value.replace(/"/g, '""')}"`;
        }
        return value;
      });
      csvRows.push(values.join(','));
    });

    return csvRows.join('\n');
  }

  // Download file utility
  static downloadFile(content, filename, contentType = 'text/plain') {
    const blob = new Blob([content], { type: contentType });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  }

  // Local storage utilities
  static saveToLocalStorage(key, data) {
    try {
      localStorage.setItem(key, JSON.stringify(data));
      return true;
    } catch (error) {
      console.error('Failed to save to localStorage:', error);
      return false;
    }
  }

  static loadFromLocalStorage(key, defaultValue = null) {
    try {
      const data = localStorage.getItem(key);
      return data ? JSON.parse(data) : defaultValue;
    } catch (error) {
      console.error('Failed to load from localStorage:', error);
      return defaultValue;
    }
  }

  static removeFromLocalStorage(key) {
    try {
      localStorage.removeItem(key);
      return true;
    } catch (error) {
      console.error('Failed to remove from localStorage:', error);
      return false;
    }
  }

  // Debounce utility
  static debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
      const later = () => {
        clearTimeout(timeout);
        func(...args);
      };
      clearTimeout(timeout);
      timeout = setTimeout(later, wait);
    };
  }

  // Throttle utility
  static throttle(func, limit) {
    let inThrottle;
    return function () {
      const args = arguments;
      const context = this;
      if (!inThrottle) {
        func.apply(context, args);
        inThrottle = true;
        setTimeout(() => (inThrottle = false), limit);
      }
    };
  }

  // Deep clone utility
  static deepClone(obj) {
    if (obj === null || typeof obj !== 'object') {
      return obj;
    }

    if (obj instanceof Date) {
      return new Date(obj.getTime());
    }

    if (obj instanceof Array) {
      return obj.map((item) => this.deepClone(item));
    }

    if (typeof obj === 'object') {
      const clonedObj = {};
      for (const key in obj) {
        if (obj.hasOwnProperty(key)) {
          clonedObj[key] = this.deepClone(obj[key]);
        }
      }
      return clonedObj;
    }
  }

  // Error handling utility
  static handleError(error, context = 'Unknown') {
    const errorInfo = {
      message: error.message || 'Unknown error',
      stack: error.stack || 'No stack trace',
      context: context,
      timestamp: new Date().toISOString(),
    };

    console.error(`Error in ${context}:`, errorInfo);

    return errorInfo;
  }

  // Retry utility
  static async retry(fn, maxAttempts = 3, delay = 1000) {
    let lastError;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error;
        console.warn(`Attempt ${attempt} failed:`, error.message);

        if (attempt < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, delay * attempt));
        }
      }
    }

    throw lastError;
  }

  // Sanitize filename for safe file system usage
  static sanitizeFilename(filename) {
    if (!filename || typeof filename !== 'string') {
      return 'untitled';
    }
    
    // Preserve Unicode characters while removing only truly invalid characters
    return filename
      .replace(/[<>:"/\\|?*]/g, '_')  // Replace invalid characters with underscore
      .replace(/[\x00-\x1f]/g, '')  // Remove only control characters (0x00-0x1f)
      .replace(/^\.|\.$/g, '')  // Remove leading/trailing dots
      .replace(/\s+/g, ' ')  // Replace multiple spaces with single space
      .trim()  // Remove leading/trailing whitespace
      .substring(0, 200) || 'untitled';  // Limit length and provide fallback
  }

  // Delay function for rate limiting
  static async delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Export data to CSV or Excel format
  static async exportData(data, format, filename = 'export') {
    try {
      const fs = require('fs').promises;
      const path = require('path');
      const os = require('os');
      
      if (!data || data.length === 0) {
        throw new Error('No data to export');
      }

      // Try to get downloads path from Electron, fallback to current directory
      let downloadsPath;
      try {
        const { app } = require('electron');
        downloadsPath = app.getPath('downloads');
      } catch (error) {
        // Fallback for non-Electron environments (like testing)
        downloadsPath = path.join(os.homedir(), 'Downloads');
        // If Downloads folder doesn't exist, use current directory
        try {
          await fs.access(downloadsPath);
        } catch {
          downloadsPath = process.cwd();
        }
      }
      const timestamp = new Date().toISOString().split('T')[0];
      
      if (format === 'csv') {
        // Add BOM (Byte Order Mark) for Excel to recognize UTF-8
        let csvContent = '\ufeff';
        
        const headers = Object.keys(data[0]);
        csvContent += headers.join(',') + '\n';
        
        csvContent += data.map(item => {
          return headers.map(header => {
            // Ensure proper handling of all Unicode characters
            const value = item[header] !== null && item[header] !== undefined ? item[header] : '';
            // Properly escape quotes and preserve Unicode characters
            return `"${String(value).replace(/"/g, '""')}"`;
          }).join(',');
        }).join('\n');
        
        const filePath = path.join(downloadsPath, `${filename}_${timestamp}.csv`);
        // Use UTF-8 encoding with BOM for international character support
        await fs.writeFile(filePath, csvContent, 'utf8');
        
        return {
          success: true,
          filePath,
          message: `CSV exported successfully to ${filePath}`
        };
      } else if (format === 'excel') {
        // Create HTML table with UTF-8 encoding for Excel import
        const headers = Object.keys(data[0]);
        let content = '<!DOCTYPE html>\n<html>\n<head>\n<meta charset="UTF-8">\n</head>\n<body>\n';
        content += '<table border="1">\n';
        content += '<tr>' + headers.map(h => `<th>${h}</th>`).join('') + '</tr>\n';
        
        content += data.map(item => {
          return '<tr>' + headers.map(header => {
            // Ensure proper handling of all Unicode characters
            const value = item[header] !== null && item[header] !== undefined ? item[header] : '';
            // Convert special characters to HTML entities to preserve them
            return `<td>${String(value).replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;')
              .replace(/'/g, '&#039;')}</td>`;
          }).join('') + '</tr>\n';
        }).join('');
        content += '</table>\n</body>\n</html>';
        
        const filePath = path.join(downloadsPath, `${filename}_${timestamp}.xls`);
        // Use UTF-8 encoding for international character support
        await fs.writeFile(filePath, content, 'utf8');
        
        return {
          success: true,
          filePath,
          message: `Excel exported successfully to ${filePath}`
        };
      } else {
        throw new Error(`Unsupported export format: ${format}`);
      }
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }
}

module.exports = SharedUtils;
