const express = require('express');
const path = require('path');
const http = require('http');
const { WebSocketServer } = require('ws');
require('dotenv').config();

const {
    initializeDatabase,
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
} = require('./database');
const crypto = require('./crypto');
const vpsSsh = require('./vps-ssh');

const app = express();
const PORT = process.env.PORT || 3000;
const SESSION_TIMEOUT = parseInt(process.env.SESSION_TIMEOUT) || 30;

// Middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Initialize database and start server
(async () => {
    await initializeDatabase();

    // Session validation middleware
    function validateSession(req, res, next) {
        const sessionId = req.headers['x-session-id'];

        if (!sessionId) {
            return res.status(401).json({ error: 'No session provided' });
        }

        const session = sessionOps.get(sessionId);

        if (!session) {
            return res.status(401).json({ error: 'Invalid session' });
        }

        // Check session timeout
        const lastActivity = new Date(session.last_activity).getTime();
        const now = Date.now();
        const timeoutMs = SESSION_TIMEOUT * 60 * 1000;

        if (now - lastActivity > timeoutMs) {
            sessionOps.delete(sessionId);
            return res.status(401).json({ error: 'Session expired' });
        }

        // Update last activity
        sessionOps.updateActivity(sessionId);
        next();
    }

    // ===================
    // Auth Routes
    // ===================

    // Check if master password exists
    app.get('/api/auth/status', (req, res) => {
        try {
            const exists = masterPasswordOps.exists();
            res.json({ hasPassword: exists });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // Setup master password
    app.post('/api/auth/setup', (req, res) => {
        try {
            const { password } = req.body;

            if (!password || password.length < 6) {
                return res.status(400).json({ error: 'Password must be at least 6 characters' });
            }

            if (masterPasswordOps.exists()) {
                return res.status(400).json({ error: 'Master password already exists' });
            }

            const salt = crypto.generateSalt();
            const hash = crypto.hashPassword(password, salt);

            masterPasswordOps.set(hash, salt);

            // Create session
            const sessionId = crypto.generateSalt();
            sessionOps.create(sessionId);

            res.json({ success: true, sessionId });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // Login
    app.post('/api/auth/login', (req, res) => {
        try {
            const { password } = req.body;

            if (!password) {
                return res.status(400).json({ error: 'Password required' });
            }

            const stored = masterPasswordOps.get();

            if (!stored) {
                return res.status(400).json({ error: 'Master password not set' });
            }

            const isValid = crypto.verifyPassword(password, stored.salt, stored.password_hash);

            if (!isValid) {
                return res.status(401).json({ error: 'Invalid password' });
            }

            // Create session
            const sessionId = crypto.generateSalt();
            sessionOps.create(sessionId);

            res.json({ success: true, sessionId });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // Logout
    app.post('/api/auth/logout', (req, res) => {
        try {
            const sessionId = req.headers['x-session-id'];
            if (sessionId) {
                sessionOps.delete(sessionId);
            }
            res.json({ success: true });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // Validate session
    app.get('/api/auth/validate', validateSession, (req, res) => {
        res.json({ valid: true });
    });

    // Change password
    app.post('/api/auth/change-password', validateSession, (req, res) => {
        try {
            const { currentPassword, newPassword } = req.body;

            if (!newPassword || newPassword.length < 6) {
                return res.status(400).json({ error: 'New password must be at least 6 characters' });
            }

            const stored = masterPasswordOps.get();
            const isValid = crypto.verifyPassword(currentPassword, stored.salt, stored.password_hash);

            if (!isValid) {
                return res.status(401).json({ error: 'Current password is incorrect' });
            }

            const salt = crypto.generateSalt();
            const hash = crypto.hashPassword(newPassword, salt);

            masterPasswordOps.set(hash, salt);

            res.json({ success: true });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // ===================
    // Dashboard Routes
    // ===================

    app.get('/api/dashboard/stats', validateSession, (req, res) => {
        try {
            const projectStats = projectOps.getStats();
            const accountStats = accountOps.getStats();
            const taskStats = taskOps.getStats();
            const completedToday = taskOps.getCompletedToday();

            res.json({
                projects: projectStats,
                accounts: accountStats,
                tasks: taskStats,
                completedToday
            });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // ===================
    // Project Routes
    // ===================

    app.get('/api/projects', validateSession, (req, res) => {
        try {
            const projects = projectOps.getAll();
            res.json(projects);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    app.get('/api/projects/:id', validateSession, (req, res) => {
        try {
            const project = projectOps.getById(req.params.id);
            if (!project) {
                return res.status(404).json({ error: 'Project not found' });
            }
            res.json(project);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    app.post('/api/projects', validateSession, (req, res) => {
        try {
            const id = projectOps.create(req.body);
            const project = projectOps.getById(id);
            res.status(201).json(project);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    app.put('/api/projects/:id', validateSession, (req, res) => {
        try {
            projectOps.update(req.params.id, req.body);
            const project = projectOps.getById(req.params.id);
            res.json(project);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    app.delete('/api/projects/:id', validateSession, (req, res) => {
        try {
            projectOps.delete(req.params.id);
            res.json({ success: true });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // ===================
    // Account Routes
    // ===================

    app.get('/api/accounts', validateSession, (req, res) => {
        try {
            const { type } = req.query;
            const accounts = type ? accountOps.getByType(type) : accountOps.getAll();
            res.json(accounts);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    app.get('/api/accounts/:id', validateSession, (req, res) => {
        try {
            const account = accountOps.getById(req.params.id);
            if (!account) {
                return res.status(404).json({ error: 'Account not found' });
            }
            res.json(account);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    app.post('/api/accounts', validateSession, (req, res) => {
        try {
            const id = accountOps.create(req.body);
            const account = accountOps.getById(id);
            res.status(201).json(account);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    app.put('/api/accounts/:id', validateSession, (req, res) => {
        try {
            accountOps.update(req.params.id, req.body);
            const account = accountOps.getById(req.params.id);
            res.json(account);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    app.delete('/api/accounts/:id', validateSession, (req, res) => {
        try {
            accountOps.delete(req.params.id);
            res.json({ success: true });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // ===================
    // Task Routes
    // ===================

    app.get('/api/tasks', validateSession, (req, res) => {
        try {
            const { project_id } = req.query;
            const tasks = project_id ? taskOps.getByProject(project_id) : taskOps.getAll();
            res.json(tasks);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    app.get('/api/tasks/:id', validateSession, (req, res) => {
        try {
            const task = taskOps.getById(req.params.id);
            if (!task) {
                return res.status(404).json({ error: 'Task not found' });
            }
            res.json(task);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    app.post('/api/tasks', validateSession, (req, res) => {
        try {
            const id = taskOps.create(req.body);
            const task = taskOps.getById(id);
            res.status(201).json(task);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    app.put('/api/tasks/:id', validateSession, (req, res) => {
        try {
            taskOps.update(req.params.id, req.body);
            const task = taskOps.getById(req.params.id);
            res.json(task);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    app.post('/api/tasks/:id/toggle', validateSession, (req, res) => {
        try {
            const completed = taskOps.toggleComplete(req.params.id);
            res.json({ completed });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    app.delete('/api/tasks/:id', validateSession, (req, res) => {
        try {
            taskOps.delete(req.params.id);
            res.json({ success: true });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    app.post('/api/tasks/reset-daily', validateSession, (req, res) => {
        try {
            const count = taskOps.resetDailyTasks();
            res.json({ success: true, resetCount: count });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // ===================
    // Activity Routes
    // ===================

    app.get('/api/activities', validateSession, (req, res) => {
        try {
            const limit = parseInt(req.query.limit) || 50;
            const activities = activityOps.getRecent(limit);
            res.json(activities);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // ===================
    // Backup Routes
    // ===================

    app.get('/api/backup/export', validateSession, (req, res) => {
        try {
            const data = exportAll();
            res.json(data);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    app.post('/api/backup/import', validateSession, (req, res) => {
        try {
            importAll(req.body);
            res.json({ success: true });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // ===================
    // VPS Server Routes
    // ===================

    // Get all VPS servers
    app.get('/api/vps/servers', validateSession, (req, res) => {
        try {
            const servers = vpsServerOps.getAll();
            const safe = servers.map(v => ({ ...v, password: '••••••••' }));
            res.json(safe);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // Create VPS server
    app.post('/api/vps/servers', validateSession, (req, res) => {
        try {
            const { label, host, port, username, password } = req.body;
            if (!label || !host || !username || !password) {
                return res.status(400).json({ error: 'Label, host, username, and password are required' });
            }
            const id = vpsServerOps.create({ label, host, port, username, password });
            const vps = vpsServerOps.getById(id);
            res.status(201).json({ ...vps, password: '••••••••' });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // Update VPS server
    app.put('/api/vps/servers/:id', validateSession, (req, res) => {
        try {
            const existing = vpsServerOps.getById(req.params.id);
            if (!existing) return res.status(404).json({ error: 'VPS server not found' });

            const data = req.body;
            if (data.password === '••••••••' || !data.password) {
                data.password = existing.password;
            }

            vpsServerOps.update(req.params.id, data);
            const vps = vpsServerOps.getById(req.params.id);
            res.json({ ...vps, password: '••••••••' });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // Delete VPS server (cascades to monitors)
    app.delete('/api/vps/servers/:id', validateSession, (req, res) => {
        try {
            vpsServerOps.delete(req.params.id);
            res.json({ success: true });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // Test VPS server connection
    app.post('/api/vps/servers/:id/test', validateSession, async (req, res) => {
        try {
            const vps = vpsServerOps.getById(req.params.id);
            if (!vps) return res.status(404).json({ error: 'VPS server not found' });

            const result = await vpsSsh.testConnection(vps);
            res.json(result);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // Get screen sessions on a VPS server
    app.get('/api/vps/servers/:id/screens', validateSession, async (req, res) => {
        try {
            const vps = vpsServerOps.getById(req.params.id);
            if (!vps) return res.status(404).json({ error: 'VPS server not found' });

            const result = await vpsSsh.getScreenSessions(vps);
            res.json(result);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // ===================
    // VPS File Manager Routes
    // ===================

    // List directory contents on VPS
    app.get('/api/vps/servers/:id/files', validateSession, async (req, res) => {
        try {
            const vps = vpsServerOps.getById(req.params.id);
            if (!vps) return res.status(404).json({ error: 'VPS server not found' });

            const dirPath = req.query.path || '/root';
            const result = await vpsSsh.listDirectory(vps, dirPath);
            res.json(result);
        } catch (error) {
            res.status(error.message.includes('Access denied') ? 403 : 500).json({ error: error.message });
        }
    });

    // Read file content from VPS
    app.get('/api/vps/servers/:id/file-content', validateSession, async (req, res) => {
        try {
            const vps = vpsServerOps.getById(req.params.id);
            if (!vps) return res.status(404).json({ error: 'VPS server not found' });

            const filePath = req.query.path;
            if (!filePath) return res.status(400).json({ error: 'File path required' });

            const result = await vpsSsh.readFile(vps, filePath);
            res.json(result);
        } catch (error) {
            res.status(error.message.includes('Access denied') ? 403 : 500).json({ error: error.message });
        }
    });

    // Write file content to VPS
    app.post('/api/vps/servers/:id/write-file', validateSession, async (req, res) => {
        try {
            const vps = vpsServerOps.getById(req.params.id);
            if (!vps) return res.status(404).json({ error: 'VPS server not found' });

            const { path: filePath, content } = req.body;
            if (!filePath) return res.status(400).json({ error: 'File path required' });
            if (content === undefined) return res.status(400).json({ error: 'Content required' });

            const result = await vpsSsh.writeFile(vps, filePath, content);
            res.json(result);
        } catch (error) {
            res.status(error.message.includes('Access denied') ? 403 : 500).json({ error: error.message });
        }
    });

    // ===================
    // VPS Monitor Routes
    // ===================

    // Get all monitors
    app.get('/api/vps/monitors', validateSession, (req, res) => {
        try {
            const monitors = vpsMonitorOps.getAll();
            res.json(monitors);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // Get monitors by VPS server
    app.get('/api/vps/servers/:id/monitors', validateSession, (req, res) => {
        try {
            const monitors = vpsMonitorOps.getByVps(req.params.id);
            res.json(monitors);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // Create monitor
    app.post('/api/vps/monitors', validateSession, (req, res) => {
        try {
            const { vps_id, project_id, whitelist_project, screen_name } = req.body;
            if (!vps_id || !screen_name) {
                return res.status(400).json({ error: 'VPS server and screen name are required' });
            }
            const id = vpsMonitorOps.create({ vps_id, project_id, whitelist_project, screen_name });
            const monitor = vpsMonitorOps.getById(id);
            res.status(201).json(monitor);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // Update monitor
    app.put('/api/vps/monitors/:id', validateSession, (req, res) => {
        try {
            const existing = vpsMonitorOps.getById(req.params.id);
            if (!existing) return res.status(404).json({ error: 'Monitor not found' });

            vpsMonitorOps.update(req.params.id, req.body);
            const monitor = vpsMonitorOps.getById(req.params.id);
            res.json(monitor);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // Delete monitor
    app.delete('/api/vps/monitors/:id', validateSession, (req, res) => {
        try {
            vpsMonitorOps.delete(req.params.id);
            res.json({ success: true });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // Check monitor status (connects to VPS, checks screen session)
    app.get('/api/vps/monitors/:id/status', validateSession, async (req, res) => {
        try {
            const monitor = vpsMonitorOps.getById(req.params.id);
            if (!monitor) return res.status(404).json({ error: 'Monitor not found' });

            // monitor contains VPS server info from JOIN
            const status = await vpsSsh.checkBotStatus(monitor, monitor.screen_name);

            vpsMonitorOps.updateStatus(
                req.params.id,
                status.status,
                status.errors?.length || 0,
                (status.output || '').substring(0, 5000)
            );

            res.json(status);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // Get monitor logs
    app.get('/api/vps/monitors/:id/logs', validateSession, async (req, res) => {
        try {
            const monitor = vpsMonitorOps.getById(req.params.id);
            if (!monitor) return res.status(404).json({ error: 'Monitor not found' });

            const lines = parseInt(req.query.lines) || 100;
            const result = await vpsSsh.getScreenLog(monitor, monitor.screen_name, lines);
            res.json(result);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // Manually flag monitor status (user decides if error or dismiss)
    app.post('/api/vps/monitors/:id/flag', validateSession, (req, res) => {
        try {
            const monitor = vpsMonitorOps.getById(req.params.id);
            if (!monitor) return res.status(404).json({ error: 'Monitor not found' });

            const { status } = req.body; // 'error' or 'running'
            if (!['error', 'running'].includes(status)) {
                return res.status(400).json({ error: 'Status must be "error" or "running"' });
            }

            vpsMonitorOps.updateStatus(req.params.id, status, monitor.error_count, monitor.last_output || '');
            res.json({ success: true, status });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // Get VPS stats
    app.get('/api/vps-stats', validateSession, (req, res) => {
        try {
            const stats = vpsMonitorOps.getStats();
            res.json(stats);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });

    // ===================
    // Fallback to SPA
    // ===================

    app.get('*', (req, res) => {
        res.sendFile(path.join(__dirname, 'public', 'index.html'));
    });

    // Create HTTP server for both Express and WebSocket
    const server = http.createServer(app);

    // WebSocket server for live terminal
    const wss = new WebSocketServer({ server, path: '/ws/terminal' });

    // Track active SSH connections per WebSocket
    const activeConnections = new Map();

    wss.on('connection', (ws) => {
        console.log('WebSocket client connected');

        ws.on('message', (message) => {
            try {
                const data = JSON.parse(message);

                if (data.type === 'subscribe') {
                    const vpsId = data.vpsId;
                    const monitorId = data.monitorId;
                    const sessionId = data.sessionId;

                    // Validate session
                    const session = sessionOps.get(sessionId);
                    if (!session) {
                        ws.send(JSON.stringify({ type: 'error', message: 'Invalid session' }));
                        ws.close();
                        return;
                    }

                    // Get monitor info (includes VPS server details from JOIN)
                    let vpsInfo, screenName;
                    if (monitorId) {
                        const monitor = vpsMonitorOps.getById(monitorId);
                        if (!monitor) {
                            ws.send(JSON.stringify({ type: 'error', message: 'Monitor not found' }));
                            return;
                        }
                        vpsInfo = monitor; // has host, port, username, password from JOIN
                        screenName = monitor.screen_name;
                    } else if (vpsId) {
                        const vps = vpsServerOps.getById(vpsId);
                        if (!vps) {
                            ws.send(JSON.stringify({ type: 'error', message: 'VPS not found' }));
                            return;
                        }
                        vpsInfo = vps;
                        screenName = data.screenName;
                    }

                    // Close existing connection for this client
                    if (activeConnections.has(ws)) {
                        activeConnections.get(ws).end();
                    }

                    ws.send(JSON.stringify({ type: 'connecting', message: `Connecting to ${vpsInfo.host}...` }));

                    const conn = vpsSsh.createLiveStream(
                        vpsInfo,
                        screenName,
                        (output) => {
                            if (ws.readyState === 1) {
                                ws.send(JSON.stringify({ type: 'output', data: output }));
                            }
                        },
                        () => {
                            if (ws.readyState === 1) {
                                ws.send(JSON.stringify({ type: 'disconnected', message: 'SSH connection closed' }));
                            }
                            activeConnections.delete(ws);
                        },
                        (err) => {
                            if (ws.readyState === 1) {
                                ws.send(JSON.stringify({ type: 'error', message: err.message }));
                            }
                            activeConnections.delete(ws);
                        }
                    );

                    activeConnections.set(ws, conn);
                }
            } catch (err) {
                console.error('WebSocket message error:', err);
            }
        });

        ws.on('close', () => {
            if (activeConnections.has(ws)) {
                activeConnections.get(ws).end();
                activeConnections.delete(ws);
            }
            console.log('WebSocket client disconnected');
        });
    });

    // Start server on all interfaces
    const HOST = '0.0.0.0';

    const getLocalIP = () => {
        const { networkInterfaces } = require('os');
        const nets = networkInterfaces();
        for (const name of Object.keys(nets)) {
            for (const net of nets[name]) {
                if (net.family === 'IPv4' && !net.internal) {
                    return net.address;
                }
            }
        }
        return 'localhost';
    };

    const localIP = getLocalIP();

    server.listen(PORT, HOST, () => {
        console.log(`
  ╔═══════════════════════════════════════════════╗
  ║                                               ║
  ║   🚀 Airdrop Reminder Server Running          ║
  ║                                               ║
  ║   Local:    http://localhost:${PORT}             ║
  ║   Network:  http://${localIP}:${PORT}        ║
  ║   WebSocket: ws://localhost:${PORT}/ws/terminal  ║
  ║                                               ║
  ╚═══════════════════════════════════════════════╝
  `);
    });
})();
