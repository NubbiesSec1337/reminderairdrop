/**
 * Dashboard Module
 * Renders overview stats, quick stats, calendar, and recent activity
 */
const Dashboard = {
    /**
     * Render dashboard page
     */
    async render(container) {
        try {
            const [stats, projects, tasks, activities] = await Promise.all([
                this.fetchStats(),
                this.fetchProjects(),
                this.fetchTasks(),
                this.fetchActivities()
            ]);

            container.innerHTML = `
        <div class="page-header">
          <div>
            <h1 class="page-title">Dashboard</h1>
            <p class="page-subtitle">Overview of your airdrop activities</p>
          </div>
        </div>

        <!-- Stats Grid -->
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-card-header">
              <div class="stat-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/>
                </svg>
              </div>
            </div>
            <div class="stat-value">${stats.projects.total}</div>
            <div class="stat-label">Total Projects</div>
          </div>

          <div class="stat-card">
            <div class="stat-card-header">
              <div class="stat-icon" style="background: linear-gradient(135deg, #10b981, #059669);">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M22 11.08V12a10 10 0 11-5.93-9.14"/>
                  <polyline points="22 4 12 14.01 9 11.01"/>
                </svg>
              </div>
            </div>
            <div class="stat-value">${stats.projects.active}</div>
            <div class="stat-label">Active Projects</div>
          </div>

          <div class="stat-card">
            <div class="stat-card-header">
              <div class="stat-icon" style="background: linear-gradient(135deg, #8b5cf6, #7c3aed);">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M9 11l3 3L22 4"/>
                  <path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/>
                </svg>
              </div>
            </div>
            <div class="stat-value">${stats.tasks.completed}/${stats.tasks.total}</div>
            <div class="stat-label">Tasks Completed</div>
          </div>

          <div class="stat-card">
            <div class="stat-card-header">
              <div class="stat-icon" style="background: linear-gradient(135deg, #f59e0b, #d97706);">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <circle cx="12" cy="12" r="10"/>
                  <polyline points="12 6 12 12 16 14"/>
                </svg>
              </div>
            </div>
            <div class="stat-value">${stats.completedToday}</div>
            <div class="stat-label">Completed Today</div>
          </div>
        </div>

        <!-- Quick Stats -->
        <div class="card" style="margin-bottom: 24px;">
          <div class="card-header">
            <h3 class="card-title">Quick Stats</h3>
          </div>
          <div class="card-body">
            <div class="quick-stats">
              ${this.renderQuickStats(stats)}
            </div>
          </div>
        </div>

        <!-- Content Grid -->
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 24px;">
          <!-- Calendar -->
          <div class="calendar-container">
            <div class="calendar-header">
              <h3 class="card-title">Calendar</h3>
              <div class="calendar-nav">
                <button id="cal-prev">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M15 18l-6-6 6-6"/>
                  </svg>
                </button>
                <span id="cal-title" class="calendar-title"></span>
                <button id="cal-next">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M9 18l6-6-6-6"/>
                  </svg>
                </button>
              </div>
            </div>
            <div id="calendar-grid" class="calendar-grid"></div>
          </div>

          <!-- Recent Activity -->
          <div class="card">
            <div class="card-header">
              <h3 class="card-title">Recent Activity</h3>
            </div>
            <div class="card-body" style="max-height: 320px; overflow-y: auto;">
              ${this.renderActivityList(activities)}
            </div>
          </div>
        </div>

        <!-- Pending Tasks -->
        <div class="card" style="margin-top: 24px;">
          <div class="card-header">
            <h3 class="card-title">Pending Daily Tasks</h3>
            <a href="#tasks" class="btn-secondary" style="padding: 8px 12px; font-size: 0.875rem;">View All</a>
          </div>
          <div class="card-body">
            ${this.renderPendingTasks(tasks)}
          </div>
        </div>
      `;

            // Initialize calendar
            this.initCalendar(projects);

        } catch (error) {
            console.error('Dashboard render error:', error);
            container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
          </div>
          <h3 class="empty-title">Error Loading Dashboard</h3>
          <p class="empty-desc">Please refresh the page or try again later.</p>
        </div>
      `;
        }
    },

    /**
     * Fetch dashboard stats
     */
    async fetchStats() {
        const response = await App.api('/api/dashboard/stats');
        return response.json();
    },

    /**
     * Fetch projects
     */
    async fetchProjects() {
        const response = await App.api('/api/projects');
        return response.json();
    },

    /**
     * Fetch tasks
     */
    async fetchTasks() {
        const response = await App.api('/api/tasks');
        return response.json();
    },

    /**
     * Fetch activities
     */
    async fetchActivities() {
        const response = await App.api('/api/activities?limit=20');
        return response.json();
    },

    /**
     * Render quick stats
     */
    renderQuickStats(stats) {
        const typeIcons = {
            testnet: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#06b6d4" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>',
            game: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8b5cf6" stroke-width="2"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 12h4M8 10v4M14 10h2M14 14h2"/></svg>',
            daily: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
            social: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2"><path d="M18 2h-3a5 5 0 00-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 011-1h3z"/></svg>'
        };

        const typeLabels = {
            testnet: 'Testnet',
            game: 'Game',
            daily: 'Daily Task',
            social: 'Social Media'
        };

        const byType = {};
        stats.projects.byType.forEach(item => {
            byType[item.type] = item.count;
        });

        return ['testnet', 'game', 'daily', 'social'].map(type => `
      <div class="quick-stat-item">
        <div class="quick-stat-icon">${typeIcons[type]}</div>
        <div>
          <div class="quick-stat-value">${byType[type] || 0}</div>
          <div class="quick-stat-label">${typeLabels[type]}</div>
        </div>
      </div>
    `).join('');
    },

    /**
     * Render activity list
     */
    renderActivityList(activities) {
        if (!activities || activities.length === 0) {
            return '<p class="text-secondary" style="text-align: center; padding: 20px;">No recent activity</p>';
        }

        const actionLabels = {
            project_created: 'Created project',
            project_updated: 'Updated project',
            project_deleted: 'Deleted project',
            account_created: 'Added account',
            account_updated: 'Updated account',
            account_deleted: 'Deleted account',
            task_created: 'Created task',
            task_updated: 'Updated task',
            task_toggled: 'Toggled task',
            task_deleted: 'Deleted task',
            daily_tasks_reset: 'Daily tasks reset',
            master_password_set: 'Password configured',
            data_imported: 'Data imported',
            logs_cleared: 'Logs cleared'
        };

        return `
      <div class="activity-list">
        ${activities.slice(0, 10).map(activity => {
            const details = activity.details ? JSON.parse(activity.details) : {};
            const name = details.name || details.username || details.title || '';

            return `
            <div class="activity-item">
              <div class="activity-dot"></div>
              <div class="activity-content">
                <div class="activity-action">${actionLabels[activity.action] || activity.action}${name ? `: ${name}` : ''}</div>
                <div class="activity-time">${App.formatRelativeTime(activity.timestamp)}</div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    },

    /**
     * Render pending tasks
     */
    renderPendingTasks(tasks) {
        const pending = tasks.filter(t => !t.completed && t.type === 'daily').slice(0, 5);

        if (pending.length === 0) {
            return `
        <div class="empty-state" style="padding: 40px 20px;">
          <div class="empty-icon" style="width: 60px; height: 60px;">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M22 11.08V12a10 10 0 11-5.93-9.14"/>
              <polyline points="22 4 12 14.01 9 11.01"/>
            </svg>
          </div>
          <h3 class="empty-title">All done!</h3>
          <p class="empty-desc">No pending daily tasks. Great job!</p>
        </div>
      `;
        }

        return `
      <div class="task-list">
        ${pending.map(task => `
          <div class="task-item" data-task-id="${task.id}">
            <label class="task-checkbox">
              <input type="checkbox" ${task.completed ? 'checked' : ''} onchange="Dashboard.toggleTask(${task.id})">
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
          </div>
        `).join('')}
      </div>
    `;
    },

    /**
     * Toggle task completion
     */
    async toggleTask(taskId) {
        try {
            await App.api(`/api/tasks/${taskId}/toggle`, { method: 'POST' });
            App.showToast('success', 'Task Updated', 'Task status changed');
        } catch (error) {
            App.showToast('error', 'Error', 'Failed to update task');
        }
    },

    /**
     * Initialize calendar
     */
    initCalendar(projects) {
        let currentDate = new Date();

        const render = () => {
            const grid = document.getElementById('calendar-grid');
            const title = document.getElementById('cal-title');

            if (!grid || !title) return;

            const year = currentDate.getFullYear();
            const month = currentDate.getMonth();

            title.textContent = currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

            // Project deadlines
            const deadlines = {};
            projects.forEach(p => {
                if (p.deadline) {
                    const date = p.deadline.split('T')[0];
                    deadlines[date] = true;
                }
            });

            // Build calendar grid
            const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
            let html = days.map(d => `<div class="calendar-day-header">${d}</div>`).join('');

            const firstDay = new Date(year, month, 1).getDay();
            const daysInMonth = new Date(year, month + 1, 0).getDate();
            const daysInPrevMonth = new Date(year, month, 0).getDate();

            const today = new Date();
            const todayStr = today.toISOString().split('T')[0];

            // Previous month days
            for (let i = firstDay - 1; i >= 0; i--) {
                html += `<div class="calendar-day other-month">${daysInPrevMonth - i}</div>`;
            }

            // Current month days
            for (let i = 1; i <= daysInMonth; i++) {
                const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
                const isToday = dateStr === todayStr;
                const hasEvent = deadlines[dateStr];

                html += `<div class="calendar-day${isToday ? ' today' : ''}${hasEvent ? ' has-event' : ''}">${i}</div>`;
            }

            // Next month days
            const remaining = 42 - (firstDay + daysInMonth);
            for (let i = 1; i <= remaining; i++) {
                html += `<div class="calendar-day other-month">${i}</div>`;
            }

            grid.innerHTML = html;
        };

        render();

        document.getElementById('cal-prev')?.addEventListener('click', () => {
            currentDate.setMonth(currentDate.getMonth() - 1);
            render();
        });

        document.getElementById('cal-next')?.addEventListener('click', () => {
            currentDate.setMonth(currentDate.getMonth() + 1);
            render();
        });
    }
};

window.Dashboard = Dashboard;
