const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const dbPath = process.env.DB_PATH || './data/airdrop.db';
const dbDir = path.dirname(dbPath);

// Ensure data directory exists
if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
}

let db = null;

// Initialize database
async function initializeDatabase() {
    const SQL = await initSqlJs();

    // Load existing database or create new
    if (fs.existsSync(dbPath)) {
        const buffer = fs.readFileSync(dbPath);
        db = new SQL.Database(buffer);
    } else {
        db = new SQL.Database();
    }

    // Create tables
    db.run(`
    CREATE TABLE IF NOT EXISTS master_password (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

    db.run(`
    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('testnet', 'game', 'daily', 'social', 'whitelist')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed')),
      deadline TEXT,
      priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
      notes TEXT,
      accounts_count INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

    db.run(`
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK (type IN ('twitter', 'discord', 'wallet')),
      username TEXT NOT NULL,
      encrypted_data TEXT NOT NULL,
      linked_projects TEXT DEFAULT '[]',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

    db.run(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER,
      title TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'daily' CHECK (type IN ('daily', 'manual', 'one-time')),
      completed INTEGER DEFAULT 0,
      reset_time DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    )
  `);

    db.run(`
    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action TEXT NOT NULL,
      details TEXT,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

    db.run(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_activity DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

    db.run(`
    CREATE TABLE IF NOT EXISTS vps_servers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label TEXT NOT NULL,
      host TEXT NOT NULL,
      port INTEGER DEFAULT 22,
      username TEXT NOT NULL,
      password TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

    db.run(`
    CREATE TABLE IF NOT EXISTS vps_monitors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vps_id INTEGER NOT NULL,
      project_id INTEGER,
      whitelist_project TEXT,
      screen_name TEXT NOT NULL,
      status TEXT DEFAULT 'unknown',
      last_check DATETIME,
      last_output TEXT,
      error_count INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (vps_id) REFERENCES vps_servers(id) ON DELETE CASCADE,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL
    )
  `);

    // Migration: add whitelist_project column if not present (for existing DBs)
    try { db.run('ALTER TABLE vps_monitors ADD COLUMN whitelist_project TEXT'); } catch (e) { /* column already exists */ }

    // Migration: add wl_progress column to projects if not present
    try { db.run('ALTER TABLE projects ADD COLUMN wl_progress TEXT DEFAULT NULL'); } catch (e) { /* column already exists */ }

    // Migration: update type CHECK constraint to allow 'whitelist' for existing DBs
    // SQLite doesn't support altering CHECK constraints, so we recreate the table
    try {
        const hasWhitelist = getAll("SELECT sql FROM sqlite_master WHERE type='table' AND name='projects'");
        if (hasWhitelist.length > 0 && !hasWhitelist[0].sql.includes('whitelist')) {
            db.run('ALTER TABLE projects RENAME TO projects_old');
            db.run(`
                CREATE TABLE projects (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    type TEXT NOT NULL CHECK (type IN ('testnet', 'game', 'daily', 'social', 'whitelist')),
                    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed')),
                    deadline TEXT,
                    priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
                    notes TEXT,
                    accounts_count INTEGER DEFAULT 0,
                    wl_progress TEXT DEFAULT NULL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);
            db.run('INSERT INTO projects (id,name,type,status,deadline,priority,notes,accounts_count,created_at,updated_at) SELECT id,name,type,status,deadline,priority,notes,accounts_count,created_at,updated_at FROM projects_old');
            db.run('DROP TABLE projects_old');
        }
    } catch (e) { console.log('Projects migration note:', e.message); }

    saveDatabase();
    console.log('Database initialized successfully');
}

// Save database to file
function saveDatabase() {
    if (db) {
        const data = db.export();
        const buffer = Buffer.from(data);
        fs.writeFileSync(dbPath, buffer);
    }
}

// Helper to run query and return result
function runQuery(sql, params = []) {
    db.run(sql, params);
    saveDatabase();
    return { lastInsertRowid: db.exec("SELECT last_insert_rowid()")[0]?.values[0]?.[0] };
}

// Helper to get all rows using exec (more reliable than prepare)
function getAll(sql, params = []) {
    try {
        // Replace ? placeholders with actual values
        let query = sql;
        params.forEach((param, index) => {
            const value = typeof param === 'string' ? `'${param.replace(/'/g, "''")}'` : param;
            query = query.replace('?', value);
        });

        const result = db.exec(query);
        if (!result || result.length === 0) {
            return [];
        }

        // Convert to array of objects
        const columns = result[0].columns;
        const values = result[0].values;

        return values.map(row => {
            const obj = {};
            columns.forEach((col, i) => {
                obj[col] = row[i];
            });
            return obj;
        });
    } catch (error) {
        console.error('getAll error:', error, 'SQL:', sql, 'Params:', params);
        return [];
    }
}

// Helper to get one row
function getOne(sql, params = []) {
    const results = getAll(sql, params);
    return results[0] || null;
}

// Log activity
function logActivity(action, details = null) {
    runQuery('INSERT INTO activity_logs (action, details) VALUES (?, ?)', [action, details ? JSON.stringify(details) : null]);
}

// Master Password operations
const masterPasswordOps = {
    exists: () => !!getOne('SELECT id FROM master_password WHERE id = 1'),
    get: () => getOne('SELECT * FROM master_password WHERE id = 1'),
    set: (passwordHash, salt) => {
        runQuery('INSERT OR REPLACE INTO master_password (id, password_hash, salt, updated_at) VALUES (1, ?, ?, datetime("now"))', [passwordHash, salt]);
        logActivity('master_password_set');
    }
};

// Project operations
const projectOps = {
    getAll: () => getAll('SELECT * FROM projects ORDER BY created_at DESC'),
    getById: (id) => getOne('SELECT * FROM projects WHERE id = ?', [id]),
    create: (project) => {
        const result = runQuery(
            'INSERT INTO projects (name, type, status, deadline, priority, notes, accounts_count, wl_progress) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [project.name, project.type, project.status || 'active', project.deadline || null, project.priority || 'medium', project.notes || null, project.accounts_count || 0, project.wl_progress || null]
        );
        logActivity('project_created', { id: result.lastInsertRowid, name: project.name });
        return result.lastInsertRowid;
    },
    update: (id, project) => {
        runQuery(
            'UPDATE projects SET name = ?, type = ?, status = ?, deadline = ?, priority = ?, notes = ?, accounts_count = ?, wl_progress = ?, updated_at = datetime("now") WHERE id = ?',
            [project.name, project.type, project.status, project.deadline, project.priority, project.notes, project.accounts_count, project.wl_progress || null, id]
        );
        logActivity('project_updated', { id, name: project.name });
    },
    delete: (id) => {
        const project = getOne('SELECT name FROM projects WHERE id = ?', [id]);
        runQuery('DELETE FROM projects WHERE id = ?', [id]);
        logActivity('project_deleted', { id, name: project?.name });
    },
    getStats: () => ({
        total: getOne('SELECT COUNT(*) as count FROM projects')?.count || 0,
        active: getOne("SELECT COUNT(*) as count FROM projects WHERE status = 'active'")?.count || 0,
        byType: getAll("SELECT type, COUNT(*) as count FROM projects WHERE status = 'active' GROUP BY type")
    })
};

// Account operations
const accountOps = {
    getAll: () => getAll('SELECT * FROM accounts ORDER BY created_at DESC'),
    getById: (id) => getOne('SELECT * FROM accounts WHERE id = ?', [id]),
    getByType: (type) => getAll('SELECT * FROM accounts WHERE type = ?', [type]),
    create: (account) => {
        const result = runQuery(
            'INSERT INTO accounts (type, username, encrypted_data, linked_projects) VALUES (?, ?, ?, ?)',
            [account.type, account.username, account.encrypted_data, JSON.stringify(account.linked_projects || [])]
        );
        logActivity('account_created', { id: result.lastInsertRowid, type: account.type, username: account.username });
        return result.lastInsertRowid;
    },
    update: (id, account) => {
        runQuery(
            'UPDATE accounts SET username = ?, encrypted_data = ?, linked_projects = ?, updated_at = datetime("now") WHERE id = ?',
            [account.username, account.encrypted_data, JSON.stringify(account.linked_projects || []), id]
        );
        logActivity('account_updated', { id, username: account.username });
    },
    delete: (id) => {
        const account = getOne('SELECT username FROM accounts WHERE id = ?', [id]);
        runQuery('DELETE FROM accounts WHERE id = ?', [id]);
        logActivity('account_deleted', { id, username: account?.username });
    },
    getStats: () => ({
        total: getOne('SELECT COUNT(*) as count FROM accounts')?.count || 0,
        byType: getAll('SELECT type, COUNT(*) as count FROM accounts GROUP BY type')
    })
};

// Task operations
const taskOps = {
    getAll: () => getAll('SELECT t.*, p.name as project_name FROM tasks t LEFT JOIN projects p ON t.project_id = p.id ORDER BY t.created_at DESC'),
    getByProject: (projectId) => getAll('SELECT * FROM tasks WHERE project_id = ? ORDER BY created_at DESC', [projectId]),
    getById: (id) => getOne('SELECT * FROM tasks WHERE id = ?', [id]),
    create: (task) => {
        const result = runQuery(
            'INSERT INTO tasks (project_id, title, type, completed, reset_time) VALUES (?, ?, ?, ?, ?)',
            [task.project_id, task.title, task.type || 'daily', task.completed || 0, task.reset_time || null]
        );
        logActivity('task_created', { id: result.lastInsertRowid, title: task.title });
        return result.lastInsertRowid;
    },
    update: (id, task) => {
        runQuery(
            'UPDATE tasks SET title = ?, type = ?, completed = ?, reset_time = ?, updated_at = datetime("now") WHERE id = ?',
            [task.title, task.type, task.completed, task.reset_time, id]
        );
        logActivity('task_updated', { id, title: task.title });
    },
    toggleComplete: (id) => {
        const task = getOne('SELECT completed FROM tasks WHERE id = ?', [id]);
        const newStatus = task?.completed ? 0 : 1;
        runQuery('UPDATE tasks SET completed = ?, updated_at = datetime("now") WHERE id = ?', [newStatus, id]);
        logActivity('task_toggled', { id, completed: newStatus });
        return newStatus;
    },
    delete: (id) => {
        const task = getOne('SELECT title FROM tasks WHERE id = ?', [id]);
        runQuery('DELETE FROM tasks WHERE id = ?', [id]);
        logActivity('task_deleted', { id, title: task?.title });
    },
    resetDailyTasks: () => {
        const now = new Date().toISOString();
        const before = getAll("SELECT COUNT(*) as count FROM tasks WHERE type = 'daily'")[0]?.count || 0;
        runQuery("UPDATE tasks SET completed = 0, reset_time = ?, updated_at = datetime('now') WHERE type = 'daily'", [now]);
        logActivity('daily_tasks_reset', { count: before });
        return before;
    },
    getStats: () => ({
        total: getOne('SELECT COUNT(*) as count FROM tasks')?.count || 0,
        completed: getOne('SELECT COUNT(*) as count FROM tasks WHERE completed = 1')?.count || 0,
        daily: getOne("SELECT COUNT(*) as count FROM tasks WHERE type = 'daily'")?.count || 0
    }),
    getCompletedToday: () => {
        const today = new Date().toISOString().split('T')[0];
        return getOne("SELECT COUNT(*) as count FROM tasks WHERE completed = 1 AND date(updated_at) = date(?)", [today])?.count || 0;
    }
};

// Activity log operations
const activityOps = {
    getRecent: (limit = 50) => getAll('SELECT * FROM activity_logs ORDER BY timestamp DESC LIMIT ?', [limit]),
    clear: () => {
        runQuery('DELETE FROM activity_logs');
        logActivity('logs_cleared');
    }
};

// VPS Server operations (1 VPS = 1 server with credentials)
const vpsServerOps = {
    getAll: () => getAll('SELECT * FROM vps_servers ORDER BY created_at DESC'),
    getById: (id) => getOne('SELECT * FROM vps_servers WHERE id = ?', [id]),
    create: (vps) => {
        const result = runQuery(
            'INSERT INTO vps_servers (label, host, port, username, password) VALUES (?, ?, ?, ?, ?)',
            [vps.label, vps.host, vps.port || 22, vps.username, vps.password]
        );
        logActivity('vps_server_created', { id: result.lastInsertRowid, label: vps.label, host: vps.host });
        return result.lastInsertRowid;
    },
    update: (id, vps) => {
        runQuery(
            'UPDATE vps_servers SET label = ?, host = ?, port = ?, username = ?, password = ?, updated_at = datetime("now") WHERE id = ?',
            [vps.label, vps.host, vps.port || 22, vps.username, vps.password, id]
        );
        logActivity('vps_server_updated', { id, label: vps.label });
    },
    delete: (id) => {
        const vps = getOne('SELECT label FROM vps_servers WHERE id = ?', [id]);
        runQuery('DELETE FROM vps_monitors WHERE vps_id = ?', [id]);
        runQuery('DELETE FROM vps_servers WHERE id = ?', [id]);
        logActivity('vps_server_deleted', { id, label: vps?.label });
    }
};

// VPS Monitor operations (many monitors per VPS, each with a screen_name + project)
const vpsMonitorOps = {
    getAll: () => getAll(`
        SELECT m.*, s.label as vps_label, s.host, s.port, s.username, p.name as project_name
        FROM vps_monitors m
        JOIN vps_servers s ON m.vps_id = s.id
        LEFT JOIN projects p ON m.project_id = p.id
        ORDER BY m.created_at DESC
    `),
    getById: (id) => getOne(`
        SELECT m.*, s.label as vps_label, s.host, s.port, s.username, s.password, p.name as project_name
        FROM vps_monitors m
        JOIN vps_servers s ON m.vps_id = s.id
        LEFT JOIN projects p ON m.project_id = p.id
        WHERE m.id = ?
    `, [id]),
    getByVps: (vpsId) => getAll(`
        SELECT m.*, p.name as project_name
        FROM vps_monitors m
        LEFT JOIN projects p ON m.project_id = p.id
        WHERE m.vps_id = ?
        ORDER BY m.created_at DESC
    `, [vpsId]),
    getByProject: (projectId) => getAll(`
        SELECT m.*, s.label as vps_label, s.host, s.port, s.username
        FROM vps_monitors m
        JOIN vps_servers s ON m.vps_id = s.id
        WHERE m.project_id = ?
        ORDER BY m.created_at DESC
    `, [projectId]),
    create: (monitor) => {
        const result = runQuery(
            'INSERT INTO vps_monitors (vps_id, project_id, whitelist_project, screen_name) VALUES (?, ?, ?, ?)',
            [monitor.vps_id, monitor.project_id || null, monitor.whitelist_project || null, monitor.screen_name]
        );
        logActivity('vps_monitor_created', { id: result.lastInsertRowid, screen_name: monitor.screen_name });
        return result.lastInsertRowid;
    },
    update: (id, monitor) => {
        runQuery(
            'UPDATE vps_monitors SET vps_id = ?, project_id = ?, whitelist_project = ?, screen_name = ?, updated_at = datetime("now") WHERE id = ?',
            [monitor.vps_id, monitor.project_id || null, monitor.whitelist_project || null, monitor.screen_name, id]
        );
        logActivity('vps_monitor_updated', { id, screen_name: monitor.screen_name });
    },
    delete: (id) => {
        const m = getOne('SELECT screen_name FROM vps_monitors WHERE id = ?', [id]);
        runQuery('DELETE FROM vps_monitors WHERE id = ?', [id]);
        logActivity('vps_monitor_deleted', { id, screen_name: m?.screen_name });
    },
    updateStatus: (id, status, errorCount = 0, lastOutput = '') => {
        runQuery(
            'UPDATE vps_monitors SET status = ?, error_count = ?, last_output = ?, last_check = datetime("now"), updated_at = datetime("now") WHERE id = ?',
            [status, errorCount, lastOutput, id]
        );
    },
    getStats: () => ({
        total: getOne('SELECT COUNT(*) as count FROM vps_monitors')?.count || 0,
        running: getOne("SELECT COUNT(*) as count FROM vps_monitors WHERE status = 'running'")?.count || 0,
        error: getOne("SELECT COUNT(*) as count FROM vps_monitors WHERE status = 'error'")?.count || 0,
        stopped: getOne("SELECT COUNT(*) as count FROM vps_monitors WHERE status = 'stopped'")?.count || 0,
        servers: getOne('SELECT COUNT(*) as count FROM vps_servers')?.count || 0
    })
};

// Session storage using in-memory Map (more reliable than sql.js for ephemeral data)
const sessionsMap = new Map();

// Session operations (in-memory for reliability)
const sessionOps = {
    create: (sessionId) => {
        const now = new Date().toISOString();
        sessionsMap.set(sessionId, {
            id: sessionId,
            created_at: now,
            last_activity: now
        });
        console.log('Session created (in-memory):', sessionId);
        return sessionId;
    },
    get: (sessionId) => {
        const session = sessionsMap.get(sessionId);
        console.log('Getting session:', sessionId, '-> Found:', !!session);
        return session || null;
    },
    updateActivity: (sessionId) => {
        const session = sessionsMap.get(sessionId);
        if (session) {
            session.last_activity = new Date().toISOString();
        }
    },
    delete: (sessionId) => {
        sessionsMap.delete(sessionId);
    },
    deleteExpired: (timeoutMinutes) => {
        const cutoff = Date.now() - timeoutMinutes * 60 * 1000;
        for (const [id, session] of sessionsMap.entries()) {
            if (new Date(session.last_activity).getTime() < cutoff) {
                sessionsMap.delete(id);
            }
        }
    }
};

// Export all for backup
function exportAll() {
    return {
        projects: projectOps.getAll(),
        accounts: accountOps.getAll(),
        tasks: taskOps.getAll(),
        exportedAt: new Date().toISOString()
    };
}

// Import from backup
function importAll(data) {
    runQuery('DELETE FROM tasks');
    runQuery('DELETE FROM accounts');
    runQuery('DELETE FROM projects');

    if (data.projects?.length > 0) {
        for (const p of data.projects) {
            runQuery(
                'INSERT INTO projects (id, name, type, status, deadline, priority, notes, accounts_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [p.id, p.name, p.type, p.status, p.deadline, p.priority, p.notes, p.accounts_count, p.created_at]
            );
        }
    }

    if (data.accounts?.length > 0) {
        for (const a of data.accounts) {
            runQuery(
                'INSERT INTO accounts (id, type, username, encrypted_data, linked_projects, created_at) VALUES (?, ?, ?, ?, ?, ?)',
                [a.id, a.type, a.username, a.encrypted_data, a.linked_projects, a.created_at]
            );
        }
    }

    if (data.tasks?.length > 0) {
        for (const t of data.tasks) {
            runQuery(
                'INSERT INTO tasks (id, project_id, title, type, completed, reset_time, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                [t.id, t.project_id, t.title, t.type, t.completed, t.reset_time, t.created_at]
            );
        }
    }

    logActivity('data_imported', {
        projects: data.projects?.length || 0,
        accounts: data.accounts?.length || 0,
        tasks: data.tasks?.length || 0
    });
}

module.exports = {
    initializeDatabase,
    logActivity,
    masterPasswordOps,
    projectOps,
    accountOps,
    taskOps,
    activityOps,
    sessionOps,
    vpsServerOps,
    vpsMonitorOps,
    exportAll,
    importAll
};
