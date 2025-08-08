// Shared UI Components for KaDeDe Toolkit Modules
// Reusable UI components and utilities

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
    console.log('[DEBUG] showNotification called with:', { message, type, duration });
    
    // Create a test element to verify function is being called
    const testDiv = document.createElement('div');
    testDiv.innerHTML = 'NOTIFICATION TEST - FUNCTION CALLED!';
    testDiv.style.cssText = `
      position: fixed !important;
      top: 50% !important;
      left: 50% !important;
      transform: translate(-50%, -50%) !important;
      z-index: 999999 !important;
      background: lime !important;
      color: black !important;
      padding: 20px !important;
      font-size: 24px !important;
      font-weight: bold !important;
      border: 5px solid red !important;
    `;
    document.body.appendChild(testDiv);
    setTimeout(() => testDiv.remove(), 3000);
    
    // Remove existing notifications
    const existingNotifications = document.querySelectorAll('.notification');
    console.log('[DEBUG] Removing existing notifications:', existingNotifications.length);
    existingNotifications.forEach((notification) => notification.remove());

    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    console.log('[DEBUG] Created notification element with class:', notification.className);
    
    const iconMap = {
      success: 'fas fa-check-circle',
      error: 'fas fa-exclamation-circle',
      warning: 'fas fa-exclamation-triangle',
      info: 'fas fa-info-circle',
    };

    notification.innerHTML = `
            <div class="notification-icon">
                <i class="${iconMap[type] || iconMap.info}"></i>
            </div>
            <div class="notification-content">
                <div class="notification-message">${message}</div>
            </div>
            <button class="notification-close" onclick="this.parentElement.remove()">
                <i class="fas fa-times"></i>
            </button>
        `;

    console.log('[DEBUG] Notification HTML:', notification.outerHTML);
    
    // Add inline styles to ensure visibility - BRIGHT RED FOR TESTING
    notification.style.cssText = `
      position: fixed !important;
      top: 20px !important;
      right: 20px !important;
      z-index: 99999 !important;
      max-width: 400px !important;
      min-width: 300px !important;
      background: red !important;
      border-radius: 8px !important;
      box-shadow: 0 4px 20px rgba(0,0,0,0.15) !important;
      border-left: 4px solid #ffc107 !important;
      padding: 15px 20px !important;
      display: flex !important;
      align-items: center !important;
      gap: 12px !important;
      transform: translateX(0) !important;
      transition: all 0.3s ease !important;
      opacity: 1 !important;
      color: white !important;
      font-size: 16px !important;
      font-weight: bold !important;
    `;
    
    console.log('[DEBUG] Adding notification to body');
    document.body.appendChild(notification);
    
    console.log('[DEBUG] Notification added to DOM, checking if visible');
    console.log('[DEBUG] Notification computed style:', window.getComputedStyle(notification));
    console.log('[DEBUG] Notification position:', notification.getBoundingClientRect());
    
    // Trigger show animation
    setTimeout(() => {
      notification.classList.add('show');
      console.log('[DEBUG] Added show class to notification');
    }, 10);

    // Auto remove after duration
    if (duration > 0) {
      setTimeout(() => {
        if (notification.parentNode) {
          console.log('[DEBUG] Auto-removing notification after duration');
          notification.classList.add('hide');
          setTimeout(() => {
            if (notification.parentNode) {
              notification.remove();
              console.log('[DEBUG] Notification removed from DOM');
            }
          }, 300);
        }
      }, duration);
    }

    return notification;
  }

  // Create modal component
  static createModal(id, title, content, options = {}) {
    const { size = 'modal-lg', showFooter = true, footerButtons = [] } = options;

    // Remove existing modal with same ID
    const existingModal = document.getElementById(id);
    if (existingModal) {
      existingModal.remove();
    }

    const modal = document.createElement('div');
    modal.className = 'modal fade';
    modal.id = id;
    modal.setAttribute('tabindex', '-1');

    const footerHTML = showFooter
      ? `
            <div class="modal-footer">
                ${footerButtons
                  .map(
                    (btn) => `
                    <button type="button" class="btn btn-${btn.type || 'secondary'}" 
                            ${btn.dismiss ? 'data-bs-dismiss="modal"' : ''}
                            ${btn.id ? `id="${btn.id}"` : ''}>
                        ${btn.text}
                    </button>
                `,
                  )
                  .join('')}
                ${footerButtons.length === 0 ? '<button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>' : ''}
            </div>
        `
      : '';

    modal.innerHTML = `
            <div class="modal-dialog ${size}">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title">${title}</h5>
                        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body">
                        ${content}
                    </div>
                    ${footerHTML}
                </div>
            </div>
        `;

    document.body.appendChild(modal);

    return {
      element: modal,
      show: () => {
        const bootstrapModal = new bootstrap.Modal(modal);
        bootstrapModal.show();
        return bootstrapModal;
      },
      hide: () => {
        const bootstrapModal = bootstrap.Modal.getInstance(modal);
        if (bootstrapModal) {
          bootstrapModal.hide();
        }
      },
      remove: () => {
        modal.remove();
      },
    };
  }

  // Create file drop zone component
  static createDropZone(containerId, options = {}) {
    const {
      acceptedTypes = [],
      maxFileSize = 100 * 1024 * 1024, // 100MB
      multiple = true,
      onFilesSelected = null,
      onError = null,
    } = options;

    const container = document.getElementById(containerId);
    if (!container) {
      console.error(`Container with ID '${containerId}' not found`);
      return null;
    }

    const dropZoneHTML = `
            <div class="drop-zone border-2 border-dashed border-secondary rounded p-4 text-center">
                <div class="drop-zone-content">
                    <i class="fas fa-cloud-upload-alt fa-3x text-muted mb-3"></i>
                    <h5>Drop files here or click to select</h5>
                    <p class="text-muted mb-0">Drag and drop files here, or click to browse</p>
                    ${acceptedTypes.length > 0 ? `<small class="text-muted">Accepted types: ${acceptedTypes.join(', ')}</small>` : ''}
                </div>
                <input type="file" class="drop-zone-input" style="display: none;" ${multiple ? 'multiple' : ''}>
            </div>
        `;

    container.innerHTML = dropZoneHTML;

    const dropZone = container.querySelector('.drop-zone');
    const fileInput = container.querySelector('.drop-zone-input');

    // Click to select files
    dropZone.addEventListener('click', () => {
      fileInput.click();
    });

    // File input change
    fileInput.addEventListener('change', (e) => {
      handleFiles(Array.from(e.target.files));
    });

    // Drag and drop events
    dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('border-primary', 'bg-light');
    });

    dropZone.addEventListener('dragleave', (e) => {
      e.preventDefault();
      dropZone.classList.remove('border-primary', 'bg-light');
    });

    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('border-primary', 'bg-light');

      const files = Array.from(e.dataTransfer.files);
      handleFiles(files);
    });

    function handleFiles(files) {
      const validFiles = [];
      const errors = [];

      files.forEach((file) => {
        // Check file size
        if (file.size > maxFileSize) {
          errors.push(
            `File '${file.name}' is too large (${formatFileSize(file.size)}). Maximum size is ${formatFileSize(maxFileSize)}.`,
          );
          return;
        }

        // Check file type
        if (acceptedTypes.length > 0) {
          const fileExtension = file.name.split('.').pop().toLowerCase();
          const isAccepted = acceptedTypes.some((type) => {
            if (type.startsWith('.')) {
              return type.substring(1) === fileExtension;
            }
            return file.type.startsWith(type);
          });

          if (!isAccepted) {
            errors.push(`File '${file.name}' type is not accepted.`);
            return;
          }
        }

        validFiles.push(file);
      });

      if (errors.length > 0 && onError) {
        onError(errors);
      }

      if (validFiles.length > 0 && onFilesSelected) {
        onFilesSelected(validFiles);
      }
    }

    function formatFileSize(bytes) {
      if (bytes === 0) return '0 Bytes';
      const k = 1024;
      const sizes = ['Bytes', 'KB', 'MB', 'GB'];
      const i = Math.floor(Math.log(bytes) / Math.log(k));
      return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    return {
      element: dropZone,
      reset: () => {
        fileInput.value = '';
        dropZone.classList.remove('border-primary', 'bg-light');
      },
    };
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

  // Create data table component
  static createDataTable(containerId, data, columns, options = {}) {
    const { searchable = true, sortable = true, pagination = true, pageSize = 10 } = options;

    const container = document.getElementById(containerId);
    if (!container) {
      console.error(`Container with ID '${containerId}' not found`);
      return null;
    }

    let currentPage = 1;
    let currentData = [...data];
    let sortColumn = null;
    let sortDirection = 'asc';

    function render() {
      const startIndex = (currentPage - 1) * pageSize;
      const endIndex = startIndex + pageSize;
      const pageData = pagination ? currentData.slice(startIndex, endIndex) : currentData;

      const tableHTML = `
                <div class="data-table">
                    ${
                      searchable
                        ? `
                        <div class="mb-3">
                            <input type="text" class="form-control search-input" placeholder="Search...">
                        </div>
                    `
                        : ''
                    }
                    <div class="table-responsive">
                        <table class="table table-striped table-hover">
                            <thead class="table-dark">
                                <tr>
                                    ${columns
                                      .map(
                                        (col) => `
                                        <th ${sortable ? 'style="cursor: pointer;"' : ''} data-column="${col.key}">
                                            ${col.title}
                                            ${
                                              sortable && sortColumn === col.key
                                                ? sortDirection === 'asc'
                                                  ? ' ↑'
                                                  : ' ↓'
                                                : ''
                                            }
                                        </th>
                                    `,
                                      )
                                      .join('')}
                                </tr>
                            </thead>
                            <tbody>
                                ${pageData
                                  .map(
                                    (row) => `
                                    <tr>
                                        ${columns
                                          .map(
                                            (col) => `
                                            <td>${col.render ? col.render(row[col.key], row) : row[col.key] || ''}</td>
                                        `,
                                          )
                                          .join('')}
                                    </tr>
                                `,
                                  )
                                  .join('')}
                            </tbody>
                        </table>
                    </div>
                    ${
                      pagination
                        ? `
                        <div class="d-flex justify-content-between align-items-center">
                            <div>Showing ${startIndex + 1} to ${Math.min(endIndex, currentData.length)} of ${currentData.length} entries</div>
                            <nav>
                                <ul class="pagination pagination-sm mb-0">
                                    <li class="page-item ${currentPage === 1 ? 'disabled' : ''}">
                                        <a class="page-link" href="#" data-page="${currentPage - 1}">Previous</a>
                                    </li>
                                    ${Array.from(
                                      { length: Math.ceil(currentData.length / pageSize) },
                                      (_, i) => i + 1,
                                    )
                                      .map(
                                        (page) => `
                                            <li class="page-item ${page === currentPage ? 'active' : ''}">
                                                <a class="page-link" href="#" data-page="${page}">${page}</a>
                                            </li>
                                        `,
                                      )
                                      .join('')}
                                    <li class="page-item ${currentPage === Math.ceil(currentData.length / pageSize) ? 'disabled' : ''}">
                                        <a class="page-link" href="#" data-page="${currentPage + 1}">Next</a>
                                    </li>
                                </ul>
                            </nav>
                        </div>
                    `
                        : ''
                    }
                </div>
            `;

      container.innerHTML = tableHTML;
      attachEventListeners();
    }

    function attachEventListeners() {
      // Search functionality
      if (searchable) {
        const searchInput = container.querySelector('.search-input');
        searchInput.addEventListener('input', (e) => {
          const searchTerm = e.target.value.toLowerCase();
          currentData = data.filter((row) =>
            columns.some((col) =>
              String(row[col.key] || '')
                .toLowerCase()
                .includes(searchTerm),
            ),
          );
          currentPage = 1;
          render();
        });
      }

      // Sort functionality
      if (sortable) {
        const headers = container.querySelectorAll('th[data-column]');
        headers.forEach((header) => {
          header.addEventListener('click', () => {
            const column = header.dataset.column;
            if (sortColumn === column) {
              sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
            } else {
              sortColumn = column;
              sortDirection = 'asc';
            }

            currentData.sort((a, b) => {
              const aVal = a[column] || '';
              const bVal = b[column] || '';

              if (sortDirection === 'asc') {
                return aVal > bVal ? 1 : -1;
              } else {
                return aVal < bVal ? 1 : -1;
              }
            });

            render();
          });
        });
      }

      // Pagination functionality
      if (pagination) {
        const pageLinks = container.querySelectorAll('.page-link[data-page]');
        pageLinks.forEach((link) => {
          link.addEventListener('click', (e) => {
            e.preventDefault();
            const page = parseInt(link.dataset.page);
            if (page >= 1 && page <= Math.ceil(currentData.length / pageSize)) {
              currentPage = page;
              render();
            }
          });
        });
      }
    }

    render();

    return {
      refresh: (newData) => {
        data = newData;
        currentData = [...data];
        currentPage = 1;
        render();
      },
      getCurrentData: () => currentData,
    };
  }
}

module.exports = UIComponents;
