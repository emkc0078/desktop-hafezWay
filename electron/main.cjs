const { app, BrowserWindow, shell, ipcMain, dialog, net } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { pipeline } = require('stream/promises');
const { Transform } = require('stream');

const useViteDevServer =
  process.env.NODE_ENV === 'development' && !app.isPackaged;

function getBackupScriptsDir() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'scripts', 'hafezway-backup');
  }
  return path.join(process.cwd(), 'scripts', 'hafezway-backup');
}

ipcMain.handle('admin:get-downloads-path', () => app.getPath('downloads'));

ipcMain.handle('admin:open-downloads-folder', async () => {
  const folderPath = app.getPath('downloads');
  const err = await shell.openPath(folderPath);
  return { ok: !err, error: err || null, path: folderPath };
});

/**
 * Download a remote file into the OS Downloads folder.
 * onProgress({ percent, transferred, total, fileName })
 */
async function downloadUrlToDownloads(targetUrl, fileName, onProgress) {
  const safeName = path.basename(typeof fileName === 'string' ? fileName.trim() : '');
  if (!/^https?:\/\//i.test(targetUrl) || !safeName || safeName.includes('..')) {
    throw new Error('Invalid download request');
  }

  const destPath = path.join(app.getPath('downloads'), safeName);
  const partialPath = `${destPath}.partial`;

  try {
    await new Promise((resolve, reject) => {
      const request = net.request(targetUrl);
      request.on('response', (response) => {
        const status = response.statusCode || 0;
        if (status < 200 || status >= 300) {
          reject(new Error(`Download failed (HTTP ${status})`));
          response.resume();
          return;
        }
        const totalHeader = response.headers['content-length'];
        const total = Number(Array.isArray(totalHeader) ? totalHeader[0] : totalHeader || 0);
        let transferred = 0;
        const progress = new Transform({
          transform(chunk, _enc, callback) {
            transferred += chunk.length;
            const percent = total > 0 ? Math.min(100, (transferred / total) * 100) : 0;
            onProgress?.({ fileName: safeName, percent, transferred, total });
            callback(null, chunk);
          },
        });
        const out = fs.createWriteStream(partialPath);
        pipeline(response, progress, out).then(resolve).catch(reject);
      });
      request.on('error', reject);
      request.end();
    });

    fs.renameSync(partialPath, destPath);
    const size = fs.statSync(destPath).size;
    onProgress?.({ fileName: safeName, percent: 100, transferred: size, total: size });
    return destPath;
  } catch (error) {
    try {
      if (fs.existsSync(partialPath)) fs.unlinkSync(partialPath);
    } catch {
      /* ignore */
    }
    throw error;
  }
}

ipcMain.handle('admin:download-file', async (event, url, fileName) => {
  const targetUrl = typeof url === 'string' ? url.trim() : '';
  try {
    const destPath = await downloadUrlToDownloads(targetUrl, fileName, (progress) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send('admin:file-download-progress', progress);
      }
    });
    return { ok: true, path: destPath };
  } catch (e) {
    return { ok: false, error: e?.message || String(e) };
  }
});

function getLocalBackupsDir() {
  return path.join(app.getPath('downloads'), 'hafezway-backups');
}

ipcMain.handle('admin:get-local-backups-path', () => getLocalBackupsDir());

ipcMain.handle('admin:open-local-backups-folder', async () => {
  const folderPath = getLocalBackupsDir();
  const err = await shell.openPath(folderPath);
  return { ok: !err, error: err || null, path: folderPath };
});

ipcMain.handle('admin:list-local-backups', async () => {
  const dir = getLocalBackupsDir();
  if (!fs.existsSync(dir)) return { dir, mongo: [], images: [] };

  const files = fs.readdirSync(dir);
  const mongo = [];
  const images = [];

  for (const fileName of files) {
    const abs = path.join(dir, fileName);
    let st;
    try {
      st = fs.statSync(abs);
    } catch {
      continue;
    }
    if (!st.isFile()) continue;

    const createdAt = st.birthtime
      ? st.birthtime.toISOString().replace('T', ' ').split('.')[0]
      : '';
    const sizeMB = (st.size / (1024 * 1024)).toFixed(2);

    if (fileName.endsWith('.gz')) {
      mongo.push({ fileName, createdAt, sizeMB });
    } else if (fileName.startsWith('images-backup-') && fileName.endsWith('.zip')) {
      images.push({ fileName, createdAt, sizeMB });
    }
  }

  // ISO date strings sort lexicographically (YYYY-MM-DD ...)
  mongo.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  images.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  return { dir, mongo, images };
});

ipcMain.handle('admin:run-local-mongo-images-pull', async () => {
  const scriptPath = path.join(getBackupScriptsDir(), 'pull-mongo-images-daily.sh');
  if (!fs.existsSync(scriptPath)) {
    return { ok: false, error: `Script not found: ${scriptPath}` };
  }

  // Lazy-load so it doesn't affect bundling in dev.
  const { execFile } = await import('node:child_process');
  return await new Promise((resolve) => {
    execFile('bash', [scriptPath], { windowsHide: true }, (error, stdout, stderr) => {
      if (error) {
        resolve({ ok: false, error: stderr || error.message || 'Pull failed', stdout, stderr });
        return;
      }
      resolve({ ok: true, stdout, stderr });
    });
  });
});

// ---------- Local listening HTTP ports (API picker) ----------

const NON_HTTP_PORTS = new Set([
  22, 25, 53, 110, 143, 445, 465, 587, 993, 995, 1433, 1521, 3306, 5432, 5672, 6379, 9200, 9300,
  11211, 27017, 27018, 27019,
]);

function probeLocalHttpPort(port, timeoutMs = 350) {
  const tryUrl = (url) =>
    new Promise((resolve) => {
      let settled = false;
      let req;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try {
          req.abort();
        } catch {
          /* ignore */
        }
        resolve(ok);
      };
      const timer = setTimeout(() => finish(false), timeoutMs);
      try {
        req = net.request({
          method: 'GET',
          url,
          redirect: 'manual',
        });
      } catch {
        finish(false);
        return;
      }
      req.on('response', (response) => {
        response.resume();
        finish(true);
      });
      req.on('error', () => finish(false));
      req.end();
    });

  return tryUrl(`http://127.0.0.1:${port}/api`).then((ok) =>
    ok ? true : tryUrl(`http://127.0.0.1:${port}/`),
  );
}

async function listListeningLocalPorts() {
  const { execFile } = await import('node:child_process');
  const ports = new Set();

  const addPort = (raw) => {
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1 || n > 65535) return;
    if (NON_HTTP_PORTS.has(n)) return;
    ports.add(n);
  };

  const run = (cmd, args) =>
    new Promise((resolve) => {
      execFile(cmd, args, { windowsHide: true, maxBuffer: 2 * 1024 * 1024 }, (error, stdout) => {
        resolve(error ? '' : String(stdout || ''));
      });
    });

  if (process.platform === 'win32') {
    const stdout = await run('netstat', ['-ano', '-p', 'tcp']);
    for (const line of stdout.split(/\r?\n/)) {
      if (!/LISTEN/i.test(line)) continue;
      const m = line.match(/^\s*TCP\s+(\S+):(\d+)\s+/i);
      if (!m) continue;
      const host = m[1].toLowerCase();
      if (
        host === '127.0.0.1' ||
        host === '0.0.0.0' ||
        host === '[::]' ||
        host === '[::1]' ||
        host === '*'
      ) {
        addPort(m[2]);
      }
    }
  } else {
    const stdout = await run('lsof', ['-nP', '-iTCP', '-sTCP:LISTEN']);
    for (const line of stdout.split(/\n/)) {
      const m = line.match(/TCP\s+(\S+):(\d+)\s+\(LISTEN\)/i);
      if (!m) continue;
      const host = m[1].replace(/^\[|\]$/g, '').toLowerCase();
      if (
        host === '127.0.0.1' ||
        host === '0.0.0.0' ||
        host === '*' ||
        host === '::' ||
        host === '::1' ||
        host === 'localhost'
      ) {
        addPort(m[2]);
      }
    }
  }

  // Always consider common API/dev ports even if lsof parsing missed them.
  for (let p = 3000; p <= 3020; p += 1) ports.add(p);
  for (const p of [4000, 5000, 5173, 8000, 8080, 8081, 8888, 9000]) {
    ports.add(p);
  }

  const candidates = [...ports].sort((a, b) => a - b);
  const httpPorts = [];
  const concurrency = 8;
  for (let i = 0; i < candidates.length; i += concurrency) {
    const batch = candidates.slice(i, i + concurrency);
    const results = await Promise.all(batch.map(async (port) => ((await probeLocalHttpPort(port)) ? port : null)));
    for (const port of results) {
      if (port != null) httpPorts.push(port);
    }
  }

  return httpPorts;
}

ipcMain.handle('admin:list-local-http-ports', async () => {
  try {
    const ports = await listListeningLocalPorts();
    return {
      ok: true,
      ports,
      urls: ports.map((port) => `http://localhost:${port}`),
    };
  } catch (error) {
    return {
      ok: false,
      ports: [],
      urls: [],
      error: error instanceof Error ? error.message : String(error),
    };
  }
});

// ---------- Restore-from-backup support ----------

function configsArchiveSearchDirs() {
  const dirs = [
    path.join(process.cwd(), 'backups', 'hafezway-server'),
    path.join(app.getPath('downloads'), 'hafezway-backups'),
    path.join(app.getPath('downloads'), 'hafezway-server'),
  ];
  return dirs.filter((d) => {
    try {
      return fs.statSync(d).isDirectory();
    } catch {
      return false;
    }
  });
}

ipcMain.handle('admin:list-local-configs-archives', () => {
  const dirs = configsArchiveSearchDirs();
  const out = [];
  for (const dir of dirs) {
    let entries = [];
    try {
      entries = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const name of entries) {
      // Match the names produced by server-backup.sh: configs_YYYY-MM-DD.tar.gz
      // Also accept the broader "configs*.tar.gz" pattern in case of renames.
      if (!/^configs.*\.tar\.gz$/i.test(name)) continue;
      const abs = path.join(dir, name);
      let st;
      try {
        st = fs.statSync(abs);
      } catch {
        continue;
      }
      if (!st.isFile()) continue;
      out.push({
        path: abs,
        fileName: name,
        dir,
        sizeMB: (st.size / (1024 * 1024)).toFixed(2),
        mtime: st.mtime.toISOString().replace('T', ' ').split('.')[0],
        mtimeMs: st.mtimeMs,
      });
    }
  }
  out.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return { dirs, archives: out };
});

ipcMain.handle('admin:pick-configs-archive', async () => {
  const candidates = configsArchiveSearchDirs();
  const defaultPath = candidates[0] || app.getPath('downloads');
  const result = await dialog.showOpenDialog({
    title: 'Select a backup archive (configs_*.tar.gz)',
    defaultPath,
    properties: ['openFile'],
    filters: [
      { name: 'Backup archive', extensions: ['tar.gz', 'tgz'] },
      { name: 'All files', extensions: ['*'] },
    ],
  });
  if (result.canceled || !result.filePaths.length) {
    return { ok: false, canceled: true };
  }
  const filePath = result.filePaths[0];
  let sizeMB = '';
  try {
    sizeMB = (fs.statSync(filePath).size / (1024 * 1024)).toFixed(2);
  } catch {
    // ignore
  }
  return {
    ok: true,
    canceled: false,
    path: filePath,
    fileName: path.basename(filePath),
    sizeMB,
  };
});

const SAFE_SERVER_RE = /^[A-Za-z0-9._-]+@[A-Za-z0-9._-]+$/;
const SAFE_OWNER_RE = /^[A-Za-z0-9._-]+$/;
const VALID_ONLY = new Set(['all', 'env', 'nginx']);

ipcMain.handle('admin:run-restore-on-server', async (_evt, rawOpts) => {
  const opts = rawOpts && typeof rawOpts === 'object' ? rawOpts : {};
  const archivePath = typeof opts.archivePath === 'string' ? opts.archivePath : '';
  const server = typeof opts.server === 'string' ? opts.server.trim() : '';
  const only = typeof opts.only === 'string' ? opts.only : 'all';
  const dryRun = opts.dryRun === true;
  const noReload = opts.noReload === true;
  const envOwner = typeof opts.envOwner === 'string' ? opts.envOwner.trim() : '';

  if (!archivePath || !fs.existsSync(archivePath)) {
    return { ok: false, error: `Archive not found: ${archivePath}` };
  }
  if (!SAFE_SERVER_RE.test(server)) {
    return { ok: false, error: `Invalid server target. Expected user@host (got: "${server}")` };
  }
  if (!VALID_ONLY.has(only)) {
    return { ok: false, error: `Invalid "only" value: ${only}` };
  }
  if (envOwner && !SAFE_OWNER_RE.test(envOwner)) {
    return { ok: false, error: `Invalid env owner: ${envOwner}` };
  }

  const scriptPath = path.join(getBackupScriptsDir(), 'restore-on-server.sh');
  if (!fs.existsSync(scriptPath)) {
    return { ok: false, error: `Restore script not found at ${scriptPath}` };
  }
  let scriptBuffer;
  try {
    scriptBuffer = fs.readFileSync(scriptPath);
  } catch (e) {
    return { ok: false, error: `Could not read script: ${e.message || e}` };
  }

  const { execFile, spawn } = await import('node:child_process');

  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const remoteInbox = `/tmp/hafezway_restore_inbox_${ts}.tar.gz`;

  const scpResult = await new Promise((resolve) => {
    execFile(
      'scp',
      ['-q', archivePath, `${server}:${remoteInbox}`],
      { windowsHide: true },
      (error, stdout, stderr) => {
        if (error) {
          resolve({ ok: false, stdout, stderr, error: stderr || error.message || 'scp failed' });
        } else {
          resolve({ ok: true, stdout, stderr });
        }
      },
    );
  });

  if (!scpResult.ok) {
    return {
      ok: false,
      step: 'scp',
      error: `Upload failed: ${scpResult.error}`,
      stdout: scpResult.stdout || '',
      stderr: scpResult.stderr || '',
    };
  }

  const envParts = [
    `ONLY=${only}`,
    `DRY_RUN=${dryRun ? 1 : 0}`,
    `NO_RELOAD=${noReload ? 1 : 0}`,
  ];
  if (envOwner) envParts.push(`ENV_OWNER=${envOwner}`);

  // Wrap so we always clean the uploaded file, even on failure. The script's
  // exit code is preserved via $? before rm runs.
  const remoteCommand =
    `${envParts.join(' ')} bash -s -- ${remoteInbox}; ` +
    `__rc=$?; rm -f ${remoteInbox} || true; exit $__rc`;

  const sshResult = await new Promise((resolve) => {
    const child = spawn('ssh', [server, remoteCommand], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => {
      stdout += d.toString('utf8');
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString('utf8');
    });
    child.on('error', (err) => {
      resolve({
        ok: false,
        exitCode: null,
        stdout,
        stderr,
        error: err.message || 'ssh failed',
      });
    });
    child.on('close', (code) => {
      resolve({
        ok: code === 0,
        exitCode: code,
        stdout,
        stderr,
        error: code === 0 ? undefined : `Restore exited with code ${code}`,
      });
    });
    try {
      child.stdin.write(scriptBuffer);
      child.stdin.end();
    } catch (e) {
      resolve({
        ok: false,
        exitCode: null,
        stdout,
        stderr,
        error: `Could not pipe script: ${e.message || e}`,
      });
    }
  });

  return {
    ok: sshResult.ok,
    step: sshResult.ok ? 'done' : 'ssh',
    exitCode: sshResult.exitCode,
    stdout: sshResult.stdout,
    stderr: sshResult.stderr,
    error: sshResult.error,
    remoteInbox,
    homeHint: os.homedir(),
  };
});

function createWindow() {
  const iconPath = app.isPackaged
    ? path.join(process.resourcesPath, 'icon.png')
    : path.join(__dirname, '../build/icon.png');
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 900,
    minHeight: 600,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
    title: 'Hafez Way Admin',
    show: false,
  });

  win.once('ready-to-show', () => win.show());

  if (useViteDevServer) {
    win.loadURL('http://localhost:5173');
    win.webContents.openDevTools({ mode: 'detach' });
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  return win;
}

/** @type {import('electron-updater').AppUpdater | null} */
let autoUpdaterInstance = null;
let updaterWired = false;

function getAutoUpdater() {
  if (!autoUpdaterInstance) {
    ({ autoUpdater: autoUpdaterInstance } = require('electron-updater'));
    autoUpdaterInstance.autoDownload = false;
    autoUpdaterInstance.autoInstallOnAppQuit = true;
  }
  return autoUpdaterInstance;
}

function sendToWindows(channel, payload) {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload);
  }
}

function setupAutoUpdater(win) {
  if (!win) return;

  const currentVersion = app.getVersion();

  // Unpackaged `npm run dev`: show a preview banner so the UI is visible immediately.
  // Version here is a placeholder; the renderer downloads the latest mirrored installer from the API.
  if (!app.isPackaged) {
    const pushPreview = () => {
      if (win.isDestroyed()) return;
      win.webContents.send('admin:update-available', {
        version: currentVersion,
        currentVersion,
        simulated: true,
      });
    };
    if (win.webContents.isLoading()) {
      win.webContents.once('did-finish-load', () => setTimeout(pushPreview, 800));
    } else {
      setTimeout(pushPreview, 800);
    }
  }

  if (updaterWired) return;
  updaterWired = true;

  ipcMain.handle('admin:get-app-version', () => app.getVersion());

  ipcMain.handle('admin:check-for-updates', async () => {
    if (!app.isPackaged) {
      sendToWindows('admin:update-available', {
        version: app.getVersion(),
        currentVersion: app.getVersion(),
        simulated: true,
      });
      return { ok: true, simulated: true };
    }
    try {
      const result = await getAutoUpdater().checkForUpdates();
      return { ok: true, updateInfo: result?.updateInfo ?? null };
    } catch (e) {
      const message = e?.message || String(e);
      sendToWindows('admin:update-error', message);
      return { ok: false, error: message };
    }
  });

  const serverInstallerUrl = (version) => {
    const ver = typeof version === 'string' ? version.trim().replace(/^v/i, '') : '';
    const base = process.env.DESKTOP_UPDATES_PUBLIC_BASE || 'https://hafezway.com/api/desktop-updates/files';
    if (!ver) return `${base.replace(/\/$/, '')}/latest.yml`;
    return `${base.replace(/\/$/, '')}/Hafez-Way-Admin-Setup-${ver}.exe`;
  };

  ipcMain.handle('admin:download-update', async (_event, version) => {
    const ver = typeof version === 'string' ? version.trim().replace(/^v/i, '') : '';
    const url = serverInstallerUrl(ver);
    const fileName = ver ? `Hafez-Way-Admin-Setup-${ver}.exe` : 'Hafez-Way-Admin-Setup.exe';
    try {
      const destPath = await downloadUrlToDownloads(url, fileName, (progress) => {
        sendToWindows('admin:update-download-progress', {
          percent: progress.percent,
          transferred: progress.transferred,
          total: progress.total,
          bytesPerSecond: 0,
        });
        sendToWindows('admin:file-download-progress', progress);
      });
      sendToWindows('admin:update-downloaded', {
        version: ver || 'latest',
        currentVersion: app.getVersion(),
        simulated: !app.isPackaged,
        openedExternally: true,
      });
      return { ok: true, opened: true, url, path: destPath };
    } catch (e) {
      const message = e?.message || String(e);
      sendToWindows('admin:update-error', message);
      return { ok: false, error: message };
    }
  });

  ipcMain.handle('admin:install-update', () => {
    if (!app.isPackaged) return { ok: true, simulated: true };
    getAutoUpdater().quitAndInstall(false, true);
    return { ok: true };
  });

  ipcMain.handle('admin:launch-installer-and-quit', async (_event, installerPath) => {
    const filePath = typeof installerPath === 'string' ? installerPath.trim() : '';
    if (!filePath || !fs.existsSync(filePath)) {
      return { ok: false, error: 'Installer file not found' };
    }
    try {
      await shell.openPath(filePath);
      setTimeout(() => {
        app.quit();
      }, 800);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e?.message || String(e) };
    }
  });

  ipcMain.handle('admin:open-latest-release-page', async (_event, version) => {
    const url = serverInstallerUrl(version);
    await shell.openExternal(url);
    return { ok: true, url };
  });

  ipcMain.handle('admin:open-external-url', async (_event, url) => {
    const target = typeof url === 'string' ? url.trim() : '';
    if (!/^https?:\/\//i.test(target)) {
      return { ok: false, error: 'Invalid URL' };
    }
    await shell.openExternal(target);
    return { ok: true, url: target };
  });

  if (!app.isPackaged) return;

  const updater = getAutoUpdater();
  // Installers are mirrored on hafezway.com; GitHub remains the publish source.
  try {
    updater.setFeedURL({
      provider: 'generic',
      url: process.env.DESKTOP_UPDATES_PUBLIC_BASE || 'https://hafezway.com/api/desktop-updates/files',
    });
  } catch {
    /* keep default provider if setFeedURL is unavailable */
  }
  updater.on('update-available', (info) => {
    sendToWindows('admin:update-available', {
      version: info.version,
      currentVersion: app.getVersion(),
      releaseNotes: typeof info.releaseNotes === 'string' ? info.releaseNotes : undefined,
    });
  });
  updater.on('download-progress', (progress) => {
    sendToWindows('admin:update-download-progress', {
      percent: progress.percent,
      transferred: progress.transferred,
      total: progress.total,
      bytesPerSecond: progress.bytesPerSecond,
    });
  });
  updater.on('update-downloaded', (info) => {
    sendToWindows('admin:update-downloaded', {
      version: info.version,
      currentVersion: app.getVersion(),
    });
  });
  updater.on('error', (err) => {
    sendToWindows('admin:update-error', err?.message || String(err));
  });

  setTimeout(() => {
    updater.checkForUpdates().catch((err) => {
      sendToWindows('admin:update-error', err?.message || String(err));
    });
  }, 4000);
}

app.whenReady().then(() => {
  const win = createWindow();
  setupAutoUpdater(win);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    const win = createWindow();
    setupAutoUpdater(win);
  }
});
