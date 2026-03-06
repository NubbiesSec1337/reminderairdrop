# Airdrop Reminder

A secure, local-only web application for managing daily airdrop tasks, encrypted account credentials, and remote VPS monitoring — all from a single dashboard.

## ✨ Features

### 🔐 Authentication & Security
- **Master Password** — Setup once, encrypts all sensitive data
- **AES-256 Encryption** — All account credentials encrypted client-side before storage
- **Password Hashing** — PBKDF2 key derivation for master password
- **Session Management** — Auto-lock after 30 minutes of inactivity
- **Clipboard Auto-Clear** — Copied secrets are cleared after 30 seconds

### 📊 Dashboard
- **Quick Stats** — Overview of projects, accounts, tasks, and VPS monitors
- **Interactive Calendar** — View project deadlines at a glance
- **Pending Tasks** — Complete daily tasks directly from the dashboard
- **Activity Feed** — Recent actions log (create, update, delete events)
- **Daily Reset Countdown** — Live timer showing when daily tasks will reset

### 📁 Project Management
- **Project Categories** — Organize by type: `testnet`, `game`, `daily`, `social`, `whitelist`
- **Priority Levels** — `high`, `medium`, `low` for each project
- **Status Tracking** — `active`, `paused`, `completed` lifecycle
- **Deadline Setting** — Set and track project deadlines
- **Whitelist Progress** — Track WL progress for whitelist-type projects
- **Filter & Search** — Filter projects by type or search by name

### 👤 Encrypted Accounts
- **Account Types** — Store `Twitter`, `Discord`, and `Wallet` credentials
- **Client-Side Encryption** — Data encrypted with master password before reaching the server
- **Password Toggle** — Show/hide sensitive fields on demand
- **Copy to Clipboard** — One-click copy with auto-clear for security
- **Project Linking** — Link accounts to one or more projects
- **Export/Import** — Export accounts as JSON or import from backup
- **Wallet Bulk Import** — Import multiple wallet private keys from a `.txt` file

### ✅ Task Management
- **Task Types** — `daily` (auto-resets), `manual`, and `one-time`
- **Daily Auto-Reset** — Daily tasks automatically reset at midnight
- **Toggle Completion** — Quick check/uncheck from tasks page or dashboard
- **Project Association** — Link tasks to specific projects
- **Browser Notifications** — Get notified when daily tasks reset

### 🖥️ VPS Monitor
- **Server Management** — Store VPS credentials (host, port, username, password)
- **SSH Connection Test** — Verify VPS connectivity with one click
- **Screen Session Monitoring** — Track GNU Screen sessions on each VPS
- **Bot Status Detection** — Automatically detect running/stopped/error states
- **Error & Warning Detection** — Keyword-based scanning of terminal output
- **Live Terminal** — Real-time WebSocket terminal stream for each screen session
- **Log Viewer** — View recent screen session output/scrollback
- **Status Polling** — Auto-refresh monitor statuses on interval
- **Manual Flagging** — Manually flag a monitor as `running`, `error`, or `stopped`

### 📂 VPS File Manager
- **Remote Directory Browsing** — Navigate VPS filesystem via SSH
- **File Viewing** — Read file contents remotely
- **File Editing** — Edit and save files directly on the VPS
- **Path Sanitization** — Prevents directory traversal attacks
- **Breadcrumb Navigation** — Visual path navigation

### ⚙️ Settings
- **Change Password** — Update master password (re-encrypts validation)
- **Activity Log** — Full history of all actions with timestamps
- **Clear Logs** — Purge activity history
- **Clear All Data** — Factory reset (removes all projects, accounts, tasks)

### 💾 Backup & Restore
- **Export All** — Download complete backup as JSON (projects, accounts, tasks)
- **Import Backup** — Restore from a previously exported JSON file

## 🛠️ Tech Stack

| Layer | Technology |
|-------|------------|
| **Runtime** | Node.js |
| **Web Server** | Express.js |
| **Database** | SQLite via sql.js (in-process, no native deps) |
| **Real-time** | WebSocket (ws) for live terminal |
| **SSH** | ssh2 for VPS connectivity |
| **Encryption** | crypto-js (AES-256, PBKDF2) |
| **Frontend** | Vanilla JavaScript SPA (no framework) |
| **Styling** | Custom CSS with dark theme |

## 🚀 Quick Start

```bash
# Clone the repository
git clone <repo-url>
cd reminderairdrop

# Install dependencies
npm install

# Start the server
npm start
```

Open `http://localhost:3000` in your browser.

> The app also listens on `0.0.0.0`, so it's accessible from other devices on your local network via your machine's IP address.

## ⚡ First Time Setup

1. Open the application in your browser
2. Create a master password (minimum 6 characters)
3. This password encrypts all sensitive data — **do not forget it!**

## 📂 Project Structure

```
reminderairdrop/
├── server.js            # Express server + API routes + WebSocket
├── database.js          # SQLite schema, migrations & CRUD operations
├── crypto.js            # Server-side encryption utilities
├── vps-ssh.js           # SSH helper (connect, screen, file manager)
├── package.json
├── .env                 # Environment config (PORT, DB_PATH, SESSION_TIMEOUT)
├── .env.example         # Example environment variables
├── data/                # SQLite database file (auto-created)
│   └── airdrop.db
└── public/
    ├── index.html       # Main SPA shell
    ├── css/
    │   └── style.css    # Dark theme styles
    └── js/
        ├── app.js       # Core SPA routing, auth, session, notifications
        ├── crypto.js    # Client-side AES encryption/decryption
        ├── dashboard.js # Dashboard stats, calendar, activity feed
        ├── projects.js  # Project CRUD & filtering
        ├── accounts.js  # Encrypted account management & import/export
        ├── tasks.js     # Task management & daily reset
        ├── settings.js  # Password change, logs, data management
        └── vps.js       # VPS servers, monitors, terminal, file manager
```

## 🔒 Security Notes

- **Local Only** — All data stored on your machine, no cloud sync
- **Client-Side Encryption** — Credentials encrypted in the browser before being sent to the server
- **AES-256** — Industry-standard encryption for all sensitive data
- **PBKDF2** — Password-based key derivation for master password
- **Session Timeout** — Auto-locks after 30 minutes of inactivity (configurable)
- **Clipboard Clear** — Copied credentials auto-clear after 30 seconds
- **Path Sanitization** — VPS file manager prevents directory traversal attacks

## 🌐 API Endpoints

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/auth/status` | Check if master password is set |
| POST | `/api/auth/setup` | Set master password |
| POST | `/api/auth/login` | Login with master password |
| GET | `/api/auth/validate` | Validate current session |
| POST | `/api/auth/change-password` | Change master password |

### Projects
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/projects` | List all projects |
| GET | `/api/projects/:id` | Get project details |
| POST | `/api/projects` | Create a project |
| PUT | `/api/projects/:id` | Update a project |
| DELETE | `/api/projects/:id` | Delete a project |

### Accounts
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/accounts` | List accounts (optional `?type=` filter) |
| GET | `/api/accounts/:id` | Get account details |
| POST | `/api/accounts` | Create an account |
| PUT | `/api/accounts/:id` | Update an account |
| DELETE | `/api/accounts/:id` | Delete an account |

### Tasks
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/tasks` | List tasks (optional `?project_id=` filter) |
| POST | `/api/tasks` | Create a task |
| PUT | `/api/tasks/:id` | Update a task |
| POST | `/api/tasks/:id/toggle` | Toggle task completion |
| DELETE | `/api/tasks/:id` | Delete a task |
| POST | `/api/tasks/reset-daily` | Reset all daily tasks |

### Activity Log
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/activities` | Get recent activity log |
| DELETE | `/api/activities` | Clear activity log |

### Backup
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/backup/export` | Export all data as JSON |
| POST | `/api/backup/import` | Import data from JSON backup |

### VPS Servers
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/vps/servers` | List VPS servers |
| POST | `/api/vps/servers` | Add a VPS server |
| PUT | `/api/vps/servers/:id` | Update VPS server |
| DELETE | `/api/vps/servers/:id` | Delete VPS server (cascades monitors) |
| POST | `/api/vps/servers/:id/test` | Test SSH connection |
| GET | `/api/vps/servers/:id/files` | Browse VPS directory |
| POST | `/api/vps/servers/:id/read-file` | Read file from VPS |
| POST | `/api/vps/servers/:id/write-file` | Write file to VPS |

### VPS Monitors
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/vps/servers/:id/monitors` | List monitors for a VPS |
| POST | `/api/vps/monitors` | Create a monitor |
| PUT | `/api/vps/monitors/:id` | Update a monitor |
| DELETE | `/api/vps/monitors/:id` | Delete a monitor |
| GET | `/api/vps/monitors/:id/status` | Check monitor status (live SSH) |
| GET | `/api/vps/monitors/:id/logs` | Get screen session logs |
| POST | `/api/vps/monitors/:id/flag` | Manually flag monitor status |

### WebSocket
| Path | Description |
|------|-------------|
| `ws://host:port/ws/terminal` | Live terminal stream for screen sessions |

## ⚙️ Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Server port |
| `SESSION_TIMEOUT` | `30` | Session timeout in minutes |
| `DB_PATH` | `./data/airdrop.db` | SQLite database file path |

## 📄 License

MIT
