/**
 * VPS SSH Helper Module
 * Handles SSH connections, screen session management, and error detection
 */
const { Client } = require('ssh2');

// Error keywords to detect in terminal output
const ERROR_KEYWORDS = [
    'error', 'Error', 'ERROR',
    'fail', 'Fail', 'FAIL',
    'crash', 'Crash', 'CRASH',
    'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND',
    'timeout', 'Timeout', 'TIMEOUT',
    'rejected', 'Rejected',
    'fatal', 'Fatal', 'FATAL',
    'panic', 'Panic', 'PANIC',
    'exception', 'Exception', 'EXCEPTION',
    'unhandled', 'Unhandled',
    'SIGTERM', 'SIGKILL', 'SIGABRT',
    'killed', 'Killed',
    'OOM', 'out of memory',
    'Permission denied',
    'Module not found',
    'Cannot find module'
];

// Warning keywords
const WARNING_KEYWORDS = [
    'warn', 'Warn', 'WARN', 'WARNING',
    'deprecated', 'Deprecated',
    'retry', 'Retry', 'retrying',
    'reconnect', 'Reconnect'
];

/**
 * Create SSH config from VPS connection data
 */
function buildConfig(vps) {
    return {
        host: vps.host,
        port: vps.port || 22,
        username: vps.username,
        password: vps.password,
        readyTimeout: 10000,
        keepaliveInterval: 5000,
    };
}

/**
 * Execute a command via SSH and return output
 */
function executeCommand(config, command, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
        const conn = new Client();
        let output = '';
        let errorOutput = '';
        let timer;

        timer = setTimeout(() => {
            conn.end();
            reject(new Error('Command timed out'));
        }, timeoutMs);

        conn.on('ready', () => {
            conn.exec(command, (err, stream) => {
                if (err) {
                    clearTimeout(timer);
                    conn.end();
                    return reject(err);
                }

                stream.on('data', (data) => {
                    output += data.toString();
                });

                stream.stderr.on('data', (data) => {
                    errorOutput += data.toString();
                });

                stream.on('close', () => {
                    clearTimeout(timer);
                    conn.end();
                    resolve({ stdout: output, stderr: errorOutput });
                });
            });
        });

        conn.on('error', (err) => {
            clearTimeout(timer);
            reject(err);
        });

        conn.connect(config);
    });
}

/**
 * Test SSH connection to VPS
 */
async function testConnection(vps) {
    const config = buildConfig(vps);
    try {
        const result = await executeCommand(config, 'echo "connected"', 10000);
        return {
            success: true,
            message: 'Connection successful',
            output: result.stdout.trim()
        };
    } catch (err) {
        return {
            success: false,
            message: err.message || 'Connection failed',
            error: err.code || err.message
        };
    }
}

/**
 * Get screen sessions from VPS
 */
async function getScreenSessions(vps) {
    const config = buildConfig(vps);
    try {
        const result = await executeCommand(config, 'screen -ls 2>&1 || true');
        const output = result.stdout;
        const sessions = [];

        // Parse screen -ls output
        const lines = output.split('\n');
        for (const line of lines) {
            // Match PID.name pattern first
            const pidMatch = line.match(/^\s*(\d+)\.(\S+)/);
            if (pidMatch) {
                // Detect state: look for (Detached), (Attached), (Multi) anywhere on line
                let state = 'Unknown';
                const stateMatch = line.match(/\((Detached|Attached|Multi|Dead|Removed)\)/i);
                if (stateMatch) {
                    state = stateMatch[1];
                }

                sessions.push({
                    pid: pidMatch[1],
                    name: pidMatch[2],
                    state
                });
            }
        }

        return { success: true, sessions, raw: output };
    } catch (err) {
        return { success: false, sessions: [], error: err.message };
    }
}

/**
 * Capture current screen output via hardcopy
 */
async function captureScreenOutput(vps, screenName) {
    const config = buildConfig(vps);
    const tmpFile = `/tmp/.screen_capture_${Date.now()}`;

    try {
        // Capture screen content to temp file, then read it
        await executeCommand(config,
            `screen -S "${screenName}" -X hardcopy "${tmpFile}" 2>&1 && cat "${tmpFile}" 2>&1 && rm -f "${tmpFile}" 2>/dev/null`,
            10000
        );

        const result = await executeCommand(config,
            `screen -S "${screenName}" -X hardcopy "${tmpFile}" 2>&1; cat "${tmpFile}" 2>&1; rm -f "${tmpFile}" 2>/dev/null`
        );

        return {
            success: true,
            output: result.stdout,
            errors: detectErrors(result.stdout),
            warnings: detectWarnings(result.stdout)
        };
    } catch (err) {
        return { success: false, output: '', error: err.message };
    }
}

/**
 * Get screen log output — reads recent screen scrollback or log file
 */
async function getScreenLog(vps, screenName, lines = 100) {
    const config = buildConfig(vps);

    try {
        // Try multiple approaches to get log output
        // 1. Try screen hardcopy with scrollback
        const tmpFile = `/tmp/.screen_log_${Date.now()}`;
        const result = await executeCommand(config,
            `screen -S "${screenName}" -X hardcopy -h "${tmpFile}" 2>&1; tail -${lines} "${tmpFile}" 2>&1; rm -f "${tmpFile}" 2>/dev/null`
        );

        let output = result.stdout;

        // If empty, try reading pm2-style log or screenlog
        if (!output.trim()) {
            const fallback = await executeCommand(config,
                `ls /tmp/screenlog.* 2>/dev/null | head -1 | xargs tail -${lines} 2>/dev/null || echo "No screen log found"`
            );
            output = fallback.stdout;
        }

        return {
            success: true,
            output: output,
            lines: output.split('\n').filter(l => l.trim()),
            errors: detectErrors(output),
            warnings: detectWarnings(output)
        };
    } catch (err) {
        return { success: false, output: '', error: err.message };
    }
}


async function checkBotStatus(vps, screenName) {
    const sessionsResult = await getScreenSessions(vps);

    if (!sessionsResult.success) {
        return {
            status: 'unknown',
            message: 'Failed to check: ' + sessionsResult.error,
            sessions: []
        };
    }

    const sessions = sessionsResult.sessions;

    // If no screen name specified, just return all sessions
    if (!screenName) {
        return {
            status: sessions.length > 0 ? 'running' : 'stopped',
            message: sessions.length > 0
                ? `${sessions.length} screen session(s) found`
                : 'No screen sessions running',
            sessions
        };
    }

    // Check if specific screen session exists
    const targetSession = sessions.find(s =>
        s.name.toLowerCase().includes(screenName.toLowerCase())
    );

    if (!targetSession) {
        return {
            status: 'stopped',
            message: `Screen session "${screenName}" not found`,
            sessions
        };
    }

    // Session found and alive → always "running"
    // Capture output and report issues for user review
    const capture = await captureScreenOutput(vps, screenName);

    const result = {
        status: 'running',
        message: `Screen "${screenName}" is active (${targetSession.state})`,
        sessions,
        output: capture.output || ''
    };

    // Attach detected issues for user awareness (NOT auto-error)
    if (capture.success) {
        const errors = capture.errors || [];
        const warnings = capture.warnings || [];
        if (errors.length > 0 || warnings.length > 0) {
            result.detected_issues = {
                errors,
                warnings,
                hint: 'Review logs/terminal to verify. Use Flag button to mark as error if needed.'
            };
            result.message += ` — ${errors.length} issue(s) detected in output, please review`;
        }
    }

    return result;
}

/**
 * Detect error patterns in output
 */
function detectErrors(text) {
    if (!text) return [];
    const lines = text.split('\n');
    const errors = [];

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        for (const keyword of ERROR_KEYWORDS) {
            if (line.includes(keyword)) {
                errors.push({
                    line: i + 1,
                    content: line.trim(),
                    keyword
                });
                break; // Only match first keyword per line
            }
        }
    }

    return errors;
}

/**
 * Detect warning patterns in output
 */
function detectWarnings(text) {
    if (!text) return [];
    const lines = text.split('\n');
    const warnings = [];

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        for (const keyword of WARNING_KEYWORDS) {
            if (line.includes(keyword)) {
                warnings.push({
                    line: i + 1,
                    content: line.trim(),
                    keyword
                });
                break;
            }
        }
    }

    return warnings;
}

/**
 * Create a live SSH shell stream (for WebSocket terminal)
 */
function createLiveStream(vps, screenName, onData, onClose, onError) {
    const config = buildConfig(vps);
    const conn = new Client();

    conn.on('ready', () => {
        // Attach to screen session
        const cmd = screenName
            ? `screen -r "${screenName}" 2>/dev/null || screen -x "${screenName}" 2>/dev/null || (echo "Screen session '${screenName}' not found. Available sessions:" && screen -ls)`
            : 'screen -ls';

        conn.shell((err, stream) => {
            if (err) {
                onError(err);
                conn.end();
                return;
            }

            stream.on('data', (data) => {
                onData(data.toString());
            });

            stream.stderr.on('data', (data) => {
                onData(data.toString());
            });

            stream.on('close', () => {
                onClose();
                conn.end();
            });

            // Send command to attach to screen
            if (screenName) {
                stream.write(`screen -r "${screenName}" 2>/dev/null || screen -x "${screenName}"\n`);
            } else {
                stream.write('screen -ls\n');
            }
        });
    });

    conn.on('error', (err) => {
        onError(err);
    });

    conn.connect(config);

    // Return connection so caller can end it
    return conn;
}

/**
 * Sanitize file path to prevent traversal attacks
 */
function sanitizePath(filePath) {
    // Remove null bytes and normalize
    const clean = filePath.replace(/\0/g, '').replace(/\/\//g, '/');
    // Must start with /root/ or /home/
    if (!clean.startsWith('/root/') && !clean.startsWith('/home/') && clean !== '/root' && clean !== '/home') {
        throw new Error('Access denied: path must be under /root/ or /home/');
    }
    // Block path traversal
    if (clean.includes('/../') || clean.endsWith('/..')) {
        throw new Error('Access denied: path traversal detected');
    }
    return clean;
}

/**
 * List directory contents on VPS
 */
async function listDirectory(vps, dirPath) {
    const safePath = sanitizePath(dirPath);
    const config = buildConfig(vps);

    // Use find for reliable output (no aliases, no color codes)
    // Output: type:name (d=directory, f=file)
    const cmd = `cd "${safePath}" && find . -maxdepth 1 -mindepth 1 -printf '%y:%f\\n' 2>/dev/null || command ls -1a "${safePath}" 2>/dev/null`;
    const { stdout } = await executeCommand(config, cmd);

    if (!stdout || !stdout.trim()) {
        return { path: safePath, folders: [], files: [] };
    }

    const outputLines = stdout.trim().split('\n').map(l => l.replace(/\r/g, '').trim()).filter(Boolean);
    const folders = [];
    const files = [];

    for (const line of outputLines) {
        if (line.includes(':')) {
            const [type, ...nameParts] = line.split(':');
            const name = nameParts.join(':');
            if (!name || name === '.' || name === '..') continue;
            if (type === 'd') {
                folders.push(name);
            } else {
                files.push(name);
            }
        } else {
            if (line === '.' || line === '..') continue;
            files.push(line);
        }
    }

    return { path: safePath, folders: folders.sort(), files: files.sort() };
}

/**
 * Read file content from VPS
 */
async function readFile(vps, filePath) {
    const safePath = sanitizePath(filePath);
    const config = buildConfig(vps);

    // Check file size first (max 1MB)
    const { stdout: sizeOut } = await executeCommand(config, `stat -c%s "${safePath}" 2>/dev/null || echo "0"`);
    const fileSize = parseInt(sizeOut.trim()) || 0;
    if (fileSize > 1048576) {
        throw new Error('File too large (max 1MB)');
    }

    const { stdout } = await executeCommand(config, `cat "${safePath}" 2>/dev/null || echo "__FILE_READ_ERROR__"`, 30000);

    if (stdout.includes('__FILE_READ_ERROR__')) {
        throw new Error(`Cannot read file: ${safePath}`);
    }

    const lines = stdout.split('\n');
    return { content: stdout, lines: lines.length, size: fileSize };
}

/**
 * Write file content to VPS
 */
async function writeFile(vps, filePath, content) {
    const safePath = sanitizePath(filePath);
    const config = buildConfig(vps);

    // Use printf + base64 to safely write content (avoids heredoc escaping issues)
    const encoded = Buffer.from(content).toString('base64');
    const { stderr } = await executeCommand(config, `echo "${encoded}" | base64 -d > "${safePath}"`, 30000);

    if (stderr && stderr.includes('Permission denied')) {
        throw new Error('Permission denied');
    }

    return { success: true, path: safePath };
}

module.exports = {
    testConnection,
    getScreenSessions,
    captureScreenOutput,
    getScreenLog,
    checkBotStatus,
    detectErrors,
    detectWarnings,
    createLiveStream,
    listDirectory,
    readFile,
    writeFile,
    executeCommand: (vps, command) => executeCommand(buildConfig(vps), command)
};
