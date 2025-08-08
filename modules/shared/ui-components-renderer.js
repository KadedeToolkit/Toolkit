// Shared UI Components for KaDeDe Toolkit Modules - Renderer Version
// ES6 version for renderer process

class UIComponents {
  // Create progress bar component
  static createProgressBar(containerId, options = {}) {
    const {
      showPercentage = true,
      showStatus = true,
      animated = true,
      color = 'primary',
    } = options;

    const container = document.getElementById(containerId);
    if (!container) {
      console.error(`Container with ID '${containerId}' not found`);
      return null;
    }

    const progressHTML = `
            <div class="progress-container">
                ${showStatus ? '<div class="progress-status mb-2">Ready</div>' : ''}
                <div class="progress mb-2">
                    <div class="progress-bar bg-${color} ${animated ? 'progress-bar-animated' : ''}" 
                         role="progressbar" 
                         style="width: 0%" 
                         aria-valuenow="0" 
                         aria-valuemin="0" 
                         aria-valuemax="100">
                        ${showPercentage ? '<span class="progress-text">0%</span>' : ''}
                    </div>
                </div>
            </div>
        `;

    container.innerHTML = progressHTML;

    return {
      update: (progress, status = null) => {
        const progressBar = container.querySelector('.progress-bar');
        const progressText = container.querySelector('.progress-text');
        const progressStatus = container.querySelector('.progress-status');

        if (progressBar) {
          progressBar.style.width = `${progress}%`;
          progressBar.setAttribute('aria-valuenow', progress);
        }

        if (progressText && showPercentage) {
          progressText.textContent = `${Math.round(progress)}%`;
        }

        if (progressStatus && showStatus && status) {
          progressStatus.textContent = status;
        }
      },
      reset: () => {
        const progressBar = container.querySelector('.progress-bar');
        const progressText = container.querySelector('.progress-text');
        const progressStatus = container.querySelector('.progress-status');

        if (progressBar) {
          progressBar.style.width = '0%';
          progressBar.setAttribute('aria-valuenow', '0');
        }

        if (progressText && showPercentage) {
          progressText.textContent = '0%';
        }

        if (progressStatus && showStatus) {
          progressStatus.textContent = 'Ready';
        }
      },
    };
  }

  // Create notification component
  static showNotification(message, type = 'info', duration = 5000) {
    // Remove existing notifications
    const existingNotifications = document.querySelectorAll('.kadede-notification');
    existingNotifications.forEach((notification) => notification.remove());

    const notification = document.createElement('div');
    notification.className = `kadede-notification alert alert-${type} alert-dismissible fade show`;
    notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            z-index: 9999;
            min-width: 300px;
            max-width: 500px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        `;

    const iconMap = {
      success: 'fas fa-check-circle',
      error: 'fas fa-exclamation-circle',
      warning: 'fas fa-exclamation-triangle',
      info: 'fas fa-info-circle',
    };

    notification.innerHTML = `
            <div class="d-flex align-items-center">
                <i class="${iconMap[type] || iconMap.info} me-2"></i>
                <span>${message}</span>
                <button type="button" class="btn-close ms-auto" data-bs-dismiss="alert"></button>
            </div>
        `;

    document.body.appendChild(notification);

    // Auto remove after duration
    if (duration > 0) {
      setTimeout(() => {
        if (notification.parentNode) {
          notification.remove();
        }
      }, duration);
    }

    return notification;
  }

  // Create loading spinner
  static createLoadingSpinner(containerId, message = 'Loading...') {
    const container = document.getElementById(containerId);
    if (!container) {
      console.error(`Container with ID '${containerId}' not found`);
      return null;
    }

    const spinnerHTML = `
            <div class="loading-spinner text-center py-4">
                <div class="spinner-border text-primary" role="status">
                    <span class="visually-hidden">Loading...</span>
                </div>
                <div class="mt-2">${message}</div>
            </div>
        `;

    container.innerHTML = spinnerHTML;

    return {
      update: (newMessage) => {
        const messageElement = container.querySelector('.loading-spinner div:last-child');
        if (messageElement) {
          messageElement.textContent = newMessage;
        }
      },
      remove: () => {
        const spinner = container.querySelector('.loading-spinner');
        if (spinner) {
          spinner.remove();
        }
      },
    };
  }
}

export { UIComponents };
