// COMPMIR — Windows ilovasi. Saytni o'z oynasida ochadi; sayt yangilansa ilova ham yangilanadi.
const { app, BrowserWindow, shell, Menu, session } = require('electron');
const path = require('path');

const START_URL = 'https://compmiruz-web.github.io/comtech-servis/';
const HOST = 'compmiruz-web.github.io';
const isOurs = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && x.host === HOST; } catch { return false; } };

let win;
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

function create() {
  win = new BrowserWindow({
    width: 1300, height: 850, minWidth: 360, minHeight: 500,
    backgroundColor: '#0b1a13', title: 'COMPMIR', show: false,
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, spellcheck: false }
  });
  Menu.setApplicationMenu(null);
  win.once('ready-to-show', () => { win.maximize(); win.show(); });

  // Kamera (shtrix-kod), bildirishnomalar, buferga nusxa — faqat COMPMIR saytiga ruxsat
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, details) => {
    cb(isOurs(details.requestingUrl || wc.getURL()) && ['media', 'notifications', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen'].includes(perm));
  });

  // Tashqi havolalar (Telegram, Instagram, telefon) — kompyuterdagi brauzer/ilovada
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isOurs(url)) return { action: 'allow' };
    if (/^(https?|tg|mailto|tel):/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!isOurs(url) && !url.startsWith('file:')) { e.preventDefault(); if (/^(https?|tg|mailto|tel):/i.test(url)) shell.openExternal(url); }
  });

  win.webContents.on('did-fail-load', (e, code, desc, url, isMain) => {
    if (isMain && code !== -3) win.loadFile(path.join(__dirname, 'offline.html'));
  });

  // F5 — yangilash, Ctrl+Shift+I — dasturchi oynasi, F11 — to'liq ekran
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return;
    if (i.key === 'F5' || (i.control && i.key.toLowerCase() === 'r')) { win.webContents.reloadIgnoringCache(); e.preventDefault(); }
    else if (i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    else if (i.control && i.shift && i.key.toLowerCase() === 'i') { win.webContents.toggleDevTools(); e.preventDefault(); }
    else if (i.control && (i.key === '=' || i.key === '+')) { win.webContents.setZoomLevel(win.webContents.getZoomLevel() + 0.5); e.preventDefault(); }
    else if (i.control && i.key === '-') { win.webContents.setZoomLevel(win.webContents.getZoomLevel() - 0.5); e.preventDefault(); }
    else if (i.control && i.key === '0') { win.webContents.setZoomLevel(0); e.preventDefault(); }
  });

  win.loadURL(START_URL);
}

app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
