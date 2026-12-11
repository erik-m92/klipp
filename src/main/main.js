'use strict';
const path = require('node:path');
const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, shell, dialog, Notification, clipboard } = require('electron');

// Gleicher Datenordner in Entwicklung und gepackter App.
const userData = process.env.KLIPP_USER_DATA || process.env.YTDL_USER_DATA || path.join(app.getPath('appData'), 'Klipp');
migrateUserData(path.join(app.getPath('appData'), 'YT Downloader'), userData);
app.setPath('userData', userData);
app.setAppUserModelId('de.erikmichel.klipp');
app.setName('Klipp');

// Einmalig: Daten aus der Zeit vor dem Rebranding uebernehmen. Bei Fehler kopieren, alten Ordner liegen lassen.
function migrateUserData(from, to) {
  const fs = require('node:fs');
  if (!fs.existsSync(from) || fs.existsSync(to)) return;
  try {
    fs.renameSync(from, to);
  } catch (err) {
    try {
      fs.cpSync(from, to, { recursive: true });
    } catch (copyErr) {
      console.warn('Alte Daten konnten nicht uebernommen werden', copyErr.message);
    }
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  boot();
}

function boot() {
  const { Settings } = require('./settings');
  const { Binaries } = require('./binaries');
  const { Downloader } = require('./downloader');
  const { ClipboardWatcher } = require('./clipboard');
  const { PopupManager } = require('./popup');
  const { fetchInfo, thumbnailFor } = require('./youtube');
  const { parseLink, extractLink } = require('./links');
  const spotify = require('./spotify');
  const social = require('./social');

  const IS_MAC = process.platform === 'darwin';
  const ASSETS = path.join(__dirname, '../assets');
  const startHidden = process.argv.includes('--hidden') || (IS_MAC && app.getLoginItemSettings().wasOpenedAsHidden);

  let settings, binaries, downloader, watcher, popup;
  const { loadPage } = require('./pages');
  let mainWindow = null;
  let tray = null;
  let isQuitting = false;

  function createMainWindow() {
    mainWindow = new BrowserWindow({
      width: 1000,
      height: 740,
      minWidth: 760,
      minHeight: 560,
      show: false,
      backgroundColor: '#070a12',
      title: 'Klipp',
      titleBarStyle: IS_MAC ? 'hiddenInset' : 'default',
      trafficLightPosition: { x: 16, y: 18 },
      autoHideMenuBar: true,
      icon: IS_MAC ? undefined : path.join(ASSETS, 'icon.png'),
      webPreferences: {
        preload: path.join(__dirname, '../preload/preload.js'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
      },
    });
    loadPage(mainWindow, 'index.html');
    mainWindow.once('ready-to-show', () => {
      if (!startHidden) mainWindow.show();
    });
    mainWindow.on('close', (e) => {
      if (isQuitting) return;
      if (!settings.get().runInBackground) {
        // Das Popup-Fenster lebt weiter, deshalb kaeme 'window-all-closed' nie: direkt beenden.
        isQuitting = true;
        app.quit();
        return;
      }
      e.preventDefault();
      mainWindow.hide();
      if (!settings.get().backgroundHintShown) {
        settings.set({ backgroundHintShown: true });
        notify('Klipp is still running', 'Klipp keeps watching the clipboard in the background. Quit from the menu bar or tray icon.');
      }
    });
    mainWindow.on('closed', () => { mainWindow = null; });
    // Fallen gelassene Dateien oder Links duerfen die Oberflaeche nicht ersetzen.
    mainWindow.webContents.on('will-navigate', e => e.preventDefault());
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
      shell.openExternal(url);
      return { action: 'deny' };
    });
  }

  function showMainWindow() {
    if (!mainWindow || mainWindow.isDestroyed()) createMainWindow();
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }

  function sendToMain(channel, payload) {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
  }

  function notify(title, body, onClick) {
    if (!Notification.isSupported()) return;
    const n = new Notification({ title, body, silent: false });
    if (onClick) n.on('click', onClick);
    n.show();
  }

  function trayIcon() {
    if (IS_MAC) {
      const img = nativeImage.createFromPath(path.join(ASSETS, 'trayTemplate.png'));
      img.setTemplateImage(true);
      return img;
    }
    return nativeImage.createFromPath(path.join(ASSETS, 'tray-win.png'));
  }

  function buildTrayMenu() {
    const s = settings.get();
    return Menu.buildFromTemplate([
      { label: 'Open Klipp', click: showMainWindow },
      { type: 'separator' },
      { label: 'Watch clipboard', type: 'checkbox', checked: s.clipboardWatch, click: (mi) => settings.set({ clipboardWatch: mi.checked }) },
      { label: 'Open download folder', click: () => shell.openPath(settings.get().downloadDir) },
      { type: 'separator' },
      { label: 'Quit', click: () => { isQuitting = true; app.quit(); } },
    ]);
  }

  function createTray() {
    tray = new Tray(trayIcon());
    tray.setToolTip('Klipp');
    tray.setContextMenu(buildTrayMenu());
    if (!IS_MAC) tray.on('click', showMainWindow);
  }

  function applySettings(s) {
    if (s.clipboardWatch) watcher.start();
    else watcher.stop();
    try {
      const current = app.getLoginItemSettings();
      if (current.openAtLogin !== Boolean(s.launchAtLogin)) {
        app.setLoginItemSettings({ openAtLogin: Boolean(s.launchAtLogin), openAsHidden: true, args: ['--hidden'] });
      }
    } catch (err) {
      console.warn('Login-Item konnte nicht gesetzt werden', err.message);
    }
    if (tray) tray.setContextMenu(buildTrayMenu());
    sendToMain('settings:changed', s);
  }

  function registerIpc() {
    ipcMain.handle('settings:get', () => settings.get());
    ipcMain.handle('settings:set', (_e, patch) => settings.set(patch));
    ipcMain.handle('settings:chooseDir', async () => {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Choose download folder',
        defaultPath: settings.get().downloadDir,
        properties: ['openDirectory', 'createDirectory'],
      });
      if (result.canceled || !result.filePaths[0]) return settings.get();
      return settings.set({ downloadDir: result.filePaths[0] });
    });

    ipcMain.handle('queue:list', () => downloader.list());
    ipcMain.handle('queue:add', async (_e, req) => {
      const link = extractLink(req.url);
      if (!link) throw new Error('This link isn’t supported (YouTube, Spotify, TikTok, Instagram).');
      if (link.source === 'spotify') {
        const entity = req.entity && req.entity.id === link.id ? req.entity : await spotify.fetchEntity(link);
        // Enter vor geladener Vorschau schickt Video-Format und -Qualitaet: dann gilt die Audio-Einstellung.
        return downloader.addSpotify(entity, req.format === 'mp3' ? req.quality : undefined)[0];
      }
      return downloader.add({
        source: link.source,
        url: link.url,
        kind: link.kind,
        format: req.format,
        quality: req.quality,
        title: req.title,
        author: req.author,
        thumbnail: req.thumbnail || thumbnailFor(link),
      });
    });
    ipcMain.handle('queue:cancel', (_e, id) => downloader.cancel(id));
    ipcMain.handle('queue:remove', (_e, id) => downloader.remove(id));
    ipcMain.handle('queue:retry', (_e, id) => downloader.retry(id));
    ipcMain.handle('queue:clearFinished', () => downloader.clearFinished());

    ipcMain.handle('info:fetch', async (_e, text) => {
      const link = extractLink(text);
      if (!link) return null;
      if (link.source === 'spotify') {
        const entity = await spotify.fetchEntity(link);
        return {
          source: 'spotify',
          kind: entity.kind,
          id: entity.id,
          url: entity.url,
          title: spotify.displayTitle(entity),
          author: entity.artists.join(', '),
          thumbnail: entity.cover,
          count: entity.kind === 'track' ? null : entity.tracks.length,
          entity,
        };
      }
      if (link.source === 'tiktok' || link.source === 'instagram') {
        const meta = (await social.fetchInfo(link, binaries)) || {};
        return { ...link, title: meta.title || social.genericTitle(link), author: meta.author || null, thumbnail: meta.thumbnail || null };
      }
      const info = (await fetchInfo(link.url)) || {};
      return {
        ...link,
        title: info.title || (link.kind === 'playlist' ? 'YouTube playlist' : null),
        author: info.author || null,
        thumbnail: info.thumbnail || thumbnailFor(link),
      };
    });

    ipcMain.handle('binaries:status', () => binaries.getStatus());
    ipcMain.handle('binaries:ensure', () => binaries.ensure());
    ipcMain.handle('binaries:update', () => binaries.updateYtDlp());

    ipcMain.handle('clipboard:read', () => clipboard.readText());

    ipcMain.handle('shell:openPath', (_e, p) => (p ? shell.openPath(p) : ''));
    ipcMain.handle('shell:showInFolder', (_e, p) => { if (p) shell.showItemInFolder(p); });
    ipcMain.handle('shell:openExternal', (_e, url) => { if (/^https?:\/\//i.test(url)) shell.openExternal(url); });
    ipcMain.handle('shell:openDownloadDir', () => shell.openPath(settings.get().downloadDir));

    ipcMain.handle('app:info', () => ({ version: app.getVersion(), platform: process.platform, userData: app.getPath('userData') }));

    ipcMain.handle('popup:choose', (_e, { offerId, format }) => popup.choose(offerId, format));
    ipcMain.handle('popup:dismiss', () => popup.hide());
    ipcMain.handle('popup:hover', (_e, flag) => popup.setHover(flag));
    ipcMain.handle('popup:action', (_e, { name }) => popup.action(name));
  }

  app.on('second-instance', showMainWindow);
  app.on('activate', showMainWindow);
  app.on('before-quit', () => {
    isQuitting = true;
    if (downloader) downloader.cancelAll();
    if (watcher) watcher.stop();
    if (popup) popup.destroy();
  });
  app.on('window-all-closed', () => {
    // Die App laeuft im Tray weiter; Beenden passiert ueber das Tray-Menue oder den close-Handler.
  });

  app.whenReady().then(() => {
    settings = new Settings();
    binaries = new Binaries();
    downloader = new Downloader({ settings, binaries });
    watcher = new ClipboardWatcher(700);
    popup = new PopupManager({ settings, downloader, binaries, showMainWindow });

    registerIpc();
    createMainWindow();
    createTray();
    popup.ensureWindow();

    binaries.on('status', s => sendToMain('binaries:status', s));
    downloader.on('changed', items => sendToMain('queue:changed', items));
    downloader.on('done', (item) => {
      if (!settings.get().notifyOnDone) return;
      if (mainWindow && mainWindow.isVisible() && mainWindow.isFocused()) return;
      notify('Download complete', item.title, () => { if (item.filePath) shell.showItemInFolder(item.filePath); });
    });
    downloader.on('failed', (item) => {
      if (!settings.get().notifyOnDone) return;
      if (mainWindow && mainWindow.isVisible() && mainWindow.isFocused()) return;
      notify('Download failed', `${item.title}\n${item.error || ''}`.trim(), showMainWindow);
    });
    watcher.on('link', link => popup.offerLink(link));
    settings.on('change', applySettings);

    applySettings(settings.get());
    binaries.ensure();
    if (!app.isPackaged) require('./devhooks').install({ app, clipboard, settings, downloader, watcher, popup, parseLink, getMainWindow: () => mainWindow, quit: () => { isQuitting = true; app.quit(); } });
  });

}
