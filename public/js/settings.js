/**
 * Settings Module
 * App configuration, backup/restore, and password management
 */
const Settings = {
    async render(container) {
        const activities = await this.fetchActivities();

        container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Settings</h1>
          <p class="page-subtitle">Manage your preferences and security</p>
        </div>
      </div>

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 24px;">
        <div>
          <!-- Security Settings -->
          <div class="card" style="margin-bottom: 24px;">
            <div class="card-header">
              <h3 class="card-title">Security</h3>
            </div>
            <div class="card-body">
              <div class="settings-item">
                <div class="settings-item-info">
                  <div class="settings-item-title">Change Master Password</div>
                  <div class="settings-item-desc">Update your encryption password</div>
                </div>
                <button class="btn-secondary" onclick="Settings.changePassword()">Change</button>
              </div>
              <div class="settings-item">
                <div class="settings-item-info">
                  <div class="settings-item-title">Session Timeout</div>
                  <div class="settings-item-desc">Auto-lock after 30 minutes of inactivity</div>
                </div>
                <span style="color: var(--text-secondary);">30 min</span>
              </div>
              <div class="settings-item">
                <div class="settings-item-info">
                  <div class="settings-item-title">Browser Notifications</div>
                  <div class="settings-item-desc">Get notified for daily resets</div>
                </div>
                <button class="btn-secondary" onclick="App.requestNotificationPermission()">Enable</button>
              </div>
            </div>
          </div>

          <!-- Backup & Restore -->
          <div class="card">
            <div class="card-header">
              <h3 class="card-title">Backup & Restore</h3>
            </div>
            <div class="card-body">
              <div class="settings-item">
                <div class="settings-item-info">
                  <div class="settings-item-title">Export All Data</div>
                  <div class="settings-item-desc">Download encrypted backup file</div>
                </div>
                <button class="btn-secondary" onclick="Accounts.exportAccounts()">Export</button>
              </div>
              <div class="settings-item">
                <div class="settings-item-info">
                  <div class="settings-item-title">Import From Backup</div>
                  <div class="settings-item-desc">Restore from encrypted backup</div>
                </div>
                <button class="btn-secondary" onclick="Accounts.importAccounts()">Import</button>
              </div>
            </div>
          </div>
        </div>

        <div>
          <!-- Activity Log -->
          <div class="card">
            <div class="card-header">
              <h3 class="card-title">Activity Log</h3>
              <button class="btn-secondary" style="padding: 6px 12px; font-size: 0.75rem;" onclick="Settings.clearLogs()">Clear</button>
            </div>
            <div class="card-body" style="max-height: 400px; overflow-y: auto;">
              ${this.renderActivityLog(activities)}
            </div>
          </div>
        </div>
      </div>

      <!-- Danger Zone -->
      <div class="card" style="margin-top: 24px; border-color: var(--danger);">
        <div class="card-header">
          <h3 class="card-title" style="color: var(--danger);">Danger Zone</h3>
        </div>
        <div class="card-body">
          <div class="settings-item">
            <div class="settings-item-info">
              <div class="settings-item-title">Clear All Data</div>
              <div class="settings-item-desc">Permanently delete all projects, accounts, and tasks</div>
            </div>
            <button class="btn-danger" onclick="Settings.clearAllData()">Clear Data</button>
          </div>
        </div>
      </div>
    `;
    },

    async fetchActivities() {
        const response = await App.api('/api/activities?limit=30');
        return response.json();
    },

    renderActivityLog(activities) {
        if (!activities.length) {
            return '<p style="text-align: center; color: var(--text-muted); padding: 20px;">No activity yet</p>';
        }

        const labels = {
            project_created: 'Created project',
            project_updated: 'Updated project',
            project_deleted: 'Deleted project',
            account_created: 'Added account',
            account_deleted: 'Deleted account',
            task_created: 'Created task',
            task_toggled: 'Toggled task',
            task_deleted: 'Deleted task',
            daily_tasks_reset: 'Daily tasks reset',
            data_imported: 'Data imported'
        };

        return `
      <div class="activity-list">
        ${activities.map(a => {
            const details = a.details ? JSON.parse(a.details) : {};
            const name = details.name || details.username || details.title || '';
            return `
            <div class="activity-item">
              <div class="activity-dot"></div>
              <div class="activity-content">
                <div class="activity-action">${labels[a.action] || a.action}${name ? `: ${name}` : ''}</div>
                <div class="activity-time">${App.formatRelativeTime(a.timestamp)}</div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    },

    changePassword() {
        const html = `
      <div class="modal-header">
        <h2 class="modal-title">Change Master Password</h2>
        <button class="modal-close" onclick="App.closeModal()">✕</button>
      </div>
      <form id="password-form" class="modal-body">
        <div class="form-group">
          <label class="required">Current Password</label>
          <input type="password" id="current-password" class="form-input" required>
        </div>
        <div class="form-group">
          <label class="required">New Password</label>
          <input type="password" id="new-password" class="form-input" required>
        </div>
        <div class="form-group">
          <label class="required">Confirm New Password</label>
          <input type="password" id="confirm-password" class="form-input" required>
        </div>
        <p id="password-error" class="error-text"></p>
      </form>
      <div class="modal-footer">
        <button class="btn-secondary" onclick="App.closeModal()">Cancel</button>
        <button type="submit" form="password-form" class="btn-primary">Change Password</button>
      </div>
    `;

        App.openModal(html);
        document.getElementById('password-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const current = document.getElementById('current-password').value;
            const newPass = document.getElementById('new-password').value;
            const confirm = document.getElementById('confirm-password').value;
            const errorEl = document.getElementById('password-error');

            if (newPass.length < 6) {
                errorEl.textContent = 'Password must be at least 6 characters';
                return;
            }
            if (newPass !== confirm) {
                errorEl.textContent = 'Passwords do not match';
                return;
            }

            try {
                const response = await App.api('/api/auth/change-password', {
                    method: 'POST',
                    body: JSON.stringify({ currentPassword: current, newPassword: newPass })
                });

                if (response.ok) {
                    App.masterPassword = newPass;
                    localStorage.setItem('mp_temp', newPass);
                    App.showToast('success', 'Password Changed', 'Your master password has been updated');
                    App.closeModal();
                } else {
                    const data = await response.json();
                    errorEl.textContent = data.error || 'Failed to change password';
                }
            } catch (e) {
                errorEl.textContent = 'Error changing password';
            }
        });
    },

    async clearLogs() {
        if (!confirm('Clear all activity logs?')) return;
        try {
            await App.api('/api/activities', { method: 'DELETE' });
            App.showToast('success', 'Cleared', 'Activity logs cleared');
            App.loadPage('settings');
        } catch (e) {
            App.showToast('error', 'Error', 'Failed to clear logs');
        }
    },

    async clearAllData() {
        if (!confirm('This will permanently delete ALL data including projects, accounts, and tasks. This action cannot be undone!\n\nType "DELETE" to confirm:')) return;

        const input = prompt('Type DELETE to confirm:');
        if (input !== 'DELETE') {
            App.showToast('info', 'Cancelled', 'Data was not deleted');
            return;
        }

        try {
            await App.api('/api/backup/import', {
                method: 'POST',
                body: JSON.stringify({ projects: [], accounts: [], tasks: [] })
            });
            App.showToast('success', 'Data Cleared', 'All data has been deleted');
            App.loadPage('dashboard');
        } catch (e) {
            App.showToast('error', 'Error', 'Failed to clear data');
        }
    }
};

window.Settings = Settings;
