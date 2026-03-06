/**
 * VPS Monitor Module
 * Dashboard for VPS servers + per-screen-session monitors
 * Architecture: 1 VPS Server → many Monitors (screen sessions)
 */
const VPSMonitor = {
  servers: [],
  monitors: [],
  projects: [],
  pollingInterval: null,
  ws: null,

  /**
   * Render VPS Monitor page
   */
  async render(container) {
    try {
      this.stopPolling();
      [this.servers, this.monitors, this.projects] = await Promise.all([
        this.fetchServers(),
        this.fetchMonitors(),
        this.fetchProjects()
      ]);

      container.innerHTML = `
        <div class="page-header">
          <div>
            <h1 class="page-title">VPS Monitor</h1>
            <p class="page-subtitle">Monitor your bots running on VPS via screen sessions</p>
          </div>
          <div style="display:flex;gap:8px;">
            <button class="btn-secondary" onclick="VPSMonitor.refreshAll()" id="vps-refresh-btn">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/>
                <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/>
              </svg>
              <span>Refresh All</span>
            </button>
            <button class="btn-primary" onclick="VPSMonitor.openServerModal()">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
              </svg>
              <span>Add VPS</span>
            </button>
          </div>
        </div>

        <!-- Stats -->
        <div class="stats-grid">
          ${this.renderStats()}
        </div>

        <!-- VPS Servers with their monitors -->
        <div id="vps-list">
          ${this.renderServerList()}
        </div>
      `;

      this.startPolling();
    } catch (error) {
      console.error('VPS Monitor render error:', error);
      container.innerHTML = this.renderError();
    }
  },

  /**
   * Render stats cards
   */
  renderStats() {
    const totalMonitors = this.monitors.length;
    const running = this.monitors.filter(m => m.status === 'running').length;
    const err = this.monitors.filter(m => m.status === 'error').length;
    const stopped = this.monitors.filter(m => m.status === 'stopped').length;

    return `
      <div class="stat-card">
        <div class="stat-card-header">
          <div class="stat-icon" style="background:linear-gradient(135deg,#06b6d4,#0891b2)">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2">
              <rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/>
              <line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/>
            </svg>
          </div>
        </div>
        <div class="stat-value">${this.servers.length}</div>
        <div class="stat-label">VPS Servers</div>
      </div>
      <div class="stat-card">
        <div class="stat-card-header">
          <div class="stat-icon" style="background:linear-gradient(135deg,#10b981,#059669)">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2">
              <path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
            </svg>
          </div>
        </div>
        <div class="stat-value">${running}</div>
        <div class="stat-label">Running</div>
      </div>
      <div class="stat-card">
        <div class="stat-card-header">
          <div class="stat-icon" style="background:linear-gradient(135deg,#ef4444,#dc2626)">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2">
              <circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>
            </svg>
          </div>
        </div>
        <div class="stat-value">${err}</div>
        <div class="stat-label">Errors</div>
      </div>
      <div class="stat-card">
        <div class="stat-card-header">
          <div class="stat-icon" style="background:linear-gradient(135deg,#737373,#525252)">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2">
              <rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>
            </svg>
          </div>
        </div>
        <div class="stat-value">${stopped}</div>
        <div class="stat-label">Stopped</div>
      </div>
    `;
  },

  /**
   * Render server list with monitors
   */
  renderServerList() {
    if (this.servers.length === 0) {
      return `
        <div class="empty-state">
          <div class="empty-icon">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/>
              <line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/>
            </svg>
          </div>
          <h3 class="empty-title">No VPS Connections</h3>
          <p class="empty-desc">Add your first VPS server to start monitoring bots.</p>
          <button class="btn-primary" onclick="VPSMonitor.openServerModal()">Add VPS</button>
        </div>
      `;
    }

    return this.servers.map(server => {
      const serverMonitors = this.monitors.filter(m => m.vps_id === server.id);
      return this.renderServerCard(server, serverMonitors);
    }).join('');
  },

  /**
   * Render a single VPS server card with its monitors
   */
  renderServerCard(server, monitors) {
    return `
      <div class="vps-server-card" data-server-id="${server.id}">
        <div class="vps-server-header">
          <div class="vps-server-info">
            <h3 class="vps-server-label">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle;margin-right:6px;opacity:0.6">
                <rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/>
                <line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/>
              </svg>
              ${server.label}
            </h3>
            <p class="vps-card-host">${server.username}@${server.host}:${server.port}</p>
          </div>
          <div class="vps-card-actions">
            <button class="vps-action-btn vps-action-test" onclick="VPSMonitor.testServer(${server.id})" title="Test Connection">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
              </svg>
              Test
            </button>
            <button class="btn-icon-sm" title="Edit VPS" onclick="VPSMonitor.openServerModal(${server.id})">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/>
                <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
              </svg>
            </button>
            <button class="vps-action-btn" onclick="VPSMonitor.openFileManager(${server.id})" style="color:#f59e0b">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/>
              </svg>
              Manage Files
            </button>
            <button class="vps-action-btn" onclick="VPSMonitor.openMonitorModal(${server.id})">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
              </svg>
              Add Monitor
            </button>
          </div>
        </div>

        <!-- Monitors Grid -->
        <div class="vps-monitors-grid">
          ${monitors.length === 0
        ? `<div class="vps-no-monitors">No monitors added yet. Click "Add Monitor" to add a screen session.</div>`
        : monitors.map(m => this.renderMonitorCard(m, server)).join('')
      }
        </div>
      </div>
    `;
  },

  /**
   * Render a single monitor card
   */
  renderMonitorCard(monitor, server) {
    const statusConfig = {
      running: { color: '#10b981', bg: 'rgba(16,185,129,0.15)', label: 'Running' },
      stopped: { color: '#737373', bg: 'rgba(115,115,115,0.15)', label: 'Stopped' },
      error: { color: '#ef4444', bg: 'rgba(239,68,68,0.15)', label: 'Error' },
      unknown: { color: '#a3a3a3', bg: 'rgba(163,163,163,0.15)', label: 'Unknown' }
    };

    const st = statusConfig[monitor.status] || statusConfig.unknown;
    const lastCheck = monitor.last_check ? App.formatRelativeTime(monitor.last_check) : 'Never';

    return `
      <div class="vps-card" data-monitor-id="${monitor.id}">
        <div class="vps-card-header">
          <div class="vps-card-info">
            <div class="vps-status-badge" style="background:${st.bg};color:${st.color}">
              <span class="vps-status-dot" style="background:${st.color}"></span>
              ${st.label}
            </div>
            <h3 class="vps-card-label">${monitor.screen_name}</h3>
          </div>
          <div class="vps-card-actions">
            <button class="btn-icon-sm" title="Edit Monitor" onclick="event.stopPropagation(); VPSMonitor.openMonitorModal(${server.id}, ${monitor.id})">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/>
                <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
              </svg>
            </button>
          </div>
        </div>
        <div class="vps-card-meta">
          ${monitor.project_name ? `<span class="vps-meta-tag"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/></svg> ${monitor.project_name}</span>` : ''}
          ${monitor.whitelist_project ? `<span class="vps-meta-tag" style="color:#f59e0b"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg> WL: ${monitor.whitelist_project}</span>` : ''}
          <span class="vps-meta-tag vps-meta-time"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg> ${lastCheck}</span>
        </div>
        ${monitor.error_count > 0 ? `<div class="vps-error-badge">${monitor.error_count} error(s) detected</div>` : ''}
        <div class="vps-card-footer">
          <button class="vps-action-btn" onclick="event.stopPropagation(); VPSMonitor.checkStatus(${monitor.id})">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/>
              <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/>
            </svg>
            Status
          </button>
          <button class="vps-action-btn" onclick="event.stopPropagation(); VPSMonitor.viewLogs(${monitor.id})">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
            </svg>
            Logs
          </button>
          <button class="vps-action-btn vps-action-terminal" onclick="event.stopPropagation(); VPSMonitor.openTerminal(${monitor.id})">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>
            </svg>
            Terminal
          </button>
          ${monitor.status === 'error'
        ? `<button class="vps-action-btn" style="color:#10b981" onclick="event.stopPropagation(); VPSMonitor.flagMonitor(${monitor.id}, 'running')" title="Dismiss error, mark as running">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
              Mark OK
            </button>`
        : `<button class="vps-action-btn" style="color:#ef4444" onclick="event.stopPropagation(); VPSMonitor.flagMonitor(${monitor.id}, 'error')" title="Flag as error">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
              Flag
            </button>`
      }
        </div>
      </div>
    `;
  },

  // =====================
  // Server Modal
  // =====================

  async openServerModal(id = null) {
    let server = null;
    if (id) server = this.servers.find(s => s.id === id);
    const isEdit = !!server;

    const html = `
      <div class="modal-header">
        <h2 class="modal-title">${isEdit ? 'Edit VPS Server' : 'Add VPS Server'}</h2>
        <button class="modal-close" onclick="App.closeModal()">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <form id="vps-server-form" class="modal-body">
        <input type="hidden" id="server-id" value="${server?.id || ''}">

        <div class="form-group">
          <label class="required">Label / Name</label>
          <input type="text" id="server-label" class="form-input" placeholder="e.g., My VPS" value="${server?.label || ''}" required>
        </div>

        <div class="form-row">
          <div class="form-group" style="flex:3">
            <label class="required">Host / IP</label>
            <input type="text" id="server-host" class="form-input" placeholder="e.g., 103.45.67.89" value="${server?.host || ''}" required>
          </div>
          <div class="form-group" style="flex:1">
            <label>Port</label>
            <input type="number" id="server-port" class="form-input" placeholder="22" value="${server?.port || 22}" min="1" max="65535">
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="required">Username</label>
            <input type="text" id="server-username" class="form-input" placeholder="root" value="${server?.username || ''}" required>
          </div>
          <div class="form-group">
            <label class="required">Password</label>
            <input type="password" id="server-password" class="form-input" placeholder="SSH password" value="${isEdit ? '••••••••' : ''}" required>
          </div>
        </div>
      </form>
      <div class="modal-footer">
        ${isEdit ? `<button type="button" class="btn-danger" onclick="VPSMonitor.deleteServer(${server.id})">Delete</button>` : ''}
        <button type="button" class="btn-secondary" onclick="App.closeModal()">Cancel</button>
        <button type="submit" form="vps-server-form" class="btn-primary">${isEdit ? 'Save Changes' : 'Add VPS'}</button>
      </div>
    `;

    App.openModal(html);
    document.getElementById('vps-server-form').addEventListener('submit', (e) => this.handleServerSubmit(e));
  },

  async handleServerSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('server-id').value;
    const data = {
      label: document.getElementById('server-label').value,
      host: document.getElementById('server-host').value,
      port: parseInt(document.getElementById('server-port').value) || 22,
      username: document.getElementById('server-username').value,
      password: document.getElementById('server-password').value,
    };

    try {
      if (id) {
        await App.api(`/api/vps/servers/${id}`, { method: 'PUT', body: JSON.stringify(data) });
        App.showToast('success', 'VPS Updated', `${data.label} has been updated`);
      } else {
        await App.api('/api/vps/servers', { method: 'POST', body: JSON.stringify(data) });
        App.showToast('success', 'VPS Added', `${data.label} has been added`);
      }
      App.closeModal();
      App.loadPage('vps');
    } catch (error) {
      App.showToast('error', 'Error', 'Failed to save VPS server');
    }
  },

  async deleteServer(id) {
    if (!confirm('Delete this VPS server and all its monitors?')) return;
    try {
      await App.api(`/api/vps/servers/${id}`, { method: 'DELETE' });
      App.showToast('success', 'VPS Deleted', 'Server and monitors removed');
      App.closeModal();
      App.loadPage('vps');
    } catch (error) {
      App.showToast('error', 'Error', 'Failed to delete VPS');
    }
  },

  async testServer(id) {
    App.showToast('info', 'Testing...', 'Connecting to VPS...');
    try {
      const response = await App.api(`/api/vps/servers/${id}/test`, { method: 'POST' });
      const result = await response.json();
      App.showToast(result.success ? 'success' : 'error', result.success ? 'Connection OK' : 'Connection Failed', result.message);
    } catch (error) {
      App.showToast('error', 'Error', 'Failed to test connection');
    }
  },

  // =====================
  // Monitor Modal
  // =====================

  async openMonitorModal(vpsId, monitorId = null) {
    let monitor = null;
    if (monitorId) monitor = this.monitors.find(m => m.id === monitorId);
    const isEdit = !!monitor;

    if (this.projects.length === 0) this.projects = await this.fetchProjects();

    const projectOptions = this.projects.map(p =>
      `<option value="${p.id}" ${monitor?.project_id === p.id ? 'selected' : ''}>${p.name}</option>`
    ).join('');

    const html = `
      <div class="modal-header">
        <h2 class="modal-title">${isEdit ? 'Edit Monitor' : 'Add Monitor'}</h2>
        <button class="modal-close" onclick="App.closeModal()">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <form id="monitor-form" class="modal-body">
        <input type="hidden" id="monitor-id" value="${monitor?.id || ''}">
        <input type="hidden" id="monitor-vps-id" value="${vpsId}">

        <div class="form-group">
          <label class="required">Screen Session Name</label>
          <input type="text" id="monitor-screen" class="form-input" placeholder="e.g., shade, mybot, farming" value="${monitor?.screen_name || ''}" required>
          <small style="color:var(--text-muted);font-size:12px;margin-top:4px;display:block">The exact screen session name running your bot on the VPS</small>
        </div>

        <div class="form-group">
          <label>Linked Airdrop Project</label>
          <select id="monitor-project" class="form-select">
            <option value="">No Project</option>
            ${projectOptions}
          </select>
        </div>

        <div class="form-group">
          <label>Whitelist Project</label>
          <input type="text" id="monitor-whitelist" class="form-input" placeholder="e.g., Shade Whitelist, Neura WL" value="${monitor?.whitelist_project || ''}">
          <small style="color:var(--text-muted);font-size:12px;margin-top:4px;display:block">Separate from airdrop project — enter WL project name if applicable</small>
        </div>
      </form>
      <div class="modal-footer">
        ${isEdit ? `<button type="button" class="btn-danger" onclick="VPSMonitor.deleteMonitor(${monitor.id})">Delete</button>` : ''}
        <button type="button" class="btn-secondary" onclick="App.closeModal()">Cancel</button>
        <button type="submit" form="monitor-form" class="btn-primary">${isEdit ? 'Save Changes' : 'Add Monitor'}</button>
      </div>
    `;

    App.openModal(html);
    document.getElementById('monitor-form').addEventListener('submit', (e) => this.handleMonitorSubmit(e));
  },

  async handleMonitorSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('monitor-id').value;
    const data = {
      vps_id: parseInt(document.getElementById('monitor-vps-id').value),
      screen_name: document.getElementById('monitor-screen').value,
      project_id: document.getElementById('monitor-project').value || null,
      whitelist_project: document.getElementById('monitor-whitelist').value || null,
    };

    try {
      if (id) {
        await App.api(`/api/vps/monitors/${id}`, { method: 'PUT', body: JSON.stringify(data) });
        App.showToast('success', 'Monitor Updated', `${data.screen_name} updated`);
      } else {
        await App.api('/api/vps/monitors', { method: 'POST', body: JSON.stringify(data) });
        App.showToast('success', 'Monitor Added', `Monitoring screen "${data.screen_name}"`);
      }
      App.closeModal();
      App.loadPage('vps');
    } catch (error) {
      App.showToast('error', 'Error', 'Failed to save monitor');
    }
  },

  async deleteMonitor(id) {
    if (!confirm('Delete this monitor?')) return;
    try {
      await App.api(`/api/vps/monitors/${id}`, { method: 'DELETE' });
      App.showToast('success', 'Monitor Deleted', 'Removed');
      App.closeModal();
      App.loadPage('vps');
    } catch (error) {
      App.showToast('error', 'Error', 'Failed to delete monitor');
    }
  },

  // =====================
  // Status, Logs, Terminal
  // =====================

  async checkStatus(monitorId) {
    const card = document.querySelector(`.vps-card[data-monitor-id="${monitorId}"]`);
    if (card) card.style.opacity = '0.6';

    try {
      const response = await App.api(`/api/vps/monitors/${monitorId}/status`);
      const status = await response.json();

      // Show detected issues hint if any
      if (status.detected_issues && status.detected_issues.errors.length > 0) {
        const issueCount = status.detected_issues.errors.length;
        App.showToast(
          'warning',
          `Running — ${issueCount} issue(s) in output`,
          'Check Logs or Terminal to review. Use Flag button to mark as error if needed.'
        );
      } else {
        App.showToast(
          status.status === 'running' ? 'success' : status.status === 'stopped' ? 'info' : 'info',
          `Status: ${status.status.toUpperCase()}`,
          status.message
        );
      }
      App.loadPage('vps');
    } catch (error) {
      if (card) card.style.opacity = '1';
      App.showToast('error', 'Error', 'Failed to check status');
    }
  },

  async flagMonitor(monitorId, newStatus) {
    const label = newStatus === 'error' ? 'Flag as Error' : 'Mark as Running';
    try {
      await App.api(`/api/vps/monitors/${monitorId}/flag`, {
        method: 'POST',
        body: JSON.stringify({ status: newStatus })
      });
      App.showToast('success', label, `Monitor status set to ${newStatus}`);
      App.loadPage('vps');
    } catch (error) {
      App.showToast('error', 'Error', `Failed to ${label.toLowerCase()}`);
    }
  },

  async refreshAll() {
    const btn = document.getElementById('vps-refresh-btn');
    if (btn) { btn.disabled = true; btn.querySelector('span').textContent = 'Refreshing...'; }

    try {
      for (const m of this.monitors) {
        await App.api(`/api/vps/monitors/${m.id}/status`);
      }
      App.showToast('success', 'Refreshed', 'All monitors updated');
      App.loadPage('vps');
    } catch (error) {
      App.showToast('error', 'Error', 'Failed to refresh');
    }
  },

  async viewLogs(monitorId) {
    const monitor = this.monitors.find(m => m.id === monitorId);
    if (!monitor) return;

    const html = `
      <div class="modal-header">
        <h2 class="modal-title">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right:8px;vertical-align:middle">
            <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/>
            <polyline points="14 2 14 8 20 8"/>
          </svg>
          Logs — ${monitor.screen_name}
        </h2>
        <button class="modal-close" onclick="App.closeModal()">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <div class="modal-body" style="padding:0;">
        <div class="terminal-viewer" id="log-viewer">
          <div class="terminal-loading">
            <div class="terminal-spinner"></div>
            <span>Fetching logs from ${monitor.host || 'VPS'}...</span>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn-secondary" onclick="VPSMonitor.fetchLogs(${monitorId})">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/>
            <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/>
          </svg>
          <span>Refresh</span>
        </button>
        <button class="btn-secondary" onclick="App.closeModal()">Close</button>
      </div>
    `;

    App.openModal(html);
    await this.fetchLogs(monitorId);
  },

  async fetchLogs(monitorId) {
    const viewer = document.getElementById('log-viewer');
    if (!viewer) return;

    viewer.innerHTML = `<div class="terminal-loading"><div class="terminal-spinner"></div><span>Loading...</span></div>`;

    try {
      const response = await App.api(`/api/vps/monitors/${monitorId}/logs?lines=100`);
      const result = await response.json();

      if (result.success && result.output) {
        const lines = result.output.split('\n');
        const rendered = lines.map(line => {
          const trimmed = line.trim();
          if (!trimmed) return '';

          const isError = /error|fail|crash|ECONNREFUSED|fatal|exception|SIGTERM|SIGKILL/i.test(trimmed);
          const isWarn = /warn|deprecated|retry|reconnect/i.test(trimmed);
          const isSuccess = /success|connected|ready|started|running/i.test(trimmed);

          let cls = '';
          if (isError) cls = 'terminal-line-error';
          else if (isWarn) cls = 'terminal-line-warn';
          else if (isSuccess) cls = 'terminal-line-success';

          return `<div class="terminal-line ${cls}">${this.escapeHtml(trimmed)}</div>`;
        }).filter(l => l).join('');

        viewer.innerHTML = rendered || '<div class="terminal-line" style="color:var(--text-muted)">No output captured.</div>';
        viewer.scrollTop = viewer.scrollHeight;
      } else {
        viewer.innerHTML = `<div class="terminal-line terminal-line-error">Failed: ${result.error || 'Unknown error'}</div>`;
      }
    } catch (error) {
      viewer.innerHTML = `<div class="terminal-line terminal-line-error">Error: ${error.message}</div>`;
    }
  },

  openTerminal(monitorId) {
    const monitor = this.monitors.find(m => m.id === monitorId);
    if (!monitor) return;

    const html = `
      <div class="modal-header">
        <h2 class="modal-title">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right:8px;vertical-align:middle">
            <polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>
          </svg>
          Live Terminal — ${monitor.screen_name}
          <span class="terminal-ws-status" id="ws-status">Connecting...</span>
        </h2>
        <button class="modal-close" onclick="VPSMonitor.closeTerminal()">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <div class="modal-body" style="padding:0;">
        <div class="terminal-viewer terminal-live" id="live-terminal">
          <div class="terminal-loading">
            <div class="terminal-spinner"></div>
            <span>Establishing SSH connection...</span>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <div style="display:flex;align-items:center;gap:8px;flex:1">
          <span class="terminal-ws-dot" id="ws-dot"></span>
          <span id="ws-info" style="font-size:12px;color:var(--text-muted)">${monitor.vps_label || 'VPS'} → screen: ${monitor.screen_name}</span>
        </div>
        <button class="btn-secondary" onclick="VPSMonitor.closeTerminal()">Disconnect</button>
      </div>
    `;

    App.openModal(html);
    this.connectWebSocket(monitorId);
  },

  connectWebSocket(monitorId) {
    this.disconnectWebSocket();

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/terminal`;

    this.ws = new WebSocket(wsUrl);
    const terminal = document.getElementById('live-terminal');
    const statusEl = document.getElementById('ws-status');
    const dotEl = document.getElementById('ws-dot');

    this.ws.onopen = () => {
      this.ws.send(JSON.stringify({
        type: 'subscribe',
        monitorId: monitorId,
        sessionId: App.sessionId
      }));
      if (statusEl) statusEl.textContent = 'Connected';
      if (dotEl) dotEl.className = 'terminal-ws-dot connected';
    };

    this.ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (!terminal) return;

        switch (msg.type) {
          case 'output':
            const loader = terminal.querySelector('.terminal-loading');
            if (loader) loader.remove();
            const line = document.createElement('span');
            line.className = 'terminal-output';
            line.textContent = msg.data;
            terminal.appendChild(line);
            terminal.scrollTop = terminal.scrollHeight;
            break;
          case 'connecting':
            terminal.innerHTML = `<div class="terminal-loading"><div class="terminal-spinner"></div><span>${msg.message}</span></div>`;
            if (statusEl) statusEl.textContent = 'Connecting...';
            if (dotEl) dotEl.className = 'terminal-ws-dot connecting';
            break;
          case 'disconnected':
            const disc = document.createElement('div');
            disc.className = 'terminal-line terminal-line-warn';
            disc.textContent = `[Disconnected] ${msg.message}`;
            terminal.appendChild(disc);
            if (statusEl) statusEl.textContent = 'Disconnected';
            if (dotEl) dotEl.className = 'terminal-ws-dot disconnected';
            break;
          case 'error':
            const errLine = document.createElement('div');
            errLine.className = 'terminal-line terminal-line-error';
            errLine.textContent = `[Error] ${msg.message}`;
            terminal.appendChild(errLine);
            if (statusEl) statusEl.textContent = 'Error';
            if (dotEl) dotEl.className = 'terminal-ws-dot error';
            break;
        }
      } catch (err) {
        console.error('WS parse error:', err);
      }
    };

    this.ws.onclose = () => {
      if (statusEl) statusEl.textContent = 'Disconnected';
      if (dotEl) dotEl.className = 'terminal-ws-dot disconnected';
    };

    this.ws.onerror = () => {
      if (statusEl) statusEl.textContent = 'Error';
      if (dotEl) dotEl.className = 'terminal-ws-dot error';
    };
  },

  disconnectWebSocket() {
    if (this.ws) { this.ws.close(); this.ws = null; }
  },

  closeTerminal() {
    this.disconnectWebSocket();
    App.closeModal();
  },

  // =====================
  // Polling & Data
  // =====================

  startPolling() {
    this.stopPolling();
    this.pollingInterval = setInterval(async () => {
      if (App.currentPage !== 'vps') { this.stopPolling(); return; }
      try {
        this.monitors = await this.fetchMonitors();
        this.servers = await this.fetchServers();
        const listEl = document.getElementById('vps-list');
        if (listEl) listEl.innerHTML = this.renderServerList();
      } catch (err) { /* silent */ }
    }, 30000);
  },

  stopPolling() {
    if (this.pollingInterval) { clearInterval(this.pollingInterval); this.pollingInterval = null; }
  },

  async fetchServers() {
    const r = await App.api('/api/vps/servers');
    return r.json();
  },

  async fetchMonitors() {
    const r = await App.api('/api/vps/monitors');
    return r.json();
  },

  async fetchProjects() {
    const r = await App.api('/api/projects');
    return r.json();
  },

  escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  },

  renderError() {
    return `
      <div class="empty-state">
        <div class="empty-icon">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
        </div>
        <h3 class="empty-title">Error Loading VPS Monitor</h3>
        <p class="empty-desc">Please refresh the page or try again later.</p>
      </div>
    `;
  },

  // =====================
  // File Manager
  // =====================

  fileManagerState: {
    serverId: null,
    currentPath: '/root',
    currentFile: null,
  },

  async openFileManager(serverId) {
    this.fileManagerState = { serverId, currentPath: '/root', currentFile: null };
    const server = this.servers.find(s => s.id === serverId);

    const html = `
      <div class="modal-header">
        <h2 class="modal-title">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle;margin-right:6px">
            <path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/>
          </svg>
          File Manager — ${server?.label || 'VPS'}
        </h2>
        <button class="modal-close" onclick="App.closeModal()">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <div class="modal-body" style="min-height:400px">
        <div id="fm-breadcrumb" class="fm-breadcrumb"></div>
        <div id="fm-content" class="fm-content">
          <div class="fm-loading">Connecting to VPS...</div>
        </div>
      </div>
    `;

    App.openModal(html);
    this.fetchDirectory(serverId, '/root');
  },

  renderBreadcrumb(path) {
    const parts = path.split('/').filter(Boolean);
    let crumbs = '<span class="fm-crumb fm-crumb-link" onclick="VPSMonitor.fetchDirectory(VPSMonitor.fileManagerState.serverId, \'/root\')">/root</span>';
    let buildPath = '';
    for (let i = 0; i < parts.length; i++) {
      buildPath += '/' + parts[i];
      if (i === 0) continue; // skip 'root'
      if (i < parts.length - 1) {
        crumbs += `<span class="fm-crumb-sep">/</span><span class="fm-crumb fm-crumb-link" onclick="VPSMonitor.fetchDirectory(VPSMonitor.fileManagerState.serverId, '${buildPath}')">${parts[i]}</span>`;
      } else {
        crumbs += `<span class="fm-crumb-sep">/</span><span class="fm-crumb fm-crumb-current">${parts[i]}</span>`;
      }
    }
    document.getElementById('fm-breadcrumb').innerHTML = crumbs;
  },

  async fetchDirectory(serverId, dirPath) {
    this.fileManagerState.currentPath = dirPath;
    this.fileManagerState.currentFile = null;

    this.renderBreadcrumb(dirPath);
    const container = document.getElementById('fm-content');
    container.innerHTML = '<div class="fm-loading">Loading...</div>';

    try {
      const res = await App.api(`/api/vps/servers/${serverId}/files?path=${encodeURIComponent(dirPath)}`);
      const data = await res.json();

      if (data.error) throw new Error(data.error);

      const folders = data.folders || [];
      const files = data.files || [];

      if (folders.length === 0 && files.length === 0) {
        container.innerHTML = '<div class="fm-empty">Folder is empty</div>';
        return;
      }

      let html = '<div class="fm-list">';

      // Back button (if not at /root)
      if (dirPath !== '/root') {
        const parentPath = dirPath.substring(0, dirPath.lastIndexOf('/')) || '/root';
        html += `
          <div class="fm-item fm-item-folder" onclick="VPSMonitor.fetchDirectory(${serverId}, '${parentPath}')">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>
            <span>..</span>
          </div>`;
      }

      // Folders
      for (const folder of folders) {
        const fullPath = dirPath + '/' + folder;
        html += `
          <div class="fm-item fm-item-folder" onclick="VPSMonitor.fetchDirectory(${serverId}, '${fullPath}')">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2"><path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/></svg>
            <span>${folder}</span>
          </div>`;
      }

      // Files
      for (const file of files) {
        const fullPath = dirPath + '/' + file;
        const ext = file.split('.').pop().toLowerCase();
        const isEditable = ['txt', 'json', 'csv', 'env', 'log', 'cfg', 'conf', 'yaml', 'yml', 'toml', 'ini', 'sh', 'js', 'py'].includes(ext) || !file.includes('.');
        html += `
          <div class="fm-item fm-item-file ${isEditable ? 'fm-item-editable' : ''}" onclick="${isEditable ? `VPSMonitor.selectFile(${serverId}, '${fullPath}')` : ''}" ${!isEditable ? 'title="Binary file — not editable"' : ''}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${isEditable ? '#60a5fa' : '#6b7280'}" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
            <span>${file}</span>
            ${isEditable ? '<span class="fm-edit-hint">click to edit</span>' : ''}
          </div>`;
      }

      html += '</div>';
      container.innerHTML = html;
    } catch (error) {
      container.innerHTML = `<div class="fm-error">Error: ${error.message}</div>`;
    }
  },

  async selectFile(serverId, filePath) {
    this.fileManagerState.currentFile = filePath;
    this.renderBreadcrumb(filePath);
    const container = document.getElementById('fm-content');
    container.innerHTML = '<div class="fm-loading">Reading file...</div>';

    try {
      const res = await App.api(`/api/vps/servers/${serverId}/file-content?path=${encodeURIComponent(filePath)}`);
      const data = await res.json();
      const fileName = filePath.split('/').pop();
      const lineCount = data.content.split('\n').filter(l => l.trim()).length;

      container.innerHTML = `
        <div class="fm-editor">
          <div class="fm-editor-header">
            <div class="fm-file-info">
              <span class="fm-file-name">${fileName}</span>
              <span class="fm-line-count" id="fm-line-count">${lineCount} lines</span>
            </div>
            <div class="fm-editor-actions">
              <button class="vps-action-btn" style="color:#6b7280" onclick="VPSMonitor.fetchDirectory(${serverId}, '${filePath.substring(0, filePath.lastIndexOf('/'))}')">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>
                Back
              </button>
              <button class="vps-action-btn" style="color:#10b981" onclick="VPSMonitor.saveFile(${serverId}, '${filePath}')">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
                Save
              </button>
            </div>
          </div>
          <textarea id="fm-editor-textarea" class="fm-textarea" spellcheck="false" placeholder="Enter content here... (1 line = 1 account for .txt files)">${this.escapeHtml(data.content)}</textarea>
        </div>
      `;

      // Update line count on input
      document.getElementById('fm-editor-textarea').addEventListener('input', (e) => {
        const count = e.target.value.split('\n').filter(l => l.trim()).length;
        document.getElementById('fm-line-count').textContent = count + ' lines';
      });
    } catch (error) {
      container.innerHTML = `<div class="fm-error">Error: ${error.message}</div>`;
    }
  },

  async saveFile(serverId, filePath) {
    const textarea = document.getElementById('fm-editor-textarea');
    if (!textarea) return;

    const content = textarea.value;
    const fileName = filePath.split('/').pop();

    try {
      const res = await App.api(`/api/vps/servers/${serverId}/write-file`, {
        method: 'POST',
        body: JSON.stringify({ path: filePath, content })
      });
      const result = await res.json();
      if (result.error) throw new Error(result.error);
      App.showToast('success', 'File Saved', `${fileName} saved successfully`);
    } catch (error) {
      App.showToast('error', 'Save Failed', error.message);
    }
  }
};

window.VPSMonitor = VPSMonitor;
