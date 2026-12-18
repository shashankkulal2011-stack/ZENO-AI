// ZENO desktop shell: background service + system tray + floating task window + hidden microphone listener (wake phrase / double clap).
const { app, BrowserWindow, shell, dialog, session, Tray, Menu, nativeImage, ipcMain, screen, Notification } = require('electron');
const { spawn } = require('child_process'); const http = require('http'); const path = require('path'); const fs = require('fs');
const PORT = 3000, URL_ = `http://localhost:${PORT}`, root = path.join(__dirname, '..'), PRELOAD = path.join(__dirname, 'preload.js');
app.setName('ZENO AI');
app.setAppUserModelId('com.zeno.app');
const ICON = path.join(root, 'assets', 'zeno.ico');
let server = null, win = null, taskWin = null, listener = null, indicator = null, tray = null, quitting = false, tail = '', restarts = 0;
let cfg = { wake: false, clap: false, sleeping: false, autostart: false, closeToTray: true, sens: 5, gap: 700 };
let mic = { active: false, what: '' };
const startedHidden = process.argv.includes('--hidden');
const tokenFile = () => path.join(app.getPath("userData"), "data", "access-token");
const envv = k => { if (k === "ZENO_ACCESS_TOKEN") { try { const t = fs.readFileSync(tokenFile(), "utf8").trim(); if (t) return t; } catch {} } try { const x = fs.readFileSync(path.join(root, ".env.local"), "utf8").match(new RegExp("^" + k + "=(.+)$", "m")); return x ? x[1].trim() : ""; } catch { return ""; } };
const ping = () => new Promise(r => http.get(URL_, res => { res.resume(); r(true); }).on('error', () => r(false)));
async function waitReady(ms) { const end = Date.now() + ms; while (Date.now() < end) { if (await ping()) return true; if (server && server.exitCode !== null) return false; await new Promise(r => setTimeout(r, 500)); } return false; }
function stopServer() { quitting = true; if (server && server.exitCode === null) { try { spawn('taskkill', ['/pid', String(server.pid), '/T', '/F']); } catch { server.kill(); } } }
const rememberMeOn = () => { try { return fs.existsSync(path.join(app.getPath('userData'), 'data', 'remember-me')); } catch { return false; } };

// The access token comes from .env.local, or (if you typed it in) from the main window's session. Nothing is stored anywhere new.
async function getToken() {
  const e = envv('ZENO_ACCESS_TOKEN'); if (e) return e;
  try { if (win && !win.isDestroyed()) return (await win.webContents.executeJavaScript("sessionStorage.getItem('ut')")) || ''; } catch {}
  return '';
}
async function api(pathname, body) {
  const token = await getToken(); if (!token) return null;
  try { const r = await fetch(URL_ + pathname, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); return r.ok ? r.json() : null; } catch { return null; }
}
async function saveSetting(k, v) { await api('/api/settings', { set: { [k]: v } }); await reloadSettings(); }

function startServer() {
  server = spawn(process.execPath, [path.join(root, 'node_modules/next/dist/bin/next'), 'start', '-p', String(PORT)], { cwd: root, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  const keep = d => { tail = (tail + d).slice(-1500); process.stdout.write(d); }; server.stdout.on('data', keep); server.stderr.on('data', keep);
  server.on('exit', c => {   // crash recovery: restart up to 3 times before giving up
    if (quitting) return;
    if (restarts < 3) { restarts++; setTimeout(startServer, 1500); return; }
    dialog.showErrorBox('ZENO server stopped', `Exit code ${c}.\n\n${tail.slice(-700)}`); quitting = true; app.quit();
  });
}

// ---------- windows ----------
function showMain() { if (!win || win.isDestroyed()) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
function placeTask() { const wa = screen.getPrimaryDisplay().workArea; const [w, h] = taskWin.getSize(); taskWin.setPosition(wa.x + wa.width - w - 16, wa.y + wa.height - h - 16); }
function makeTask() {
  taskWin = new BrowserWindow({ width: 440, height: 660, minWidth: 360, minHeight: 420, frame: false, alwaysOnTop: true, skipTaskbar: true, show: false, resizable: true, backgroundColor: '#060912', icon: ICON,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: PRELOAD } });
  taskWin.loadURL(URL_ + '/task'); taskWin.on('close', e => { if (!quitting) { e.preventDefault(); taskWin.hide(); } });
  taskWin.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  placeTask();
}
function showTask(prompt) { if (!taskWin || taskWin.isDestroyed()) makeTask(); placeTask(); taskWin.show(); taskWin.focus(); taskWin.webContents.send('task:wake'); if (prompt) setTimeout(() => taskWin.webContents.send('task:prompt', prompt), 400); refreshTray(); }
function hideTask() { if (taskWin && !taskWin.isDestroyed()) taskWin.hide(); refreshTray(); }
const taskVisible = () => !!taskWin && !taskWin.isDestroyed() && taskWin.isVisible();

// Small always-on-top pill shown whenever the microphone is in use by wake/clap listening.
function setIndicator(on, text) {
  if (!on) { if (indicator && !indicator.isDestroyed()) indicator.destroy(); indicator = null; return; }
  if (!indicator || indicator.isDestroyed()) {
    const wa = screen.getPrimaryDisplay().workArea;
    indicator = new BrowserWindow({ width: 210, height: 26, x: wa.x + wa.width - 226, y: wa.y + 6, frame: false, alwaysOnTop: true, skipTaskbar: true, focusable: false, resizable: false, transparent: true, hasShadow: false, webPreferences: { sandbox: true, contextIsolation: true } });
    indicator.setIgnoreMouseEvents(true); indicator.setAlwaysOnTop(true, 'screen-saver');
  }
  const html = `<body style="margin:0;font:11px Segoe UI,sans-serif;color:#fff;display:flex;align-items:center;height:26px;background:rgba(20,6,6,.88);border:1px solid #ff5a4d;border-radius:13px;padding:0 10px;letter-spacing:.06em"><span style="width:8px;height:8px;border-radius:50%;background:#ff3b30;margin-right:8px;box-shadow:0 0 8px #ff3b30"></span>MIC LIVE · ${text}</body>`;
  indicator.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html)); indicator.showInactive();
}

// ---------- microphone listener (hidden window). Exists ONLY while wake-word or clap detection is enabled; destroyed otherwise so the mic is released ----------
function wantListener() { return (cfg.wake && !cfg.sleeping) || cfg.clap; }
function syncListener() {
  if (!wantListener()) { if (listener && !listener.isDestroyed()) { listener.destroy(); } listener = null; mic = { active: false, what: '' }; setIndicator(false); refreshTray(); return; }
  if (!listener || listener.isDestroyed()) {
    listener = new BrowserWindow({ show: false, width: 300, height: 200, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: PRELOAD, backgroundThrottling: false } });
    listener.loadURL(URL_ + '/listener'); listener.webContents.on('did-finish-load', pushListenerCfg);
    listener.webContents.on('render-process-gone', () => { listener = null; setTimeout(syncListener, 3000); });   // recover after a crash
  } else pushListenerCfg();
}
function pushListenerCfg() { if (listener && !listener.isDestroyed()) listener.webContents.send('listener:config', { wake: cfg.wake && !cfg.sleeping, clap: cfg.clap, sens: cfg.sens, gap: cfg.gap }); }

async function reloadSettings() {
  const s = await api('/api/settings'); if (!s) return; const p = s.plain || {};
  cfg = { wake: p.ZENO_WAKE_WORD === '1', clap: p.ZENO_CLAP === '1', sleeping: p.ZENO_WAKE_SLEEP === '1', autostart: p.ZENO_AUTOSTART === '1', closeToTray: p.ZENO_CLOSE_TO_TRAY !== '0', sens: +p.ZENO_CLAP_SENS || 5, gap: +p.ZENO_CLAP_GAP || 700 };
  app.setLoginItemSettings({ openAtLogin: cfg.autostart, path: process.execPath, args: [app.getAppPath(), '--hidden'] });
  syncListener(); refreshTray();
}

// ---------- tray ----------
function refreshTray() {
  if (!tray) return;
  tray.setToolTip(mic.active ? `ZENO — 🎤 microphone ACTIVE (${mic.what})` : 'ZENO — running in background (microphone off)');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open ZENO', click: showMain }, { label: taskVisible() ? 'Hide task window' : 'Show task window', click: () => taskVisible() ? hideTask() : showTask() }, { type: 'separator' },
    { label: mic.active ? `● Microphone ACTIVE (${mic.what})` : '○ Microphone OFF', enabled: false },
    { label: cfg.sleeping ? 'Wake word: SLEEPING — click to resume' : 'Wake word ("Hi ZENO")', type: cfg.sleeping ? 'normal' : 'checkbox', checked: cfg.wake && !cfg.sleeping, click: () => cfg.sleeping ? (saveSetting('ZENO_WAKE_SLEEP', '0')) : saveSetting('ZENO_WAKE_WORD', cfg.wake ? '0' : '1') },
    { label: 'Double-clap detection', type: 'checkbox', checked: cfg.clap, click: () => saveSetting('ZENO_CLAP', cfg.clap ? '0' : '1') },
    { label: 'Start with Windows', type: 'checkbox', checked: cfg.autostart, click: () => saveSetting('ZENO_AUTOSTART', cfg.autostart ? '0' : '1') },
    { type: 'separator' }, { label: 'Exit ZENO', click: () => { quitting = true; app.quit(); } },
  ]));
}

// ---------- IPC ----------
ipcMain.handle('get-token', () => getToken());
ipcMain.on('mic:state', (_e, s) => { mic = { active: !!s.active, what: s.what || '' }; setIndicator(mic.active, mic.what); refreshTray(); });
ipcMain.on('clap', () => { taskVisible() ? hideTask() : showTask(); });                          // double clap: open if closed, close if open
ipcMain.on('task:hide', hideTask); ipcMain.on('task:expand', () => { hideTask(); showMain(); }); ipcMain.on('settings-changed', reloadSettings);
ipcMain.on('cmd', async (_e, { cmd, rest }) => {
  const bc = ch => BrowserWindow.getAllWindows().forEach(w => { if (!w.isDestroyed() && w !== listener && w !== indicator) w.webContents.send(ch); });
  if (cmd === 'wake') showTask(rest || ''); else if (cmd === 'open') showTask(); else if (cmd === 'hide') hideTask(); else if (cmd === 'stop') bc('task:stop');
  else if (cmd === 'read') { showTask(); setTimeout(() => taskWin && taskWin.webContents.send('task:read'), 500); }
  else if (cmd === 'sleep') { await saveSetting('ZENO_WAKE_SLEEP', '1'); new Notification({ title: 'ZENO', body: 'Wake-word listening is OFF. Resume it from the tray icon.' }).show(); }
});

// ---------- startup ----------
if (!app.requestSingleInstanceLock()) { app.quit(); } else {
  app.on('second-instance', showMain);
  app.whenReady().then(async () => {
    process.env.ZENO_DATA_DIR = path.join(app.getPath('userData'), 'data');
    process.env.PLAYWRIGHT_BROWSERS_PATH = app.isPackaged ? path.join(process.resourcesPath, 'playwright-browsers') : '0';
    fs.mkdirSync(process.env.ZENO_DATA_DIR, { recursive: true });
    process.env.ZENO_ACCESS_TOKEN = envv("ZENO_ACCESS_TOKEN");
    if (!(await ping())) {
      if (!fs.existsSync(path.join(root, '.next', 'BUILD_ID'))) { dialog.showErrorBox('ZENO is not built yet', 'Close this and start ZENO with Zeno.bat (it builds the app the first time).'); return app.quit(); }
      startServer();
      if (!(await waitReady(120000))) { dialog.showErrorBox('ZENO could not start', `The server did not become ready.\nIf port ${PORT} is used by another program, close it and try again.\n\n${tail.slice(-700)}`); stopServer(); return app.quit(); }
    }
    // Microphone permission only for ZENO's own pages.
    session.defaultSession.setPermissionRequestHandler((wc, perm, cb, d) => cb(perm === 'media' && String(d.requestingUrl).startsWith(URL_)));
    session.defaultSession.setPermissionCheckHandler((wc, perm, origin) => perm === 'media' && String(origin).startsWith(URL_));
    const token = envv('ZENO_ACCESS_TOKEN');
    win = new BrowserWindow({ width: 1280, height: 820, minWidth: 900, minHeight: 600, backgroundColor: '#060912', title: 'ZENO', icon: ICON, autoHideMenuBar: true, show: !startedHidden,
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: PRELOAD } });
    const ext = u => { if (/^https:\/\//.test(u)) shell.openExternal(u); };
    win.webContents.setWindowOpenHandler(({ url }) => { ext(url); return { action: 'deny' }; });
    win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(URL_)) { e.preventDefault(); ext(url); } });
    win.webContents.on('render-process-gone', () => setTimeout(() => { try { win.reload(); } catch {} }, 1000));         // recover from renderer crashes
    win.webContents.on('did-fail-load', () => setTimeout(() => { try { win.loadURL(URL_); } catch {} }, 2000));
    try { win.setAppDetails({ appId: 'com.zeno.app', appIconPath: ICON, appIconIndex: 0, relaunchCommand: `"${process.execPath}" "${root}"`, relaunchDisplayName: 'ZENO' }); } catch {}
    let told = false;
    win.on('close', e => { if (!quitting && cfg.closeToTray) { e.preventDefault(); win.hide(); if (!told) { told = true; new Notification({ title: 'ZENO is still running', body: 'It stays in the system tray. Use the tray icon to open or exit.' }).show(); } } });
    win.on('closed', () => { win = null; if (!quitting) { quitting = true; stopServer(); app.quit(); } });
    win.loadURL(rememberMeOn() && token ? `${URL_}#auto=${encodeURIComponent(token)}` : URL_);
    tray = new Tray(nativeImage.createFromPath(ICON)); tray.on('double-click', showMain); refreshTray();
    makeTask();
    win.webContents.on('did-finish-load', () => setTimeout(reloadSettings, 1500));
    setInterval(reloadSettings, 60 * 1000);   // picks up Settings changes and a token typed in after startup
    // Heartbeat: autopilot / daily briefing due-check every 10 minutes.
    setInterval(() => { api('/api/autopilot', {}); }, 10 * 60 * 1000);
  });
  app.on('before-quit', () => { quitting = true; stopServer(); });
  app.on('window-all-closed', () => {});   // keep running in the tray
}
