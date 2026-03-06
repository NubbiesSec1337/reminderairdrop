/**
 * Tasks Module
 * Daily task management with auto-reset
 */
const Tasks = {
    tasks: [],
    projects: [],
    filter: 'all',

    async render(container) {
        try {
            [this.tasks, this.projects] = await Promise.all([
                this.fetchTasks(),
                this.fetchProjects()
            ]);

            const completedCount = this.tasks.filter(t => t.completed).length;
            const pendingCount = this.tasks.filter(t => !t.completed).length;

            container.innerHTML = `
        <div class="page-header">
          <div>
            <h1 class="page-title">Tasks</h1>
            <p class="page-subtitle">${completedCount} completed, ${pendingCount} pending</p>
          </div>
          <div style="display: flex; gap: 12px;">
            <button class="btn-secondary" onclick="Tasks.resetDaily()">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="23 4 23 10 17 10"/>
                <path d="M20.49 15a9 9 0 11-2.12-9.36L23 10"/>
              </svg>
              Reset Daily
            </button>
            <button class="btn-primary" onclick="Tasks.openModal()">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="12" y1="5" x2="12" y2="19"/>
                <line x1="5" y1="12" x2="19" y2="12"/>
              </svg>
              Add Task
            </button>
          </div>
        </div>

        <div class="filter-bar">
          <button class="filter-chip ${this.filter === 'all' ? 'active' : ''}" onclick="Tasks.setFilter('all')">All</button>
          <button class="filter-chip ${this.filter === 'pending' ? 'active' : ''}" onclick="Tasks.setFilter('pending')">Pending</button>
          <button class="filter-chip ${this.filter === 'completed' ? 'active' : ''}" onclick="Tasks.setFilter('completed')">Completed</button>
          <button class="filter-chip ${this.filter === 'daily' ? 'active' : ''}" onclick="Tasks.setFilter('daily')">Daily</button>
        </div>

        <div class="card">
          <div class="card-body" id="tasks-list">
            ${this.renderTasksList()}
          </div>
        </div>
      `;
        } catch (error) {
            container.innerHTML = '<div class="empty-state"><h3>Error loading tasks</h3></div>';
        }
    },

    async fetchTasks() {
        const response = await App.api('/api/tasks');
        return response.json();
    },

    async fetchProjects() {
        const response = await App.api('/api/projects');
        return response.json();
    },

    renderTasksList() {
        let filtered = this.tasks;

        if (this.filter === 'pending') filtered = this.tasks.filter(t => !t.completed);
        else if (this.filter === 'completed') filtered = this.tasks.filter(t => t.completed);
        else if (this.filter === 'daily') filtered = this.tasks.filter(t => t.type === 'daily');

        if (filtered.length === 0) {
            return `
        <div class="empty-state">
          <h3 class="empty-title">No Tasks</h3>
          <p class="empty-desc">Add tasks to track your airdrop activities.</p>
          <button class="btn-primary" onclick="Tasks.openModal()">Add Task</button>
        </div>
      `;
        }

        return `<div class="task-list">${filtered.map(t => this.renderTaskItem(t)).join('')}</div>`;
    },

    renderTaskItem(task) {
        return `
      <div class="task-item ${task.completed ? 'completed' : ''}" data-task-id="${task.id}">
        <label class="task-checkbox">
          <input type="checkbox" ${task.completed ? 'checked' : ''} onchange="Tasks.toggleTask(${task.id})">
          <span class="checkmark">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          </span>
        </label>
        <div class="task-content">
          <div class="task-title">${task.title}</div>
          <div class="task-meta">
            <span class="task-type-badge ${task.type}">${task.type}</span>
            ${task.project_name ? `<span>${task.project_name}</span>` : ''}
          </div>
        </div>
        <div class="task-actions">
          <button class="btn-action" onclick="Tasks.openModal(${task.id})">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
          </button>
          <button class="btn-action danger" onclick="Tasks.deleteTask(${task.id})">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
            </svg>
          </button>
        </div>
      </div>
    `;
    },

    setFilter(filter) {
        this.filter = filter;
        document.querySelectorAll('.filter-chip').forEach(c => c.classList.toggle('active', c.textContent.toLowerCase() === filter));
        document.getElementById('tasks-list').innerHTML = this.renderTasksList();
    },

    async toggleTask(id) {
        try {
            await App.api(`/api/tasks/${id}/toggle`, { method: 'POST' });
            App.loadPage('tasks');
        } catch (e) {
            App.showToast('error', 'Error', 'Failed to update task');
        }
    },

    openModal(taskId = null) {
        const task = taskId ? this.tasks.find(t => t.id === taskId) : null;
        const html = `
      <div class="modal-header">
        <h2 class="modal-title">${task ? 'Edit Task' : 'Add New Task'}</h2>
        <button class="modal-close" onclick="App.closeModal()">✕</button>
      </div>
      <form id="task-form" class="modal-body">
        <input type="hidden" id="task-id" value="${task?.id || ''}">
        <div class="form-group">
          <label class="required">Task Title</label>
          <input type="text" id="task-title" class="form-input" value="${task?.title || ''}" required>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Project</label>
            <select id="task-project" class="form-select">
              <option value="">No project</option>
              ${this.projects.map(p => `<option value="${p.id}" ${task?.project_id === p.id ? 'selected' : ''}>${p.name}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="required">Type</label>
            <select id="task-type" class="form-select" required>
              <option value="daily" ${task?.type === 'daily' ? 'selected' : ''}>Daily</option>
              <option value="manual" ${task?.type === 'manual' ? 'selected' : ''}>Manual</option>
              <option value="one-time" ${task?.type === 'one-time' ? 'selected' : ''}>One-time</option>
            </select>
          </div>
        </div>
      </form>
      <div class="modal-footer">
        ${task ? `<button class="btn-danger" onclick="Tasks.deleteTask(${task.id})">Delete</button>` : ''}
        <button class="btn-secondary" onclick="App.closeModal()">Cancel</button>
        <button type="submit" form="task-form" class="btn-primary">${task ? 'Save' : 'Create'}</button>
      </div>
    `;
        App.openModal(html);
        document.getElementById('task-form').addEventListener('submit', e => this.handleSubmit(e));
    },

    async handleSubmit(e) {
        e.preventDefault();
        const id = document.getElementById('task-id').value;
        const data = {
            title: document.getElementById('task-title').value,
            project_id: document.getElementById('task-project').value || null,
            type: document.getElementById('task-type').value
        };
        try {
            await App.api(id ? `/api/tasks/${id}` : '/api/tasks', {
                method: id ? 'PUT' : 'POST',
                body: JSON.stringify(data)
            });
            App.showToast('success', 'Success', id ? 'Task updated' : 'Task created');
            App.closeModal();
            App.loadPage('tasks');
        } catch (e) {
            App.showToast('error', 'Error', 'Failed to save task');
        }
    },

    async deleteTask(id) {
        if (!confirm('Delete this task?')) return;
        try {
            await App.api(`/api/tasks/${id}`, { method: 'DELETE' });
            App.showToast('success', 'Deleted', 'Task removed');
            App.closeModal();
            App.loadPage('tasks');
        } catch (e) {
            App.showToast('error', 'Error', 'Failed to delete');
        }
    },

    async resetDaily() {
        if (!confirm('Reset all daily tasks?')) return;
        try {
            await App.api('/api/tasks/reset-daily', { method: 'POST' });
            App.showToast('success', 'Reset', 'Daily tasks reset');
            App.loadPage('tasks');
        } catch (e) {
            App.showToast('error', 'Error', 'Failed to reset');
        }
    }
};

window.Tasks = Tasks;
