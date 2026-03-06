/**
 * Projects Module
 * CRUD operations for project management
 */
const Projects = {
  projects: [],
  filter: 'all',

  /**
   * Render projects page
   */
  async render(container) {
    try {
      this.projects = await this.fetchProjects();

      container.innerHTML = `
        <div class="page-header">
          <div>
            <h1 class="page-title">Projects</h1>
            <p class="page-subtitle">Manage your airdrop projects</p>
          </div>
          <button class="btn-primary" onclick="Projects.openModal()">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="12" y1="5" x2="12" y2="19"/>
              <line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            <span>Add Project</span>
          </button>
        </div>

        <!-- Filters -->
        <div class="filter-bar">
          <button class="filter-chip ${this.filter === 'all' ? 'active' : ''}" onclick="Projects.setFilter('all')">All</button>
          <button class="filter-chip ${this.filter === 'testnet' ? 'active' : ''}" onclick="Projects.setFilter('testnet')">Testnet</button>
          <button class="filter-chip ${this.filter === 'game' ? 'active' : ''}" onclick="Projects.setFilter('game')">Game</button>
          <button class="filter-chip ${this.filter === 'daily' ? 'active' : ''}" onclick="Projects.setFilter('daily')">Daily Task</button>
          <button class="filter-chip ${this.filter === 'social' ? 'active' : ''}" onclick="Projects.setFilter('social')">Social Media</button>
          <button class="filter-chip ${this.filter === 'whitelist' ? 'active' : ''}" onclick="Projects.setFilter('whitelist')">Whitelist</button>
        </div>

        <!-- Projects Grid -->
        <div id="projects-list" class="project-grid">
          ${this.renderProjectsList()}
        </div>
      `;
    } catch (error) {
      console.error('Projects render error:', error);
      container.innerHTML = this.renderError();
    }
  },

  /**
   * Fetch projects from API
   */
  async fetchProjects() {
    const response = await App.api('/api/projects');
    return response.json();
  },

  /**
   * Render projects list
   */
  renderProjectsList() {
    const filtered = this.filter === 'all'
      ? this.projects
      : this.projects.filter(p => p.type === this.filter);

    if (filtered.length === 0) {
      return `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <div class="empty-icon">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/>
            </svg>
          </div>
          <h3 class="empty-title">No Projects Yet</h3>
          <p class="empty-desc">Start by adding your first airdrop project to track.</p>
          <button class="btn-primary" onclick="Projects.openModal()">Add Project</button>
        </div>
      `;
    }

    return filtered.map(project => this.renderProjectCard(project)).join('');
  },

  /**
   * Render single project card
   */
  renderProjectCard(project) {
    const typeLabels = {
      testnet: 'Testnet',
      game: 'Game',
      daily: 'Daily Task',
      social: 'Social Media',
      whitelist: 'Whitelist'
    };

    const statusLabels = {
      active: 'Active',
      paused: 'Paused',
      completed: 'Completed'
    };

    const wlProgressLabels = {
      open: { label: 'Open Regist', color: '#10b981' },
      closed: { label: 'Closed', color: '#ef4444' },
      eligible: { label: 'Eligible', color: '#8b5cf6' }
    };

    const wlBadge = project.type === 'whitelist' && project.wl_progress && wlProgressLabels[project.wl_progress]
      ? `<span style="background:${wlProgressLabels[project.wl_progress].color}22;color:${wlProgressLabels[project.wl_progress].color};padding:3px 8px;border-radius:6px;font-size:11px;font-weight:600">${wlProgressLabels[project.wl_progress].label}</span>`
      : '';

    return `
      <div class="project-card" onclick="Projects.viewProject(${project.id})">
        <div class="project-card-header">
          <span class="project-type-badge ${project.type}">${typeLabels[project.type]}</span>
          <div class="project-status">
            <span class="status-dot ${project.status}"></span>
            <span>${statusLabels[project.status]}</span>
          </div>
        </div>
        <h3 class="project-name">${project.name}</h3>
        <p class="project-notes">${project.notes || 'No description'}</p>
        <div class="project-meta">
          <div class="project-meta-item">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/>
              <circle cx="9" cy="7" r="4"/>
            </svg>
            <span>${project.accounts_count || 0} accounts</span>
          </div>
          ${project.deadline ? `
            <div class="project-meta-item">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                <line x1="16" y1="2" x2="16" y2="6"/>
                <line x1="8" y1="2" x2="8" y2="6"/>
                <line x1="3" y1="10" x2="21" y2="10"/>
              </svg>
              <span>${App.formatDate(project.deadline)}</span>
            </div>
          ` : ''}
        </div>
        <div style="display: flex; align-items: center; gap: 8px; margin-top: 12px;">
          <span class="priority-badge ${project.priority}">${project.priority}</span>
          ${wlBadge}
        </div>
      </div>
    `;
  },

  /**
   * Set filter
   */
  setFilter(filter) {
    this.filter = filter;

    document.querySelectorAll('.filter-chip').forEach(chip => {
      chip.classList.toggle('active', chip.textContent.toLowerCase().replace(' ', '').includes(filter) || (filter === 'all' && chip.textContent === 'All'));
    });

    document.getElementById('projects-list').innerHTML = this.renderProjectsList();
  },

  /**
   * Open project modal
   */
  openModal(project = null) {
    const isEdit = !!project;

    const html = `
      <div class="modal-header">
        <h2 class="modal-title">${isEdit ? 'Edit Project' : 'Add New Project'}</h2>
        <button class="modal-close" onclick="App.closeModal()">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <form id="project-form" class="modal-body">
        <input type="hidden" id="project-id" value="${project?.id || ''}">
        
        <div class="form-group">
          <label class="required">Project Name</label>
          <input type="text" id="project-name" class="form-input" placeholder="e.g., Arbitrum Testnet" value="${project?.name || ''}" required>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="required">Type</label>
            <select id="project-type" class="form-select" required>
              <option value="testnet" ${project?.type === 'testnet' ? 'selected' : ''}>Testnet</option>
              <option value="game" ${project?.type === 'game' ? 'selected' : ''}>Game</option>
              <option value="daily" ${project?.type === 'daily' ? 'selected' : ''}>Daily Task</option>
              <option value="social" ${project?.type === 'social' ? 'selected' : ''}>Social Media</option>
              <option value="whitelist" ${project?.type === 'whitelist' ? 'selected' : ''}>Whitelist</option>
            </select>
          </div>
          <div class="form-group">
            <label class="required">Status</label>
            <select id="project-status" class="form-select" required>
              <option value="active" ${project?.status === 'active' ? 'selected' : ''}>Active</option>
              <option value="paused" ${project?.status === 'paused' ? 'selected' : ''}>Paused</option>
              <option value="completed" ${project?.status === 'completed' ? 'selected' : ''}>Completed</option>
            </select>
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label>Deadline</label>
            <input type="date" id="project-deadline" class="form-input" value="${project?.deadline?.split('T')[0] || ''}">
          </div>
          <div class="form-group">
            <label class="required">Priority</label>
            <select id="project-priority" class="form-select" required>
              <option value="high" ${project?.priority === 'high' ? 'selected' : ''}>High</option>
              <option value="medium" ${project?.priority === 'medium' ? 'selected' : ''}>Medium</option>
              <option value="low" ${project?.priority === 'low' ? 'selected' : ''}>Low</option>
            </select>
          </div>
        </div>

        <div class="form-group">
          <label>Accounts Count</label>
          <input type="number" id="project-accounts" class="form-input" placeholder="0" value="${project?.accounts_count || 0}" min="0">
        </div>

        <div class="form-group">
          <label>Notes</label>
          <textarea id="project-notes" class="form-input" placeholder="Add any notes or details...">${project?.notes || ''}</textarea>
        </div>

        <div class="form-group" id="wl-progress-group" style="display:${project?.type === 'whitelist' ? 'block' : 'none'}">
          <label>Whitelist Progress</label>
          <select id="project-wl-progress" class="form-select">
            <option value="" ${!project?.wl_progress ? 'selected' : ''}>Not Set</option>
            <option value="open" ${project?.wl_progress === 'open' ? 'selected' : ''}>Open Registration</option>
            <option value="closed" ${project?.wl_progress === 'closed' ? 'selected' : ''}>Closed</option>
            <option value="eligible" ${project?.wl_progress === 'eligible' ? 'selected' : ''}>Eligible</option>
          </select>
        </div>
      </form>
      <div class="modal-footer">
        ${isEdit ? `<button type="button" class="btn-danger" onclick="Projects.deleteProject(${project.id})">Delete</button>` : ''}
        <button type="button" class="btn-secondary" onclick="App.closeModal()">Cancel</button>
        <button type="submit" form="project-form" class="btn-primary">
          <span>${isEdit ? 'Save Changes' : 'Create Project'}</span>
        </button>
      </div>
    `;

    App.openModal(html);

    document.getElementById('project-form').addEventListener('submit', (e) => this.handleSubmit(e));

    // Toggle WL progress field based on type selection
    document.getElementById('project-type').addEventListener('change', (e) => {
      document.getElementById('wl-progress-group').style.display = e.target.value === 'whitelist' ? 'block' : 'none';
    });
  },

  /**
   * Handle form submission
   */
  async handleSubmit(e) {
    e.preventDefault();

    const id = document.getElementById('project-id').value;
    const data = {
      name: document.getElementById('project-name').value,
      type: document.getElementById('project-type').value,
      status: document.getElementById('project-status').value,
      deadline: document.getElementById('project-deadline').value || null,
      priority: document.getElementById('project-priority').value,
      accounts_count: parseInt(document.getElementById('project-accounts').value) || 0,
      notes: document.getElementById('project-notes').value,
      wl_progress: document.getElementById('project-wl-progress').value || null
    };

    try {
      if (id) {
        await App.api(`/api/projects/${id}`, {
          method: 'PUT',
          body: JSON.stringify(data)
        });
        App.showToast('success', 'Project Updated', `${data.name} has been updated`);
      } else {
        await App.api('/api/projects', {
          method: 'POST',
          body: JSON.stringify(data)
        });
        App.showToast('success', 'Project Created', `${data.name} has been added`);
      }

      App.closeModal();
      App.loadPage('projects');
    } catch (error) {
      App.showToast('error', 'Error', 'Failed to save project');
    }
  },

  /**
   * View project details
   */
  async viewProject(id) {
    const project = this.projects.find(p => p.id === id);
    if (project) {
      this.openModal(project);
    }
  },

  /**
   * Delete project
   */
  async deleteProject(id) {
    if (!confirm('Are you sure you want to delete this project? All associated tasks will also be deleted.')) {
      return;
    }

    try {
      await App.api(`/api/projects/${id}`, { method: 'DELETE' });
      App.showToast('success', 'Project Deleted', 'Project has been removed');
      App.closeModal();
      App.loadPage('projects');
    } catch (error) {
      App.showToast('error', 'Error', 'Failed to delete project');
    }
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
        <h3 class="empty-title">Error Loading Projects</h3>
        <p class="empty-desc">Please refresh the page or try again later.</p>
      </div>
    `;
  }
};

window.Projects = Projects;
