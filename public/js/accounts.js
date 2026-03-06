/**
 * Accounts Module
 * Encrypted account management for Twitter, Discord, and Wallets
 */
const Accounts = {
    accounts: [],
    filter: 'all',
    showPasswords: {},

    /**
     * Render accounts page
     */
    async render(container) {
        try {
            this.accounts = await this.fetchAccounts();

            container.innerHTML = `
        <div class="page-header">
          <div>
            <h1 class="page-title">Accounts</h1>
            <p class="page-subtitle">Manage your encrypted accounts</p>
          </div>
          <div style="display: flex; gap: 12px; flex-wrap: wrap;">
            <button class="btn-secondary" onclick="Accounts.exportAccounts()">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/>
                <polyline points="17 8 12 3 7 8"/>
                <line x1="12" y1="3" x2="12" y2="15"/>
              </svg>
              Export
            </button>
            <button class="btn-secondary" onclick="Accounts.importAccounts()">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/>
                <polyline points="7 10 12 15 17 10"/>
                <line x1="12" y1="15" x2="12" y2="3"/>
              </svg>
              Import
            </button>
            <button class="btn-secondary" onclick="Accounts.importWalletsFromTxt()" title="Import wallet private keys from TXT file">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/>
                <polyline points="14 2 14 8 20 8"/>
                <line x1="12" y1="18" x2="12" y2="12"/>
                <line x1="9" y1="15" x2="15" y2="15"/>
              </svg>
              Import Wallets (.txt)
            </button>
            <button class="btn-primary" onclick="Accounts.openModal()">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="12" y1="5" x2="12" y2="19"/>
                <line x1="5" y1="12" x2="19" y2="12"/>
              </svg>
              Add Account
            </button>
          </div>
        </div>

        <!-- Filters -->
        <div class="filter-bar">
          <button class="filter-chip ${this.filter === 'all' ? 'active' : ''}" onclick="Accounts.setFilter('all')">All</button>
          <button class="filter-chip ${this.filter === 'twitter' ? 'active' : ''}" onclick="Accounts.setFilter('twitter')">Twitter/X</button>
          <button class="filter-chip ${this.filter === 'discord' ? 'active' : ''}" onclick="Accounts.setFilter('discord')">Discord</button>
          <button class="filter-chip ${this.filter === 'wallet' ? 'active' : ''}" onclick="Accounts.setFilter('wallet')">Wallet</button>
        </div>

        <!-- Accounts Table -->
        <div class="card">
          <div class="table-container">
            ${this.renderAccountsTable()}
          </div>
        </div>
      `;
        } catch (error) {
            console.error('Accounts render error:', error);
            container.innerHTML = this.renderError();
        }
    },

    /**
     * Fetch accounts from API
     */
    async fetchAccounts() {
        const response = await App.api('/api/accounts');
        return response.json();
    },

    /**
     * Render accounts table
     */
    renderAccountsTable() {
        const filtered = this.filter === 'all'
            ? this.accounts
            : this.accounts.filter(a => a.type === this.filter);

        if (filtered.length === 0) {
            return `
        <div class="empty-state">
          <div class="empty-icon">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/>
              <circle cx="9" cy="7" r="4"/>
              <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/>
            </svg>
          </div>
          <h3 class="empty-title">No Accounts Yet</h3>
          <p class="empty-desc">Add your first account to keep track of credentials securely.</p>
          <button class="btn-primary" onclick="Accounts.openModal()">Add Account</button>
        </div>
      `;
        }

        const typeIcons = {
            twitter: 'T',
            discord: 'D',
            wallet: 'W'
        };

        return `
      <table>
        <thead>
          <tr>
            <th>Account</th>
            <th>Type</th>
            <th>Linked Projects</th>
            <th>Created</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          ${filtered.map(account => `
            <tr>
              <td>
                <div class="account-cell">
                  <div class="account-avatar ${account.type}">${typeIcons[account.type]}</div>
                  <div class="account-info">
                    <span class="account-username">${account.username}</span>
                    <span class="account-email">${this.getAccountPreview(account)}</span>
                  </div>
                </div>
              </td>
              <td>
                <span class="project-type-badge ${account.type === 'wallet' ? 'testnet' : account.type === 'twitter' ? 'social' : 'game'}">
                  ${account.type === 'twitter' ? 'Twitter/X' : account.type === 'discord' ? 'Discord' : 'Wallet'}
                </span>
              </td>
              <td>${this.getLinkedProjectsCount(account)} projects</td>
              <td>${App.formatDate(account.created_at)}</td>
              <td>
                <div class="actions-cell">
                  <button class="btn-action" onclick="Accounts.viewAccount(${account.id})" title="View">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                      <circle cx="12" cy="12" r="3"/>
                    </svg>
                  </button>
                  <button class="btn-action" onclick="Accounts.openModal(${account.id})" title="Edit">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/>
                      <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
                    </svg>
                  </button>
                  <button class="btn-action danger" onclick="Accounts.deleteAccount(${account.id})" title="Delete">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <polyline points="3 6 5 6 21 6"/>
                      <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
                    </svg>
                  </button>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
    },

    /**
     * Get account preview (masked)
     */
    getAccountPreview(account) {
        try {
            const data = Crypto.decrypt(account.encrypted_data, App.masterPassword);
            if (data && data.email) {
                return data.email.replace(/(.{2}).+(@.+)/, '$1***$2');
            }
            if (data && data.address) {
                return data.address.substring(0, 8) + '...' + data.address.substring(data.address.length - 6);
            }
        } catch { }
        return '•••••••';
    },

    /**
     * Get linked projects count
     */
    getLinkedProjectsCount(account) {
        try {
            const linked = JSON.parse(account.linked_projects || '[]');
            return linked.length;
        } catch {
            return 0;
        }
    },

    /**
     * Set filter
     */
    setFilter(filter) {
        this.filter = filter;

        document.querySelectorAll('.filter-chip').forEach(chip => {
            const text = chip.textContent.toLowerCase();
            chip.classList.toggle('active',
                filter === 'all' && text === 'all' ||
                filter === 'twitter' && text.includes('twitter') ||
                filter === 'discord' && text === 'discord' ||
                filter === 'wallet' && text === 'wallet'
            );
        });

        document.querySelector('.table-container').innerHTML = this.renderAccountsTable();
    },

    /**
     * Open account modal
     */
    async openModal(accountId = null) {
        let account = null;
        let decryptedData = {};

        if (accountId) {
            account = this.accounts.find(a => a.id === accountId);
            if (account) {
                decryptedData = Crypto.decrypt(account.encrypted_data, App.masterPassword) || {};
            }
        }

        const projects = await this.fetchProjects();
        const linkedProjects = account ? JSON.parse(account.linked_projects || '[]') : [];

        const html = `
      <div class="modal-header">
        <h2 class="modal-title">${account ? 'Edit Account' : 'Add New Account'}</h2>
        <button class="modal-close" onclick="App.closeModal()">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <form id="account-form" class="modal-body">
        <input type="hidden" id="account-id" value="${account?.id || ''}">
        
        <div class="form-row">
          <div class="form-group">
            <label class="required">Account Type</label>
            <select id="account-type" class="form-select" required onchange="Accounts.toggleAccountFields()">
              <option value="twitter" ${account?.type === 'twitter' ? 'selected' : ''}>Twitter/X</option>
              <option value="discord" ${account?.type === 'discord' ? 'selected' : ''}>Discord</option>
              <option value="wallet" ${account?.type === 'wallet' ? 'selected' : ''}>Wallet</option>
            </select>
          </div>
          <div class="form-group">
            <label class="required">Username / Label</label>
            <input type="text" id="account-username" class="form-input" placeholder="e.g., @myaccount" value="${account?.username || ''}" required>
          </div>
        </div>

        <!-- Twitter/Discord Fields -->
        <div id="social-fields" style="${account?.type === 'wallet' ? 'display: none;' : ''}">
          <div class="form-group">
            <label>Email</label>
            <input type="email" id="account-email" class="form-input" placeholder="email@example.com" value="${decryptedData.email || ''}">
          </div>
          <div class="form-group">
            <label>Password</label>
            <div class="input-with-icon">
              <input type="password" id="account-password" class="form-input" placeholder="••••••••" value="${decryptedData.password || ''}">
              <button type="button" class="input-icon" onclick="Accounts.togglePassword('account-password')">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                  <circle cx="12" cy="12" r="3"/>
                </svg>
              </button>
            </div>
          </div>
          <div class="form-group">
            <label>2FA Backup Codes</label>
            <textarea id="account-2fa" class="form-input" placeholder="Enter backup codes, one per line">${decryptedData.backup_codes || ''}</textarea>
          </div>
        </div>

        <!-- Discord-specific Fields -->
        <div id="discord-fields" style="${account?.type === 'discord' ? '' : 'display: none;'}">
          <div class="form-group">
            <label>Servers Joined</label>
            <input type="text" id="account-servers" class="form-input" placeholder="e.g., Airdrop, DeFi, Gaming" value="${decryptedData.servers || ''}">
          </div>
        </div>

        <!-- Wallet Fields -->
        <div id="wallet-fields" style="${account?.type === 'wallet' ? '' : 'display: none;'}">
          <div class="form-group">
            <label class="required">Wallet Address</label>
            <div class="input-with-icon">
              <input type="text" id="wallet-address" class="form-input" placeholder="0x..." value="${decryptedData.address || ''}">
              <button type="button" class="input-icon" onclick="Accounts.copyToClipboard('wallet-address')">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
                  <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/>
                </svg>
              </button>
            </div>
          </div>
          <div class="form-group">
            <label>Private Key</label>
            <div class="input-with-icon">
              <input type="password" id="wallet-private-key" class="form-input" placeholder="••••••••" value="${decryptedData.private_key || ''}">
              <button type="button" class="input-icon" onclick="Accounts.togglePassword('wallet-private-key')">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                  <circle cx="12" cy="12" r="3"/>
                </svg>
              </button>
            </div>
          </div>
          <div class="form-group">
            <label>Seed Phrase</label>
            <div class="input-with-icon">
              <textarea id="wallet-seed" class="form-input" placeholder="Enter 12 or 24 word seed phrase" style="padding-right: 44px;">${decryptedData.seed_phrase || ''}</textarea>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Network/Chain</label>
              <input type="text" id="wallet-network" class="form-input" placeholder="e.g., Ethereum, BSC" value="${decryptedData.network || ''}">
            </div>
            <div class="form-group">
              <label>Balance</label>
              <input type="text" id="wallet-balance" class="form-input" placeholder="e.g., 0.5 ETH" value="${decryptedData.balance || ''}">
            </div>
          </div>
        </div>

        <!-- Linked Projects -->
        <div class="form-group">
          <label>Link to Projects</label>
          <div style="display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px;">
            ${projects.map(p => `
              <label class="filter-chip" style="cursor: pointer;">
                <input type="checkbox" name="linked-projects" value="${p.id}" ${linkedProjects.includes(p.id) ? 'checked' : ''} style="display: none;">
                ${p.name}
              </label>
            `).join('') || '<span class="text-secondary">No projects available</span>'}
          </div>
        </div>
      </form>
      <div class="modal-footer">
        ${account ? `<button type="button" class="btn-danger" onclick="Accounts.deleteAccount(${account.id})">Delete</button>` : ''}
        <button type="button" class="btn-secondary" onclick="App.closeModal()">Cancel</button>
        <button type="submit" form="account-form" class="btn-primary">
          <span>${account ? 'Save Changes' : 'Add Account'}</span>
        </button>
      </div>
    `;

        App.openModal(html);
        this.toggleAccountFields();
        this.bindProjectCheckboxes();

        document.getElementById('account-form').addEventListener('submit', (e) => this.handleSubmit(e));
    },

    /**
     * Bind project checkbox styling
     */
    bindProjectCheckboxes() {
        document.querySelectorAll('input[name="linked-projects"]').forEach(checkbox => {
            checkbox.parentElement.classList.toggle('active', checkbox.checked);
            checkbox.addEventListener('change', (e) => {
                e.target.parentElement.classList.toggle('active', e.target.checked);
            });
        });
    },

    /**
     * Toggle account fields based on type
     */
    toggleAccountFields() {
        const type = document.getElementById('account-type').value;

        document.getElementById('social-fields').style.display = type !== 'wallet' ? '' : 'none';
        document.getElementById('discord-fields').style.display = type === 'discord' ? '' : 'none';
        document.getElementById('wallet-fields').style.display = type === 'wallet' ? '' : 'none';
    },

    /**
     * Toggle password visibility
     */
    togglePassword(inputId) {
        const input = document.getElementById(inputId);
        input.type = input.type === 'password' ? 'text' : 'password';

        // Auto-clear after 30 seconds
        if (input.type === 'text') {
            setTimeout(() => {
                if (document.getElementById(inputId)) {
                    input.type = 'password';
                }
            }, 30000);
        }
    },

    /**
     * Copy to clipboard
     */
    async copyToClipboard(inputId) {
        const input = document.getElementById(inputId);
        try {
            await navigator.clipboard.writeText(input.value);
            App.showToast('success', 'Copied', 'Value copied to clipboard');

            // Auto-clear clipboard after 30 seconds
            setTimeout(async () => {
                try {
                    const current = await navigator.clipboard.readText();
                    if (current === input.value) {
                        await navigator.clipboard.writeText('');
                    }
                } catch { }
            }, 30000);
        } catch {
            App.showToast('error', 'Error', 'Failed to copy to clipboard');
        }
    },

    /**
     * Fetch projects for linking
     */
    async fetchProjects() {
        const response = await App.api('/api/projects');
        return response.json();
    },

    /**
     * Handle form submission
     */
    async handleSubmit(e) {
        e.preventDefault();

        const id = document.getElementById('account-id').value;
        const type = document.getElementById('account-type').value;
        const username = document.getElementById('account-username').value;

        // Gather sensitive data based on type
        let sensitiveData = {};

        if (type === 'twitter' || type === 'discord') {
            sensitiveData = {
                email: document.getElementById('account-email').value,
                password: document.getElementById('account-password').value,
                backup_codes: document.getElementById('account-2fa').value
            };

            if (type === 'discord') {
                sensitiveData.servers = document.getElementById('account-servers').value;
            }
        } else if (type === 'wallet') {
            sensitiveData = {
                address: document.getElementById('wallet-address').value,
                private_key: document.getElementById('wallet-private-key').value,
                seed_phrase: document.getElementById('wallet-seed').value,
                network: document.getElementById('wallet-network').value,
                balance: document.getElementById('wallet-balance').value
            };
        }

        // Get linked projects
        const linkedProjects = Array.from(document.querySelectorAll('input[name="linked-projects"]:checked'))
            .map(el => parseInt(el.value));

        // Encrypt sensitive data
        const encryptedData = Crypto.encrypt(sensitiveData, App.masterPassword);

        const data = {
            type,
            username,
            encrypted_data: encryptedData,
            linked_projects: linkedProjects
        };

        try {
            if (id) {
                await App.api(`/api/accounts/${id}`, {
                    method: 'PUT',
                    body: JSON.stringify(data)
                });
                App.showToast('success', 'Account Updated', `${username} has been updated`);
            } else {
                await App.api('/api/accounts', {
                    method: 'POST',
                    body: JSON.stringify(data)
                });
                App.showToast('success', 'Account Added', `${username} has been securely stored`);
            }

            App.closeModal();
            App.loadPage('accounts');
        } catch (error) {
            App.showToast('error', 'Error', 'Failed to save account');
        }
    },

    /**
     * View account details
     */
    async viewAccount(id) {
        const account = this.accounts.find(a => a.id === id);
        if (!account) return;

        const decryptedData = Crypto.decrypt(account.encrypted_data, App.masterPassword) || {};

        const html = `
      <div class="modal-header">
        <h2 class="modal-title">Account Details</h2>
        <button class="modal-close" onclick="App.closeModal()">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <div class="modal-body">
        <div style="margin-bottom: 20px;">
          <span class="project-type-badge ${account.type === 'wallet' ? 'testnet' : account.type === 'twitter' ? 'social' : 'game'}">
            ${account.type === 'twitter' ? 'Twitter/X' : account.type === 'discord' ? 'Discord' : 'Wallet'}
          </span>
          <h3 style="margin-top: 12px; font-size: 1.25rem;">${account.username}</h3>
        </div>
        
        ${Object.entries(decryptedData).filter(([k, v]) => v).map(([key, value]) => `
          <div class="settings-item" style="padding: 12px 0;">
            <div>
              <div style="font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase;">${key.replace(/_/g, ' ')}</div>
              <div style="font-family: monospace; word-break: break-all;">${this.maskSensitive(key, value)}</div>
            </div>
            <button class="btn-action" onclick="Accounts.copyValue('${value.replace(/'/g, "\\'")}')">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
                <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/>
              </svg>
            </button>
          </div>
        `).join('')}
      </div>
      <div class="modal-footer">
        <button type="button" class="btn-secondary" onclick="App.closeModal()">Close</button>
        <button type="button" class="btn-primary" onclick="Accounts.openModal(${id})">Edit</button>
      </div>
    `;

        App.openModal(html);
    },

    /**
     * Mask sensitive values
     */
    maskSensitive(key, value) {
        const sensitiveKeys = ['password', 'private_key', 'seed_phrase', 'backup_codes'];
        if (sensitiveKeys.includes(key)) {
            return '•'.repeat(Math.min(value.length, 20));
        }
        return value;
    },

    /**
     * Copy value to clipboard
     */
    async copyValue(value) {
        try {
            await navigator.clipboard.writeText(value);
            App.showToast('success', 'Copied', 'Value copied to clipboard');

            // Auto-clear clipboard after 30 seconds
            setTimeout(async () => {
                try {
                    const current = await navigator.clipboard.readText();
                    if (current === value) {
                        await navigator.clipboard.writeText('');
                        App.showToast('info', 'Clipboard Cleared', 'For security, clipboard was cleared');
                    }
                } catch { }
            }, 30000);
        } catch {
            App.showToast('error', 'Error', 'Failed to copy to clipboard');
        }
    },

    /**
     * Delete account
     */
    async deleteAccount(id) {
        if (!confirm('Are you sure you want to delete this account? This action cannot be undone.')) {
            return;
        }

        try {
            await App.api(`/api/accounts/${id}`, { method: 'DELETE' });
            App.showToast('success', 'Account Deleted', 'Account has been removed');
            App.closeModal();
            App.loadPage('accounts');
        } catch (error) {
            App.showToast('error', 'Error', 'Failed to delete account');
        }
    },

    /**
     * Export accounts
     */
    async exportAccounts() {
        try {
            const response = await App.api('/api/backup/export');
            const data = await response.json();

            // Encrypt the entire backup
            const encrypted = Crypto.encrypt(data, App.masterPassword);

            const blob = new Blob([encrypted], { type: 'text/plain' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `airdrop-backup-${new Date().toISOString().split('T')[0]}.enc`;
            a.click();
            URL.revokeObjectURL(url);

            App.showToast('success', 'Export Complete', 'Encrypted backup downloaded');
        } catch (error) {
            App.showToast('error', 'Error', 'Failed to export data');
        }
    },

    /**
     * Import accounts
     */
    importAccounts() {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.enc,.json';

        input.onchange = async (e) => {
            const file = e.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = async (event) => {
                try {
                    let data;
                    const content = event.target.result;

                    // Try to decrypt
                    const decrypted = Crypto.decrypt(content, App.masterPassword);

                    if (decrypted) {
                        data = decrypted;
                    } else {
                        // Try parsing as plain JSON
                        data = JSON.parse(content);
                    }

                    await App.api('/api/backup/import', {
                        method: 'POST',
                        body: JSON.stringify(data)
                    });

                    App.showToast('success', 'Import Complete', 'Data has been restored');
                    App.loadPage('accounts');
                } catch (error) {
                    App.showToast('error', 'Import Failed', 'Invalid backup file or wrong password');
                }
            };

            reader.readAsText(file);
        };

        input.click();
    },

    /**
     * Import wallets from TXT file (one private key per line)
     * Stores as a single file entry to avoid spam
     */
    importWalletsFromTxt() {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.txt';

        input.onchange = async (e) => {
            const file = e.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = async (event) => {
                try {
                    const content = event.target.result;

                    // Parse lines, filter empty and trim whitespace
                    const lines = content
                        .split('\n')
                        .map(line => line.trim())
                        .filter(line => line.length > 0 && !line.startsWith('#'));

                    if (lines.length === 0) {
                        App.showToast('error', 'No Keys Found', 'The file appears to be empty');
                        return;
                    }

                    // Confirm import
                    if (!confirm(`Found ${lines.length} wallet(s) in ${file.name}. Import as a single file entry?`)) {
                        return;
                    }

                    // Parse all wallets
                    const wallets = lines.map((line, index) => {
                        let address = '';
                        let privateKey = line;

                        // Try to extract address if it's in format: address:privatekey
                        if (line.includes(':')) {
                            const parts = line.split(':');
                            address = parts[0].trim();
                            privateKey = parts[1]?.trim() || '';
                        }

                        return {
                            index: index + 1,
                            address: address,
                            private_key: privateKey
                        };
                    });

                    // Create a single entry with all wallets
                    const sensitiveData = {
                        file_name: file.name,
                        wallet_count: wallets.length,
                        wallets: wallets, // Array of all wallets
                        imported_at: new Date().toISOString()
                    };

                    const encryptedData = Crypto.encrypt(sensitiveData, App.masterPassword);

                    try {
                        await App.api('/api/accounts', {
                            method: 'POST',
                            body: JSON.stringify({
                                type: 'wallet',
                                username: `📁 ${file.name} (${wallets.length} wallets)`,
                                encrypted_data: encryptedData,
                                linked_projects: []
                            })
                        });

                        App.showToast('success', 'Import Complete', `Imported ${wallets.length} wallets from ${file.name}`);
                        App.loadPage('accounts');
                    } catch (err) {
                        console.error('Failed to import wallets:', err);
                        App.showToast('error', 'Import Failed', 'Could not save wallet file');
                    }
                } catch (error) {
                    console.error('Import error:', error);
                    App.showToast('error', 'Import Failed', 'Failed to read the file');
                }
            };

            reader.readAsText(file);
        };

        input.click();
    },


    /**
     * Render error state
     */
    renderError() {
        return `
      <div class="empty-state">
        <div class="empty-icon">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"/>
            <line x1="12" y1="8" x2="12" y2="12"/>
            <line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
        </div>
        <h3 class="empty-title">Error Loading Accounts</h3>
        <p class="empty-desc">Please refresh the page or try again later.</p>
      </div>
    `;
    }
};

window.Accounts = Accounts;
