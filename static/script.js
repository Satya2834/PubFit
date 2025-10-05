// Gym Admin Dashboard JavaScript

document.addEventListener('DOMContentLoaded', function() {
    initializeTableSorting();
    initializeDeleteButtons();
    initializeDownloadButtons();
    initializeImagePreview();
    initializeProfileImageModal();
});

// Table sorting functionality
function initializeTableSorting() {
    const sortableHeaders = document.querySelectorAll('.sortable');
    
    sortableHeaders.forEach(header => {
        header.addEventListener('click', function() {
            const table = this.closest('table');
            const columnIndex = Array.from(this.parentNode.children).indexOf(this);
            const sortType = this.dataset.sort;
            const currentDirection = this.classList.contains('sort-asc') ? 'desc' : 'asc';
            
            // Remove sort classes from all headers in this table
            table.querySelectorAll('.sortable').forEach(h => {
                h.classList.remove('sort-asc', 'sort-desc');
            });
            
            // Add sort class to current header
            this.classList.add(`sort-${currentDirection}`);
            
            sortTable(table, columnIndex, currentDirection, sortType);
        });
    });
}

function sortTable(table, columnIndex, direction, sortType) {
    const tbody = table.querySelector('tbody');
    const rows = Array.from(tbody.querySelectorAll('tr'));
    
    rows.sort((a, b) => {
        const aCell = a.cells[columnIndex];
        const bCell = b.cells[columnIndex];
        
        let aValue = getCellValue(aCell, sortType);
        let bValue = getCellValue(bCell, sortType);
        
        // Handle different sort types
        if (sortType === 'subscription_duration' || sortType === 'phone_no') {
            // Convert to numbers for proper sorting
            aValue = parseFloat(aValue) || 0;
            bValue = parseFloat(bValue) || 0;
        } else if (sortType === 'sub_end_date') {
            // Handle date sorting
            aValue = new Date(aValue || '1900-01-01');
            bValue = new Date(bValue || '1900-01-01');
        } else {
            // String comparison
            aValue = aValue.toString().toLowerCase();
            bValue = bValue.toString().toLowerCase();
        }
        
        if (direction === 'asc') {
            return aValue > bValue ? 1 : aValue < bValue ? -1 : 0;
        } else {
            return aValue < bValue ? 1 : aValue > bValue ? -1 : 0;
        }
    });
    
    // Re-append sorted rows
    rows.forEach(row => tbody.appendChild(row));
}

function getCellValue(cell, sortType) {
    if (sortType === 'profile_img') {
        // Sort by alt text or return empty string
        const img = cell.querySelector('img');
        return img ? img.alt : '';
    } else if (sortType === 'status') {
        // Sort by badge text
        const badge = cell.querySelector('.badge');
        return badge ? badge.textContent.trim() : cell.textContent.trim();
    } else {
        // Default: get text content
        return cell.textContent.trim().replace('N/A', '');
    }
}

// Delete functionality
function initializeDeleteButtons() {
    const deleteButtons = document.querySelectorAll('.delete-btn');
    
    deleteButtons.forEach(button => {
        button.addEventListener('click', function() {
            const userId = this.dataset.userId;
            const username = this.dataset.username;
            const endDate = this.dataset.endDate;
            const status = this.dataset.status;
            
            showDeleteModal(userId, username, endDate, status);
        });
    });
}

function showDeleteModal(userId, username, endDate, status) {
    const modal = document.getElementById('deleteModal');
    const usernameSpan = document.getElementById('deleteUsername');
    const endDateSpan = document.getElementById('deleteSubEndDate');
    const statusSpan = document.getElementById('deleteStatus');
    const confirmBtn = document.getElementById('confirmDelete');
    
    // Populate modal with user data
    usernameSpan.textContent = username;
    endDateSpan.textContent = endDate || 'N/A';
    statusSpan.textContent = status;
    
    // Set status badge color
    statusSpan.className = 'badge';
    if (status === 'Active') {
        statusSpan.classList.add('bg-success');
    } else if (status === 'Expiring') {
        statusSpan.classList.add('bg-warning');
    } else if (status === 'Expired') {
        statusSpan.classList.add('bg-danger');
    } else {
        statusSpan.classList.add('bg-secondary');
    }
    
    // Set up confirm button
    confirmBtn.onclick = function() {
        deleteUser(userId);
    };
    
    // Show modal
    const bootstrapModal = new bootstrap.Modal(modal);
    bootstrapModal.show();
}

function deleteUser(userId) {
    const confirmBtn = document.getElementById('confirmDelete');
    const originalText = confirmBtn.innerHTML;
    
    // Show loading state
    confirmBtn.disabled = true;
    confirmBtn.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>Deleting...';
    
    fetch('/delete_user', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ user_id: userId })
    })
    .then(response => response.json())
    .then(data => {
        if (data.status === 'success') {
            // Close modal
            const modal = bootstrap.Modal.getInstance(document.getElementById('deleteModal'));
            modal.hide();
            
            // Show success message
            showAlert('User deleted successfully!', 'success');
            
            // Reload page after short delay
            setTimeout(() => {
                window.location.reload();
            }, 1500);
        } else {
            showAlert(data.message || 'Failed to delete user', 'error');
            confirmBtn.disabled = false;
            confirmBtn.innerHTML = originalText;
        }
    })
    .catch(error => {
        showAlert('An error occurred while deleting user', 'error');
        confirmBtn.disabled = false;
        confirmBtn.innerHTML = originalText;
    });
}

// Download functionality
function initializeDownloadButtons() {
    // Download buttons are handled by onclick attributes in HTML
    // The downloadTable function is called directly
}

function downloadTable(tableId, filename) {
    const table = document.getElementById(tableId);
    if (!table) return;
    
    const rows = table.querySelectorAll('tr');
    let csvContent = '';
    
    rows.forEach((row, index) => {
        const cells = row.querySelectorAll('th, td');
        const rowData = [];
        
        cells.forEach((cell, cellIndex) => {
            // Skip the actions column (last column)
            if (cellIndex === cells.length - 1 && cell.textContent.trim() === 'Actions') {
                return;
            }
            if (cellIndex === cells.length - 1 && cell.querySelector('.btn-group')) {
                return;
            }
            
            let cellValue = '';
            if (cell.querySelector('img')) {
                // For profile images, just put "Profile Image"
                cellValue = 'Profile Image';
            } else if (cell.querySelector('.badge')) {
                // For status badges, get the text
                cellValue = cell.querySelector('.badge').textContent.trim();
            } else {
                cellValue = cell.textContent.trim();
            }
            
            // Escape commas and quotes in CSV
            if (cellValue.includes(',') || cellValue.includes('"')) {
                cellValue = '"' + cellValue.replace(/"/g, '""') + '"';
            }
            
            rowData.push(cellValue);
        });
        
        if (rowData.length > 0) {
            csvContent += rowData.join(',') + '\n';
        }
    });
    
    // Create and download file
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${filename}_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
    
    showAlert(`${filename} downloaded successfully!`, 'success');
}

// Image preview functionality
function initializeImagePreview() {
    const imageInputs = document.querySelectorAll('input[type="file"][accept*="image"]');
    
    imageInputs.forEach(input => {
        input.addEventListener('change', function(event) {
            const file = event.target.files[0];
            const previewId = this.id === 'profile_img' ? 'imagePreview' : 'currentImage';
            const preview = document.getElementById(previewId);
            
            if (file && preview) {
                const reader = new FileReader();
                reader.onload = function(e) {
                    preview.src = e.target.result;
                    preview.style.display = 'block';
                };
                reader.readAsDataURL(file);
            }
        });
    });
}

// Alert functionality
function showAlert(message, type) {
    const alertContainer = document.querySelector('main .container-fluid');
    const alertDiv = document.createElement('div');
    
    const alertClass = type === 'error' ? 'alert-danger' : `alert-${type}`;
    alertDiv.className = `alert ${alertClass} alert-dismissible fade show`;
    alertDiv.innerHTML = `
        ${message}
        <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
    `;
    
    // Insert at the top of the main container
    alertContainer.insertBefore(alertDiv, alertContainer.firstChild);
    
    // Auto-remove after 5 seconds
    setTimeout(() => {
        if (alertDiv.parentNode) {
            alertDiv.remove();
        }
    }, 5000);
}

// Form validation helpers
function validateForm(form) {
    const requiredFields = form.querySelectorAll('[required]');
    let isValid = true;
    
    requiredFields.forEach(field => {
        if (!field.value.trim()) {
            field.classList.add('is-invalid');
            isValid = false;
        } else {
            field.classList.remove('is-invalid');
            field.classList.add('is-valid');
        }
    });
    
    return isValid;
}

// Password strength checker
function checkPasswordStrength(password) {
    const strength = {
        score: 0,
        messages: []
    };
    
    if (password.length >= 8) {
        strength.score += 1;
    } else {
        strength.messages.push('At least 8 characters');
    }
    
    if (/[A-Z]/.test(password)) {
        strength.score += 1;
    } else {
        strength.messages.push('One uppercase letter');
    }
    
    if (/[a-z]/.test(password)) {
        strength.score += 1;
    } else {
        strength.messages.push('One lowercase letter');
    }
    
    if (/[0-9]/.test(password)) {
        strength.score += 1;
    } else {
        strength.messages.push('One number');
    }
    
    if (/[^A-Za-z0-9]/.test(password)) {
        strength.score += 1;
    } else {
        strength.messages.push('One special character');
    }
    
    return strength;
}

// Utility functions
function debounce(func, wait) {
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

function formatDate(dateString) {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleDateString();
}

function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// Initialize tooltips if Bootstrap is available
if (typeof bootstrap !== 'undefined') {
    const tooltipTriggerList = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'));
    tooltipTriggerList.map(function (tooltipTriggerEl) {
        return new bootstrap.Tooltip(tooltipTriggerEl);
    });
}

// Handle form submissions with loading states
document.addEventListener('submit', function(e) {
    const form = e.target;
    const submitBtn = form.querySelector('button[type="submit"]');
    
    if (submitBtn && !submitBtn.disabled) {
        const originalText = submitBtn.innerHTML;
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>Processing...';
        
        // Reset after timeout (fallback)
        setTimeout(() => {
            if (submitBtn.disabled) {
                submitBtn.disabled = false;
                submitBtn.innerHTML = originalText;
            }
        }, 10000);
    }
});

// Handle image file size validation
document.addEventListener('change', function(e) {
    if (e.target.type === 'file' && e.target.accept && e.target.accept.includes('image')) {
        const file = e.target.files[0];
        const maxSize = 5 * 1024 * 1024; // 5MB
        
        if (file && file.size > maxSize) {
            showAlert('Image file is too large. Maximum size is 5MB.', 'error');
            e.target.value = '';
        }
    }
});

// Mobile table responsiveness
function makeTablesResponsive() {
    const tables = document.querySelectorAll('.table-responsive table');
    
    tables.forEach(table => {
        const headers = table.querySelectorAll('thead th');
        const rows = table.querySelectorAll('tbody tr');
        
        rows.forEach(row => {
            const cells = row.querySelectorAll('td');
            cells.forEach((cell, index) => {
                if (headers[index]) {
                    cell.setAttribute('data-label', headers[index].textContent.trim());
                }
            });
        });
    });
}

// Initialize mobile table responsiveness
if (window.innerWidth <= 768) {
    makeTablesResponsive();
}

// Handle window resize
window.addEventListener('resize', debounce(() => {
    if (window.innerWidth <= 768) {
        makeTablesResponsive();
    }
}, 250));

// Keyboard shortcuts
document.addEventListener('keydown', function(e) {
    // Ctrl/Cmd + K to focus search (if available)
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        const searchInput = document.querySelector('input[type="search"]');
        if (searchInput) {
            searchInput.focus();
        }
    }
    
    // Escape to close modals
    if (e.key === 'Escape') {
        const openModal = document.querySelector('.modal.show');
        if (openModal) {
            const modal = bootstrap.Modal.getInstance(openModal);
            if (modal) {
                modal.hide();
            }
        }
    }
});

// Profile Image Modal functionality
function initializeProfileImageModal() {
    const profileImages = document.querySelectorAll('.profile-img-clickable');
    const modal = document.getElementById('profileImageModal');
    const modalImage = document.getElementById('modalProfileImage');
    const modalUsername = document.getElementById('modalUsername');
    const modalPhone = document.getElementById('modalPhone');
    const modalEndDate = document.getElementById('modalEndDate');
    const modalStatus = document.getElementById('modalStatus');
    const downloadBtn = document.getElementById('downloadProfileCard');
    
    let currentUserData = {};
    
    profileImages.forEach(img => {
        img.addEventListener('click', function() {
            const imgSrc = this.src;
            const username = this.dataset.username;
            const phone = this.dataset.phone;
            const status = this.dataset.status;
            const endDate = this.dataset.endDate;
            const role = this.dataset.role || 'member';
            
            // Store current user data for card download
            currentUserData = {
                imageSrc: imgSrc,
                username: username,
                phone: phone,
                status: status,
                endDate: endDate,
                role: role
            };
            
            // Update modal content
            modalImage.src = imgSrc;
            modalImage.alt = `${username}'s Profile Image`;
            modalUsername.textContent = username;
            modalPhone.textContent = phone;
            modalEndDate.textContent = endDate;
            modalStatus.textContent = status;
            
            // Set status badge color
            modalStatus.className = 'ms-2 badge';
            if (status === 'Active') {
                modalStatus.classList.add('bg-success');
            } else if (status === 'Expiring') {
                modalStatus.classList.add('bg-warning');
            } else if (status === 'Expired') {
                modalStatus.classList.add('bg-danger');
            } else {
                modalStatus.classList.add('bg-secondary');
            }
        });
    });
    
    // Handle card download
    if (downloadBtn) {
        downloadBtn.addEventListener('click', function() {
            if (currentUserData.username) {
                downloadProfileCard(currentUserData);
            }
        });
    }
    
    // Add hover effects to clickable images
    profileImages.forEach(img => {
        img.addEventListener('mouseenter', function() {
            this.style.transform = 'scale(1.1)';
            this.style.transition = 'transform 0.2s ease';
            this.style.boxShadow = '0 4px 8px rgba(0,123,255,0.3)';
        });
        
        img.addEventListener('mouseleave', function() {
            this.style.transform = 'scale(1)';
            this.style.boxShadow = 'none';
        });
    });
}

// Download profile card function
function downloadProfileCard(userData) {
    try {
        // Create canvas element
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        
        // Set canvas dimensions (ID card size - 3.375" x 2.125" at 300 DPI)
        canvas.width = 1012; // 3.375 * 300
        canvas.height = 638; // 2.125 * 300
        
        // Create gradient background based on role
        const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
        const roleColors = getRoleColors(userData.role);
        gradient.addColorStop(0, roleColors.primary);
        gradient.addColorStop(1, roleColors.secondary);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        // Add header section with role-based title
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 36px Arial';
        ctx.textAlign = 'center';
        const headerText = getRoleHeader(userData.role);
        ctx.fillText(headerText.toUpperCase(), canvas.width / 2, 60);
        
        // Add subtitle
        ctx.font = 'bold 24px Arial';
        ctx.fillText('IDENTIFICATION CARD', canvas.width / 2, 90);
        
        // Add decorative line
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(50, 110);
        ctx.lineTo(canvas.width - 50, 110);
        ctx.stroke();
        
        // Add role badge in top right
        const badgeX = canvas.width - 120;
        const badgeY = 25;
        ctx.fillStyle = roleColors.accent;
        ctx.fillRect(badgeX, badgeY, 100, 35);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.strokeRect(badgeX, badgeY, 100, 35);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 16px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(userData.role.toUpperCase(), badgeX + 50, badgeY + 23);
        
        // Load and draw profile image
        const img = new Image();
        img.crossOrigin = 'anonymous';
        
        img.onload = function() {
            // Draw rectangular profile image with rounded corners
            const imageSize = 160;
            const imageX = 60;
            const imageY = 140;
            
            // Create rounded rectangle clipping path
            ctx.save();
            ctx.beginPath();
            drawRoundedRect(ctx, imageX, imageY, imageSize, imageSize * 1.2, 10);
            ctx.closePath();
            ctx.clip();
            
            // Draw image
            ctx.drawImage(img, imageX, imageY, imageSize, imageSize * 1.2);
            ctx.restore();
            
            // Draw border around image
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 3;
            ctx.beginPath();
            drawRoundedRect(ctx, imageX, imageY, imageSize, imageSize * 1.2, 10);
            ctx.stroke();
            
            // Add user information section background
            const infoX = 260;
            const infoY = 140;
            const infoWidth = canvas.width - infoX - 40;
            const infoHeight = 200;
            
            // Semi-transparent background for info
            ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
            ctx.fillRect(infoX, infoY, infoWidth, infoHeight);
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1;
            ctx.strokeRect(infoX, infoY, infoWidth, infoHeight);
            
            // Add user information with proper labels
            let textY = infoY + 40;
            const lineHeight = 32;
            const labelX = infoX + 20;
            const valueX = infoX + 120;
            
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'left';
            
            // Name
            ctx.font = 'bold 18px Arial';
            ctx.fillText('NAME:', labelX, textY);
            ctx.font = 'bold 24px Arial';
            ctx.fillText(userData.username.toUpperCase(), valueX, textY);
            textY += lineHeight;
            
            // ID (could be user ID or generated)
            // ctx.font = 'bold 18px Arial';
            // ctx.fillText('ID:', labelX, textY);
            // ctx.font = '18px Arial';
            // ctx.fillText(generateUserID(userData.username), valueX, textY);
            // textY += lineHeight;
            
            // Phone
            ctx.font = 'bold 18px Arial';
            ctx.fillText('PHONE:', labelX, textY);
            ctx.font = '18px Arial';
            ctx.fillText(userData.phone, valueX, textY);
            textY += lineHeight;
            
            // Subscription End Date
            ctx.font = 'bold 18px Arial';
            ctx.fillText('EXPIRES:', labelX, textY);
            ctx.font = '18px Arial';
            ctx.fillText(userData.endDate, valueX, textY);
            textY += lineHeight;
            
            // Status
            ctx.font = 'bold 18px Arial';
            ctx.fillText('STATUS:', labelX, textY);
            
            // Status with colored background
            const statusBgColor = getStatusColor(userData.status);
            ctx.fillStyle = statusBgColor;
            const statusWidth = ctx.measureText(userData.status.toUpperCase()).width + 16;
            ctx.fillRect(valueX - 8, textY - 18, statusWidth, 24);
            
            // Draw status text
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 16px Arial';
            ctx.fillText(userData.status.toUpperCase(), valueX, textY);
            
            // Add security features
            // Hologram effect (decorative)
            ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
            ctx.font = '12px Arial';
            ctx.textAlign = 'center';
            for (let i = 0; i < 5; i++) {
                ctx.fillText('SECURE', canvas.width - 100, 400 + i * 15);
            }
            
            // Add footer with card info
            ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.font = 'bold 16px Arial';
            ctx.textAlign = 'left';
            ctx.fillText('VALID UNTIL: ' + userData.endDate, 60, canvas.height - 60);
            
            ctx.textAlign = 'right';
            const timestamp = new Date().toLocaleDateString();
            ctx.fillText('ISSUED: ' + timestamp, canvas.width - 60, canvas.height - 60);
            
            // Card serial number
            ctx.textAlign = 'center';
            ctx.font = '12px Arial';
            ctx.fillText('CARD #: ' + generateCardNumber(), canvas.width / 2, canvas.height - 25);
            
            // Download the card
            downloadCard();
        };
        
        img.onerror = function() {
            // If image fails to load, create card without image
            drawCardContent(true);
        };
        
        // Load the profile image
        img.src = userData.imageSrc;
        
        // Function to draw the card content (with or without image)
        function drawCardContent(noImage = false) {
            if (noImage) {
                // Draw placeholder rectangle
                const imageSize = 160;
                const imageX = 60;
                const imageY = 140;
                
                ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
                ctx.fillRect(imageX, imageY, imageSize, imageSize * 1.2);
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 3;
                ctx.strokeRect(imageX, imageY, imageSize, imageSize * 1.2);
                
                // Add user icon
                ctx.fillStyle = '#ffffff';
                ctx.font = '72px Arial';
                ctx.textAlign = 'center';
                ctx.fillText('👤', imageX + imageSize/2, imageY + imageSize * 0.6 + 25);
            }
            
            // Rest of the card content is already drawn above
            downloadCard();
        }
        
        // Function to handle the actual download
        function downloadCard() {
            canvas.toBlob(function(blob) {
                const link = document.createElement('a');
                link.href = URL.createObjectURL(blob);
                link.download = `${userData.username}_${userData.role}_id_card_${new Date().toISOString().split('T')[0]}.png`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                URL.revokeObjectURL(link.href);
                
                showAlert(`ID card for ${userData.username} downloaded successfully!`, 'success');
            }, 'image/png');
        }
        
    } catch (error) {
        showAlert('Error generating member card', 'error');
        console.error('Card generation error:', error);
    }
}

// Helper function to get status color
function getStatusColor(status) {
    switch (status) {
        case 'Active':
            return '#28a745'; // Green
        case 'Expiring':
            return '#ffc107'; // Yellow
        case 'Expired':
            return '#dc3545'; // Red
        default:
            return '#6c757d'; // Gray
    }
}

// Helper function to get role-based colors
function getRoleColors(role) {
    switch (role?.toLowerCase()) {
        case 'admin':
            return {
                primary: '#dc3545',
                secondary: '#6f1319',
                accent: '#b02a37'
            };
        case 'trainer':
            return {
                primary: '#28a745',
                secondary: '#155724',
                accent: '#20c997'
            };
        case 'member':
        default:
            return {
                primary: '#007bff',
                secondary: '#0056b3',
                accent: '#17a2b8'
            };
    }
}

// Helper function to get role-based header
function getRoleHeader(role) {
    switch (role?.toLowerCase()) {
        case 'admin':
            return 'GYM ADMINISTRATOR';
        case 'trainer':
            return 'FITNESS TRAINER';
        case 'member':
        default:
            return 'GYM MEMBER';
    }
}

// Helper function to generate user ID
function generateUserID(username) {
    const prefix = username.substring(0, 3).toUpperCase();
    const randomNum = Math.floor(Math.random() * 9000) + 1000;
    return `${prefix}${randomNum}`;
}

// Helper function to generate card number
function generateCardNumber() {
    const timestamp = Date.now().toString().slice(-8);
    return `GYM-${timestamp}`;
}

// Helper function to draw rounded rectangle (for browser compatibility)
function drawRoundedRect(ctx, x, y, width, height, radius) {
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
}

console.log('Gym Admin Dashboard JavaScript loaded successfully!');
