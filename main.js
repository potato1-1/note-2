const {
  app, BrowserWindow, ipcMain, Menu, Tray, dialog, shell, Notification,
  nativeImage, clipboard, session, nativeTheme,
} = require('electron');
const path = require('path');
const fs = require('fs');
const store = require('./store');

const TERMS_VERSION = '1.0';
const BOOT_DIR = path.join(app.getPath('appData'), 'PotatoNote');
app.setPath('userData', BOOT_DIR);

const ICON_PATH = path.join(__dirname, 'build', 'icon.png');
// Windows cần file .ico nằm thật trên ổ đĩa (ngoài app.asar) để hiện icon taskbar
const ICO_PATH = app.isPackaged
  ? path.join(process.resourcesPath, 'icon.ico')
  : path.join(__dirname, 'build', 'icon.ico');
const INDEX = path.join(__dirname, 'renderer', 'index.html');
const startHidden = process.argv.includes('--hidden');
if (process.platform === 'win32') app.setAppUserModelId('com.potatonote.desktop'); // cần để thông báo Windows hiện đúng tên ứng dụng

let config = null;        // { dataDir, termsVersion, acceptedAt }
let data = null;          // dữ liệu mới nhất
let bootProblem = null;   // 'missing' | 'corrupt' | null
let mainWin = null;
let tray = null;
let quitting = false;
let closeAction = 'ask';  // 'ask' | 'tray' | 'exit'
let trayTipShown = false;
const popouts = new Map(); // khóa -> cửa sổ nổi

// ---------------------------------------------------------------
// Tiện ích
// ---------------------------------------------------------------
function allWindows() {
  return BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed());
}

function broadcast(channel, payload, exceptContents) {
  for (const w of allWindows()) {
    if (exceptContents && w.webContents === exceptContents) continue;
    w.webContents.send(channel, payload);
  }
}

function broadcastPopouts() {
  broadcast('popout:state', Array.from(popouts.keys()));
}

function loadBootState() {
  config = store.readConfig(BOOT_DIR);
  data = null;
  bootProblem = null;
  if (config && config.dataDir) {
    const res = store.loadData(config.dataDir);
    if (res.data) {
      data = res.data;
      store.dailyBackup(config.dataDir);
    } else {
      bootProblem = res.corrupt ? 'corrupt' : 'missing';
    }
  }
}

function applySettings(d) {
  const s = (d && d.settings) || {};
  closeAction = s.closeAction || 'ask';
  if (app.isPackaged) {
    try {
      app.setLoginItemSettings({ openAtLogin: !!s.startWithWindows, args: ['--hidden'] });
    } catch (e) {
      // bỏ qua
    }
  }
}

function hexOverlay(o) {
  return {
    color: (o && o.color) || '#0e0e14',
    symbolColor: (o && o.symbolColor) || '#9a9ab0',
    height: 36,
  };
}

app.on('browser-window-created', (_e, win) => {
  if (process.platform !== 'win32') return;
  win.setAppDetails({ appId: 'com.potatonote.desktop', appIconPath: ICO_PATH, appIconIndex: 0 });
});

function baseWindowOptions(extra) {
  return Object.assign({
    title: 'Potato Note',
    backgroundColor: '#13131a',
    icon: process.platform === 'win32' ? ICO_PATH : ICON_PATH,
    titleBarStyle: 'hidden',
    titleBarOverlay: hexOverlay(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false, // để nhắc nhở vẫn chạy khi cửa sổ bị ẩn
      spellcheck: true,
    },
  }, extra);
}

function lockNavigation(win) {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://')) e.preventDefault();
  });
  // Menu chuột phải: cắt / sao chép / dán, rất cần khi soạn ghi chú
  win.webContents.on('context-menu', (_e, params) => {
    const items = [];
    for (const s of params.dictionarySuggestions || []) {
      items.push({ label: s, click: () => win.webContents.replaceMisspelling(s) });
    }
    if (items.length) items.push({ type: 'separator' });
    if (params.isEditable) {
      items.push({ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' });
    } else if (params.selectionText) {
      items.push({ role: 'copy' });
    }
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win });
  });
}

// ---------------------------------------------------------------
// Cửa sổ chính, khay hệ thống, thoát
// ---------------------------------------------------------------
function createMainWindow() {
  mainWin = new BrowserWindow(baseWindowOptions({
    width: 1180, height: 720, minWidth: 1000, minHeight: 640,
    show: false,
  }));
  lockNavigation(mainWin);
  mainWin.loadFile(INDEX);
  mainWin.once('ready-to-show', () => {
    if (!startHidden) mainWin.show();
    else ensureTray();
  });

  mainWin.on('close', (e) => {
    if (quitting) return;
    e.preventDefault();
    if (closeAction === 'exit') quitApp();
    else if (closeAction === 'tray') hideToTray();
    else mainWin.webContents.send('close:ask'); // hỏi người dùng
  });
  mainWin.on('closed', () => { mainWin = null; });
}

function showMain(page) {
  if (!mainWin || mainWin.isDestroyed()) createMainWindow();
  if (mainWin.isMinimized()) mainWin.restore();
  mainWin.show();
  mainWin.focus();
  if (page) mainWin.webContents.send('nav', { page });
}

function ensureTray() {
  if (tray) return;
  const img = nativeImage.createFromPath(ICON_PATH).resize({ width: 16, height: 16 });
  tray = new Tray(img);
  tray.setToolTip('Potato Note');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Potato Note', click: () => showMain() },
    { label: 'Deadlines', click: () => showMain('deadlines') },
    { type: 'separator' },
    { label: 'Quit', click: () => quitApp() },
  ]));
  tray.on('click', () => showMain());
}

function hideToTray() {
  ensureTray();
  if (mainWin && !mainWin.isDestroyed()) mainWin.hide();
  if (!trayTipShown && Notification.isSupported()) {
    trayTipShown = true;
    new Notification({ title: 'Potato Note is still running', body: 'Reminders keep working in the background. Use the tray icon to open or quit.' }).show();
  }
}

function quitApp() {
  quitting = true;
  app.quit();
}

// ---------------------------------------------------------------
// Cửa sổ nổi (luôn ở trên cùng)
// ---------------------------------------------------------------
const POPOUT_SIZES = {
  note: [440, 580], deadlines: [480, 660], timetable: [1020, 660], exam: [940, 660], resources: [720, 560],
};

function openPopout(view, id) {
  const key = id ? `${view}:${id}` : view;
  const existing = popouts.get(key);
  if (existing && !existing.isDestroyed()) {
    existing.show();
    existing.focus();
    return key;
  }
  const [w, h] = POPOUT_SIZES[view] || [640, 560];
  const win = new BrowserWindow(baseWindowOptions({
    width: w, height: h, minWidth: 360, minHeight: 300, alwaysOnTop: true, show: true,
  }));
  win.setAlwaysOnTop(true, 'floating');
  lockNavigation(win);
  win.loadFile(INDEX, { hash: 'popout=' + encodeURIComponent(key) });
  popouts.set(key, win);
  win.on('closed', () => {
    popouts.delete(key);
    broadcastPopouts();
  });
  broadcastPopouts();
  return key;
}

// ---------------------------------------------------------------
// IPC
// ---------------------------------------------------------------
function senderWindow(event) {
  return BrowserWindow.fromWebContents(event.sender);
}

function registerIpc() {
  ipcMain.handle('boot:get', () => {
    const accepted = !!(config && config.termsVersion === TERMS_VERSION);
    return {
      needsSetup: !data,
      termsAccepted: accepted,
      problem: bootProblem,
      termsVersion: TERMS_VERSION,
      defaultDataDir: path.join(app.getPath('documents'), 'Potato Note'),
      dataDir: config ? config.dataDir : null,
      data,
      popouts: Array.from(popouts.keys()),
      version: app.getVersion(),
      platform: process.platform,
    };
  });

  ipcMain.handle('boot:complete', (_e, payload) => {
    const dir = payload.dir;
    store.ensureDir(dir);
    // Nếu thư mục đã có dữ liệu của Note thì dùng lại, không ghi đè
    const existing = store.loadData(dir);
    data = existing.data || payload.data;
    store.saveData(dir, data);
    config = { dataDir: dir, termsVersion: TERMS_VERSION, acceptedAt: new Date().toISOString() };
    store.writeConfig(BOOT_DIR, config);
    bootProblem = null;
    applySettings(data);
    return { ok: true, data, reused: !!existing.data };
  });

  ipcMain.handle('boot:acceptTerms', () => {
    config = Object.assign({}, config, { termsVersion: TERMS_VERSION, acceptedAt: new Date().toISOString() });
    store.writeConfig(BOOT_DIR, config);
    return true;
  });

  ipcMain.handle('data:save', (e, next) => {
    if (!config) return false; // chưa thiết lập xong thì chưa có nơi để lưu
    data = next;
    store.saveData(config.dataDir, data);
    applySettings(data);
    broadcast('data:changed', data, e.sender);
    return true;
  });
  ipcMain.on('data:saveSync', (e, next) => {
    try {
      if (!config) { e.returnValue = false; return; }
      data = next;
      store.saveData(config.dataDir, data);
      broadcast('data:changed', data, e.sender);
    } catch (err) {
      // bỏ qua
    }
    e.returnValue = true;
  });

  ipcMain.handle('dialog:folder', async (e) => {
    const res = await dialog.showOpenDialog(senderWindow(e) || undefined, {
      title: 'Choose a folder',
      properties: ['openDirectory', 'createDirectory'],
    });
    return res.canceled ? null : res.filePaths[0];
  });

  ipcMain.handle('data:move', (_e, newDir) => {
    try {
      const res = store.moveData(config.dataDir, newDir);
      if (res.ok) {
        config = Object.assign({}, config, { dataDir: newDir });
        store.writeConfig(BOOT_DIR, config);
        store.saveData(newDir, data);
      }
      return res;
    } catch (err) {
      return { ok: false, error: String(err.message || err) };
    }
  });

  ipcMain.handle('data:openFolder', () => (config ? shell.openPath(config.dataDir) : ''));

  ipcMain.handle('backup:export', async (e, current) => {
    const stamp = new Date().toISOString().slice(0, 10);
    const res = await dialog.showSaveDialog(senderWindow(e) || undefined, {
      title: 'Export backup',
      defaultPath: path.join(app.getPath('documents'), `Potato-Note-backup-${stamp}.json`),
      filters: [{ name: 'Potato Note backup', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    const payload = { app: 'Potato Note', exportedAt: new Date().toISOString(), data: current };
    fs.writeFileSync(res.filePath, JSON.stringify(payload, null, 2), 'utf8');
    return { ok: true, path: res.filePath };
  });

  ipcMain.handle('backup:import', async (e) => {
    const res = await dialog.showOpenDialog(senderWindow(e) || undefined, {
      title: 'Import backup',
      properties: ['openFile'],
      filters: [{ name: 'Potato Note backup', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePaths[0]) return { ok: false, canceled: true };
    try {
      const obj = JSON.parse(fs.readFileSync(res.filePaths[0], 'utf8'));
      const check = store.validateBackup(obj);
      if (!check.ok) return check;
      return { ok: true, data: obj.data, path: res.filePaths[0] };
    } catch (err) {
      return { ok: false, error: 'This file could not be read.' };
    }
  });

  ipcMain.handle('file:pick', async (e, opts) => {
    const res = await dialog.showOpenDialog(senderWindow(e) || undefined, {
      title: opts && opts.directory ? 'Choose a folder' : 'Choose files',
      properties: opts && opts.directory ? ['openDirectory'] : ['openFile', 'multiSelections'],
    });
    return res.canceled ? [] : res.filePaths;
  });

  ipcMain.handle('shell:open', async (_e, target) => {
    const t = String(target || '');
    if (/^(https?:|mailto:)/i.test(t)) {
      await shell.openExternal(t);
      return '';
    }
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) return 'Unsupported link type';
    return shell.openPath(t); // trả về chuỗi rỗng nếu thành công
  });

  ipcMain.handle('notify', (_e, n) => {
    if (!Notification.isSupported()) return false;
    const note = new Notification({ title: n.title || 'Potato Note', body: n.body || '', icon: ICON_PATH });
    note.on('click', () => showMain(n.page));
    note.show();
    return true;
  });

  ipcMain.handle('clipboard:write', (_e, text) => {
    clipboard.writeText(String(text || ''));
    return true;
  });

  ipcMain.handle('png:save', async (e, payload) => {
    const res = await dialog.showSaveDialog(senderWindow(e) || undefined, {
      title: 'Save QR code',
      defaultPath: path.join(app.getPath('pictures'), (payload.name || 'qr') + '.png'),
      filters: [{ name: 'PNG image', extensions: ['png'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false };
    const b64 = String(payload.dataUrl).replace(/^data:image\/png;base64,/, '');
    fs.writeFileSync(res.filePath, Buffer.from(b64, 'base64'));
    return { ok: true, path: res.filePath };
  });

  ipcMain.handle('file:saveText', async (e, payload) => {
    const ext = payload.ext === 'md' ? 'md' : 'txt';
    const res = await dialog.showSaveDialog(senderWindow(e) || undefined, {
      title: 'Export note',
      defaultPath: path.join(app.getPath('documents'), `${payload.name || 'note'}.${ext}`),
      filters: [{ name: ext === 'md' ? 'Markdown' : 'Text', extensions: [ext] }],
    });
    if (res.canceled || !res.filePath) return { ok: false };
    fs.writeFileSync(res.filePath, String(payload.content || ''), 'utf8');
    return { ok: true, path: res.filePath };
  });

  ipcMain.on('close:choice', (_e, choice) => {
    if (choice && choice.action === 'exit') quitApp();
    else if (choice && choice.action === 'tray') hideToTray();
  });

  ipcMain.handle('popout:open', (_e, req) => openPopout(req.view, req.id));
  ipcMain.handle('popout:pin', (e, pinned) => {
    const w = senderWindow(e);
    if (w) w.setAlwaysOnTop(!!pinned, 'floating');
    return !!pinned;
  });
  ipcMain.handle('popout:close', (e) => {
    const w = senderWindow(e);
    if (w && w !== mainWin) w.close();
    return true;
  });
  ipcMain.handle('window:focusMain', (_e, page) => {
    showMain(page);
    return true;
  });
  ipcMain.handle('window:titleBar', (e, o) => {
    const w = senderWindow(e);
    try {
      if (w && w.setTitleBarOverlay) w.setTitleBarOverlay(hexOverlay(o));
    } catch (err) {
      // bỏ qua
    }
    return true;
  });
  ipcMain.handle('app:testReminder', () => true);
}

// ---------------------------------------------------------------
// Khởi động
// ---------------------------------------------------------------
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => showMain());

  app.whenReady().then(() => {
    nativeTheme.themeSource = 'system';
    Menu.setApplicationMenu(null);
    session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => {
      cb(['media', 'clipboard-sanitized-write', 'clipboard-read'].includes(permission));
    });
    try { session.defaultSession.setSpellCheckerLanguages(['en-US', 'vi']); } catch (e) { /* ngôn ngữ chưa có từ điển thì bỏ qua */ }
    loadBootState();
    if (data) applySettings(data);
    registerIpc();
    createMainWindow();
    app.on('activate', () => showMain());
  });

  app.on('before-quit', () => { quitting = true; });
  // Khi chạy nền, đóng hết cửa sổ vẫn không thoát (khay hệ thống giữ app sống)
  app.on('window-all-closed', () => {
    if (quitting || !tray) app.quit();
  });
}
