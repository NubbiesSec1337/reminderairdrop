/**
 * Main Application Module
 * Handles routing, authentication, and core functionality
 */
const App = {
    // State
    sessionId: null,
    masterPassword: null,
    currentPage: 'dashboard',
    inactivityTimeout: null,
    countdownInterval: null,
    SESSION_TIMEOUT_MS: 30 * 60 * 1000, // 30 minutes

    // DOM Elements
    elements: {},

    /**
     * Initialize the application
     */
    async init() {
        this.cacheElements();
        this.bindEvents();
        this.startResetCountdown();

        // Check if already logged in
        const storedSession = localStorage.getItem('sessionId');
        if (storedSession) {
            this.sessionId = storedSession;
            const isValid = await this.validateSession();
            if (isValid) {
                this.masterPassword = localStorage.getItem('mp_temp');
                this.showApp();
                this.navigateTo(window.location.hash.slice(1) || 'dashboard');
                return;
            }
        }

        // Check auth status and show appropriate form
        await this.checkAuthStatus();
    },

    /**
     * Cache DOM elements
     */
    cacheElements() {
        this.elements = {
            lockScreen: document.getElementById('lock-screen'),
            setupForm: document.getElementById('setup-form'),
            loginForm: document.getElementById('login-form'),
            app: document.getElementById('app'),
            sidebar: document.getElementById('sidebar'),
            sidebarToggle: document.getElementById('sidebar-toggle'),
            pageContent: document.getElementById('page-content'),
            navItems: document.querySelectorAll('.nav-item'),
            logoutBtn: document.getElementById('logout-btn'),
            globalSearch: document.getElementById('global-search'),
            addNewBtn: document.getElementById('add-new-btn'),
            addMenu: document.getElementById('add-menu'),
            modalOverlay: document.getElementById('modal-overlay'),
            modalContainer: document.getElementById('modal-container'),
            toastContainer: document.getElementById('toast-container'),
            resetCountdown: document.getElementById('reset-countdown'),
            notificationsBtn: document.getElementById('notifications-btn'),
            mobileMenuBtn: document.getElementById('mobile-menu-btn'),
            sidebarOverlay: document.getElementById('sidebar-overlay')
        };
    },

    /**
     * Bind event listeners
     */
    bindEvents() {
        // Auth forms
        this.elements.setupForm?.addEventListener('submit', (e) => this.handleSetup(e));
        this.elements.loginForm?.addEventListener('submit', (e) => this.handleLogin(e));

        // Sidebar toggle (desktop collapse)
        this.elements.sidebarToggle?.addEventListener('click', () => this.toggleSidebar());

        // Mobile menu toggle
        this.elements.mobileMenuBtn?.addEventListener('click', () => this.toggleMobileSidebar());
        this.elements.sidebarOverlay?.addEventListener('click', () => this.closeMobileSidebar());

        // Navigation
        this.elements.navItems.forEach(item => {
            item.addEventListener('click', (e) => {
                e.preventDefault();
                const page = item.dataset.page;
                this.navigateTo(page);
            });
        });

        // Logout
        this.elements.logoutBtn?.addEventListener('click', () => this.logout());

        // Add new button
        this.elements.addNewBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            this.toggleAddMenu();
        });

        // Add menu actions
        this.elements.addMenu?.querySelectorAll('button').forEach(btn => {
            btn.addEventListener('click', () => {
                const action = btn.dataset.action;
                this.handleAddAction(action);
                this.hideAddMenu();
            });
        });

        // Close add menu on outside click
        document.addEventListener('click', () => this.hideAddMenu());

        // Modal close on overlay click
        this.elements.modalOverlay?.addEventListener('click', (e) => {
            if (e.target === this.elements.modalOverlay) {
                this.closeModal();
            }
        });

        // ESC key to close modal
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.closeModal();
                this.hideAddMenu();
            }
        });

        // Global search
        this.elements.globalSearch?.addEventListener('input',
            this.debounce((e) => this.handleSearch(e.target.value), 300)
        );

        // Hash change for routing
        window.addEventListener('hashchange', () => {
            const page = window.location.hash.slice(1) || 'dashboard';
            this.navigateTo(page);
        });

        // Track activity for auto-lock
        ['click', 'keypress', 'mousemove', 'scroll'].forEach(event => {
            document.addEventListener(event, () => this.resetInactivityTimer(), { passive: true });
        });

        // Notifications
        this.elements.notificationsBtn?.addEventListener('click', () => {
            this.requestNotificationPermission();
        });
    },

    /**
     * Check authentication status
     */
    async checkAuthStatus() {
        try {
            const response = await this.api('/api/auth/status');
            const data = await response.json();

            if (data.hasPassword) {
                this.elements.loginForm.classList.remove('hidden');
                this.elements.setupForm.classList.add('hidden');
            } else {
                this.elements.setupForm.classList.remove('hidden');
                this.elements.loginForm.classList.add('hidden');
            }
        } catch (error) {
            console.error('Failed to check auth status:', error);
            this.showToast('error', 'Connection Error', 'Failed to connect to server');
        }
    },

    /**
     * Validate current session
     */
    async validateSession() {
        try {
            const response = await this.api('/api/auth/validate');
            return response.ok;
        } catch {
            return false;
        }
    },

    /**
     * Handle setup form submission
     */
    async handleSetup(e) {
        e.preventDefault();

        const password = document.getElementById('setup-password').value;
        const confirm = document.getElementById('setup-confirm').value;
        const errorEl = document.getElementById('setup-error');

        if (password.length < 6) {
            errorEl.textContent = 'Password must be at least 6 characters';
            return;
        }

        if (password !== confirm) {
            errorEl.textContent = 'Passwords do not match';
            return;
        }

        try {
            const response = await this.api('/api/auth/setup', {
                method: 'POST',
                body: JSON.stringify({ password })
            });

            const data = await response.json();

            if (response.ok) {
                this.sessionId = data.sessionId;
                this.masterPassword = password;
                localStorage.setItem('sessionId', this.sessionId);
                localStorage.setItem('mp_temp', password); // Temporary for session
                this.showApp();
                this.navigateTo('dashboard');
                this.showToast('success', 'Welcome!', 'Your airdrop reminder is ready');
            } else {
                errorEl.textContent = data.error || 'Setup failed';
            }
        } catch (error) {
            errorEl.textContent = 'Connection error. Please try again.';
        }
    },

    /**
     * Handle login form submission
     */
    async handleLogin(e) {
        e.preventDefault();

        const password = document.getElementById('login-password').value;
        const errorEl = document.getElementById('login-error');

        try {
            const response = await this.api('/api/auth/login', {
                method: 'POST',
                body: JSON.stringify({ password })
            });

            const data = await response.json();

            if (response.ok) {
                this.sessionId = data.sessionId;
                this.masterPassword = password;
                localStorage.setItem('sessionId', this.sessionId);
                localStorage.setItem('mp_temp', password);
                this.showApp();
                this.navigateTo('dashboard');
                this.showToast('success', 'Welcome back!', 'Dashboard loaded');
            } else {
                errorEl.textContent = data.error || 'Invalid password';
            }
        } catch (error) {
            errorEl.textContent = 'Connection error. Please try again.';
        }
    },

    /**
     * Logout / Lock
     */
    async logout() {
        try {
            await this.api('/api/auth/logout', { method: 'POST' });
        } catch { }

        this.sessionId = null;
        this.masterPassword = null;
        localStorage.removeItem('sessionId');
        localStorage.removeItem('mp_temp');

        this.elements.app.classList.add('hidden');
        this.elements.lockScreen.classList.remove('hidden');
        this.elements.loginForm.classList.remove('hidden');
        this.elements.setupForm.classList.add('hidden');

        document.getElementById('login-password').value = '';
        document.getElementById('login-error').textContent = '';
    },

    /**
     * Show main app
     */
    showApp() {
        // Use direct DOM access to ensure elements are found
        const lockScreen = document.getElementById('lock-screen');
        const app = document.getElementById('app');

        if (lockScreen) {
            lockScreen.classList.add('hidden');
            lockScreen.style.display = 'none'; // Force hide
        }
        if (app) {
            app.classList.remove('hidden');
            app.style.display = 'flex'; // Force show
        }

        // Refresh cached references
        this.elements.lockScreen = lockScreen;
        this.elements.app = app;

        this.resetInactivityTimer();
    },

    /**
     * Toggle sidebar
     */
    toggleSidebar() {
        this.elements.sidebar.classList.toggle('collapsed');
    },

    /**
     * Toggle mobile sidebar
     */
    toggleMobileSidebar() {
        this.elements.sidebar.classList.toggle('show');
        this.elements.sidebarOverlay.classList.toggle('active');
    },

    /**
     * Close mobile sidebar
     */
    closeMobileSidebar() {
        this.elements.sidebar.classList.remove('show');
        this.elements.sidebarOverlay.classList.remove('active');
    },

    /**
     * Navigate to a page
     */
    navigateTo(page) {
        if (!['dashboard', 'projects', 'accounts', 'tasks', 'vps', 'settings'].includes(page)) {
            page = 'dashboard';
        }

        this.currentPage = page;

        // Close mobile sidebar on navigate
        this.closeMobileSidebar();
        window.location.hash = page;

        // Update active nav item
        this.elements.navItems.forEach(item => {
            item.classList.toggle('active', item.dataset.page === page);
        });

        // Load page content
        this.loadPage(page);
    },

    /**
     * Load page content
     */
    async loadPage(page) {
        // Use direct DOM access to ensure element is found
        const content = document.getElementById('page-content');

        if (!content) {
            console.error('page-content element not found');
            return;
        }

        // Show loading skeleton
        content.innerHTML = this.getSkeletonHTML();

        try {
            switch (page) {
                case 'dashboard':
                    await Dashboard.render(content);
                    break;
                case 'projects':
                    await Projects.render(content);
                    break;
                case 'accounts':
                    await Accounts.render(content);
                    break;
                case 'tasks':
                    await Tasks.render(content);
                    break;
                case 'vps':
                    await VPSMonitor.render(content);
                    break;
                case 'settings':
                    await Settings.render(content);
                    break;
            }
        } catch (error) {
            console.error('Error loading page:', error);
            content.innerHTML = '<div class="empty-state"><h3>Error loading page</h3><p>Please refresh or try again.</p></div>';
        }
    },

    /**
     * Get skeleton loading HTML
     */
    getSkeletonHTML() {
        return `
      <div class="stats-grid">
        ${Array(4).fill('<div class="skeleton skeleton-card"></div>').join('')}
      </div>
      <div class="card">
        <div class="card-body">
          ${Array(5).fill('<div class="skeleton skeleton-text"></div>').join('')}
        </div>
      </div>
    `;
    },

    /**
     * Toggle add menu
     */
    toggleAddMenu() {
        this.elements.addMenu.classList.toggle('show');
    },

    /**
     * Hide add menu
     */
    hideAddMenu() {
        this.elements.addMenu.classList.remove('show');
    },

    /**
     * Handle add action
     */
    handleAddAction(action) {
        switch (action) {
            case 'add-project':
                Projects.openModal();
                break;
            case 'add-account':
                Accounts.openModal();
                break;
            case 'add-task':
                Tasks.openModal();
                break;
        }
    },

    /**
     * Handle global search
     */
    async handleSearch(query) {
        if (!query || query.length < 2) return;

        // Implement search across projects, accounts, and tasks
        console.log('Searching:', query);
    },

    /**
     * Open modal
     */
    openModal(content) {
        this.elements.modalContainer.innerHTML = content;
        this.elements.modalOverlay.classList.remove('hidden');
        requestAnimationFrame(() => {
            this.elements.modalOverlay.classList.add('show');
        });
    },

    /**
     * Close modal
     */
    closeModal() {
        this.elements.modalOverlay.classList.remove('show');
        setTimeout(() => {
            this.elements.modalOverlay.classList.add('hidden');
            this.elements.modalContainer.innerHTML = '';
        }, 200);
    },

    /**
     * Show toast notification
     */
    showToast(type, title, message) {
        const icons = {
            success: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
            error: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
            warning: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
            info: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
        };

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `
      <div class="toast-icon ${type}">${icons[type]}</div>
      <div class="toast-content">
        <div class="toast-title">${title}</div>
        ${message ? `<div class="toast-message">${message}</div>` : ''}
      </div>
      <button class="toast-close">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </button>
    `;

        toast.querySelector('.toast-close').addEventListener('click', () => {
            toast.remove();
        });

        this.elements.toastContainer.appendChild(toast);

        // Auto remove after 5 seconds
        setTimeout(() => {
            toast.style.animation = 'slideIn 0.3s ease reverse';
            setTimeout(() => toast.remove(), 300);
        }, 5000);
    },

    /**
     * Reset inactivity timer
     */
    resetInactivityTimer() {
        if (this.inactivityTimeout) {
            clearTimeout(this.inactivityTimeout);
        }

        if (this.sessionId) {
            this.inactivityTimeout = setTimeout(() => {
                this.showToast('warning', 'Session Expired', 'Locking due to inactivity');
                this.logout();
            }, this.SESSION_TIMEOUT_MS);
        }
    },

    /**
     * Start daily reset countdown
     */
    startResetCountdown() {
        const updateCountdown = () => {
            const now = new Date();
            const tomorrow = new Date(now);
            tomorrow.setDate(tomorrow.getDate() + 1);
            tomorrow.setHours(0, 0, 0, 0);

            const diff = tomorrow - now;
            const hours = Math.floor(diff / (1000 * 60 * 60));
            const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
            const seconds = Math.floor((diff % (1000 * 60)) / 1000);

            const formatted = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

            if (this.elements.resetCountdown) {
                this.elements.resetCountdown.textContent = formatted;
            }

            // Check if it's reset time (midnight)
            if (hours === 0 && minutes === 0 && seconds === 0) {
                this.handleDailyReset();
            }
        };

        updateCountdown();
        this.countdownInterval = setInterval(updateCountdown, 1000);
    },

    /**
     * Handle daily reset
     */
    async handleDailyReset() {
        try {
            await this.api('/api/tasks/reset-daily', { method: 'POST' });
            this.showToast('info', 'Daily Reset', 'All daily tasks have been reset');

            // Refresh current page if on tasks or dashboard
            if (['tasks', 'dashboard'].includes(this.currentPage)) {
                this.loadPage(this.currentPage);
            }

            // Show notification
            this.showNotification('Daily Reset', 'Your daily tasks have been reset!');
        } catch (error) {
            console.error('Failed to reset daily tasks:', error);
        }
    },

    /**
     * Request notification permission
     */
    async requestNotificationPermission() {
        if ('Notification' in window) {
            const permission = await Notification.requestPermission();

            if (permission === 'granted') {
                this.showToast('success', 'Notifications Enabled', 'You will receive browser notifications');
            } else {
                this.showToast('warning', 'Notifications Blocked', 'Please enable notifications in browser settings');
            }
        }
    },

    /**
     * Show browser notification
     */
    showNotification(title, body) {
        if ('Notification' in window && Notification.permission === 'granted') {
            new Notification(title, {
                body,
                icon: '/favicon.ico'
            });
        }
    },

    /**
     * API helper
     */
    async api(url, options = {}) {
        const headers = {
            'Content-Type': 'application/json',
            ...options.headers
        };

        if (this.sessionId) {
            headers['X-Session-Id'] = this.sessionId;
        }

        const response = await fetch(url, {
            ...options,
            headers
        });

        // Handle session expiry
        if (response.status === 401) {
            this.logout();
            throw new Error('Session expired');
        }

        return response;
    },

    /**
     * Debounce helper
     */
    debounce(fn, delay) {
        let timeout;
        return (...args) => {
            clearTimeout(timeout);
            timeout = setTimeout(() => fn.apply(this, args), delay);
        };
    },

    /**
     * Format date helper
     */
    formatDate(dateString) {
        if (!dateString) return '-';
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    },

    /**
     * Format relative time
     */
    formatRelativeTime(dateString) {
        const date = new Date(dateString);
        const now = new Date();
        const diff = now - date;

        const minutes = Math.floor(diff / (1000 * 60));
        const hours = Math.floor(diff / (1000 * 60 * 60));
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));

        if (minutes < 1) return 'just now';
        if (minutes < 60) return `${minutes}m ago`;
        if (hours < 24) return `${hours}h ago`;
        if (days < 7) return `${days}d ago`;
        return this.formatDate(dateString);
    }
};

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => App.init());

// Make App available globally
window.App = App;
