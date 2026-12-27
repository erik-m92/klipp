import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, shell, dialog, Notification, clipboard } from 'electron';
import { Settings } from './settings';
import { Binaries } from './binaries';
import { Downloader, type AddRequest } from './downloader';
import { ClipboardWatcher } from './clipboard';
import { PopupManager } from './popup';
import { Updater } from './updater';
import { openDir, openFile, showInFolder } from './files';
import { fetchInfo, thumbnailFor } from './youtube';
import { parseLink, extractLink } from './links';
import * as spotify from './spotify';
import * as social from './social';
import { loadPage } from './pages';
import type { Format, Link, PublicItem, SettingsData, SpotifyEntity, UpdateStatus } from './types';

// Was das Hauptfenster per queue:add schickt.
interface QueueAddRequest extends Omit<AddRequest, 'source' | 'spotify' | 'kind'> {
  entity?: SpotifyEntity | null;
}

// Gleicher Datenordner in Entwicklung und gepackter App.
const userData = process.env.KLIPP_USER_DATA || process.env.YTDL_USER_DATA || path.join(app.getPath('appData'), 'Klipp');
migrateUserData(path.join(app.getPath('appData'), 'YT Downloader'), userData);
app.setPath('userData', userData);
app.setAppUserModelId('de.erikmichel.klipp');
app.setName('Klipp');

// Einmalig: Daten aus der Zeit vor dem Rebranding uebernehmen. Bei Fehler kopieren, alten Ordner liegen lassen.
function migrateUserData(from: string, to: string): void {
  if (!fs.existsSync(from) || fs.existsSync(to)) return;
  try {
    fs.renameSync(from, to);
  } catch (err) {
    try {
      fs.cpSync(from, to, { recursive: true });
    } catch (copyErr) {
      console.warn('Alte Daten konnten nicht uebernommen werden', (copyErr as Error).message);
    }
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  boot();
}

function boot(): void {
  const IS_MAC = process.platform === 'darwin';
  // Kompiliert liegt diese Datei in out/main; die Icons bleiben in src/assets.
  const ASSETS = path.join(__dirname, '../../src/assets');
  const startHidden = process.argv.includes('--hidden') || (IS_MAC && (app.getLoginItemSettings() as { wasOpenedAsHidden?: boolean }).wasOpenedAsHidden);

  // Werden in whenReady() angelegt, bevor irgendein Handler laeuft.
  let settings!: Settings, binaries!: Binaries, downloader!: Downloader, watcher!: ClipboardWatcher, popup!: PopupManager, updater!: Updater;
  let mainWindow: BrowserWindow | null = null;
  let tray: Tray | null = null;
  let isQuitting = false;

  function createMainWindow(): BrowserWindow {
    const win = new BrowserWindow({
      width: 1100,
      height: 740,
      minWidth: 900,
      minHeight: 560,
      show: false,
      backgroundColor: '#0a0a0a',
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
    mainWindow = win;
    loadPage(win, 'index.html');
    win.once('ready-to-show', () => {
      if (!startHidden) win.show();
    });
    win.on('close', (e) => {
      if (isQuitting) return;
      if (!settings.get().runInBackground) {
        // Das Popup-Fenster lebt weiter, deshalb kaeme 'window-all-closed' nie: direkt beenden.
        isQuitting = true;
        app.quit();
        return;
      }
      e.preventDefault();
      win.hide();
      if (!settings.get().backgroundHintShown) {
        settings.set({ backgroundHintShown: true });
        notify('Klipp is still running', 'Klipp keeps watching the clipboard in the background. Quit from the menu bar or tray icon.');
      }
    });
    win.on('closed', () => { mainWindow = null; });
    // Fallen gelassene Dateien oder Links duerfen die Oberflaeche nicht ersetzen.
    win.webContents.on('will-navigate', e => e.preventDefault());
    win.webContents.setWindowOpenHandler(({ url }) => {
      shell.openExternal(url);
      return { action: 'deny' };
    });
    return win;
  }

  function showMainWindow(): void {
    const win = mainWindow && !mainWindow.isDestroyed() ? mainWindow : createMainWindow();
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }

  function sendToMain(channel: string, payload: unknown): void {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
  }

  function notify(title: string, body: string, onClick?: () => void): void {
    if (!Notification.isSupported()) return;
    const n = new Notification({ title, body, silent: false });
    if (onClick) n.on('click', onClick);
    n.show();
  }

  function trayIcon(): Electron.NativeImage {
    if (IS_MAC) {
      const img = nativeImage.createFromPath(path.join(ASSETS, 'trayTemplate.png'));
      img.setTemplateImage(true);
      return img;
    }
    return nativeImage.createFromPath(path.join(ASSETS, 'tray-win.png'));
  }

  function buildTrayMenu(): Menu {
    const s = settings.get();
    return Menu.buildFromTemplate([
      { label: 'Open Klipp', click: showMainWindow },
      { type: 'separator' },
      { label: 'Watch clipboard', type: 'checkbox', checked: s.clipboardWatch, click: (mi) => settings.set({ clipboardWatch: mi.checked }) },
      { label: 'Open download folder', click: () => openDir(settings.get().downloadDir) },
      { type: 'separator' },
      { label: 'Quit', click: () => { isQuitting = true; app.quit(); } },
    ]);
  }

  function createTray(): void {
    const t = new Tray(trayIcon());
    tray = t;
    t.setToolTip('Klipp');
    t.setContextMenu(buildTrayMenu());
    if (!IS_MAC) t.on('click', showMainWindow);
  }

  function applySettings(s: SettingsData): void {
    if (s.clipboardWatch) watcher.start();
    else watcher.stop();
    try {
      const current = app.getLoginItemSettings();
      if (current.openAtLogin !== Boolean(s.launchAtLogin)) {
        // openAsHidden fehlt in den aktuellen Electron-Typen, wird aber weiter mitgegeben wie bisher.
        app.setLoginItemSettings({ openAtLogin: Boolean(s.launchAtLogin), openAsHidden: true, args: ['--hidden'] } as Electron.Settings);
      }
    } catch (err) {
      console.warn('Login-Item konnte nicht gesetzt werden', (err as Error).message);
    }
    if (tray) tray.setContextMenu(buildTrayMenu());
    sendToMain('settings:changed', s);
  }

  function registerIpc(): void {
    ipcMain.handle('settings:get', () => settings.get());
    ipcMain.handle('settings:set', (_e, patch: Partial<SettingsData>) => settings.set(patch));
    ipcMain.handle('settings:chooseDir', async () => {
      const options: Electron.OpenDialogOptions = {
        title: 'Choose download folder',
        defaultPath: settings.get().downloadDir,
        properties: ['openDirectory', 'createDirectory'],
      };
      const result = mainWindow ? await dialog.showOpenDialog(mainWindow, options) : await dialog.showOpenDialog(options);
      if (result.canceled || !result.filePaths[0]) return settings.get();
      return settings.set({ downloadDir: result.filePaths[0] });
    });

    ipcMain.handle('queue:list', () => downloader.list());
    ipcMain.handle('queue:add', async (_e, req: QueueAddRequest): Promise<PublicItem> => {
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
    ipcMain.handle('queue:cancel', (_e, id: string) => downloader.cancel(id));
    ipcMain.handle('queue:remove', (_e, id: string) => downloader.remove(id));
    ipcMain.handle('queue:retry', (_e, id: string) => downloader.retry(id));
    ipcMain.handle('queue:clearFinished', () => downloader.clearFinished());

    ipcMain.handle('info:fetch', async (_e, text: string) => {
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
        const meta = await social.fetchInfo(link, binaries);
        return { ...link, title: meta?.title || social.genericTitle(link), author: meta?.author || null, thumbnail: meta?.thumbnail || null };
      }
      const info = await fetchInfo(link.url);
      return {
        ...link,
        title: info?.title || (link.kind === 'playlist' ? 'YouTube playlist' : null),
        author: info?.author || null,
        thumbnail: info?.thumbnail || thumbnailFor(link),
      };
    });

    ipcMain.handle('binaries:status', () => binaries.getStatus());
    ipcMain.handle('binaries:ensure', () => binaries.ensure());
    ipcMain.handle('binaries:update', () => binaries.updateYtDlp());

    ipcMain.handle('update:status', () => updater.status);
    ipcMain.handle('update:install', () => {
      // Der Mac schliesst beim Update erst die Fenster; ohne das Flag wuerde der close-Handler sie nur verstecken.
      if (!updater.portable) isQuitting = true;
      updater.install();
    });

    ipcMain.handle('clipboard:read', () => clipboard.readText());

    ipcMain.handle('shell:openPath', (_e, p: string) => openFile(p, settings.get().downloadDir));
    ipcMain.handle('shell:showInFolder', (_e, p: string) => showInFolder(p, settings.get().downloadDir));
    ipcMain.handle('shell:openDownloadDir', () => openDir(settings.get().downloadDir));

    ipcMain.handle('app:info', () => ({ version: app.getVersion(), platform: process.platform, userData: app.getPath('userData') }));

    ipcMain.handle('popup:choose', (_e, { offerId, format }: { offerId: string; format: Format }) => popup.choose(offerId, format));
    ipcMain.handle('popup:dismiss', () => popup.hide());
    ipcMain.handle('popup:hover', (_e, flag: boolean) => popup.setHover(flag));
    ipcMain.handle('popup:action', (_e, { name }: { name: string }) => popup.action(name));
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
    updater = new Updater();

    registerIpc();
    createMainWindow();
    createTray();
    popup.ensureWindow();

    binaries.on('status', (s: unknown) => sendToMain('binaries:status', s));
    downloader.on('changed', (items: PublicItem[]) => sendToMain('queue:changed', items));
    downloader.on('done', (item: PublicItem) => {
      if (!settings.get().notifyOnDone) return;
      if (mainWindow && mainWindow.isVisible() && mainWindow.isFocused()) return;
      notify('Download complete', item.title, () => showInFolder(item.filePath, settings.get().downloadDir));
    });
    downloader.on('failed', (item: PublicItem) => {
      if (!settings.get().notifyOnDone) return;
      if (mainWindow && mainWindow.isVisible() && mainWindow.isFocused()) return;
      notify('Download failed', `${item.title}\n${item.error || ''}`.trim(), showMainWindow);
    });
    watcher.on('link', (link: Link) => popup.offerLink(link));
    settings.on('change', applySettings);
    updater.on('status', (s: UpdateStatus) => {
      sendToMain('update:status', s);
      notify('Klipp update', s.portable ? `Klipp ${s.version} is available for download.` : `Klipp ${s.version} is ready and will be installed when you quit.`, showMainWindow);
    });

    applySettings(settings.get());
    binaries.ensure();
    if (app.isPackaged) updater.start();
    if (!app.isPackaged) import('./devhooks.js').then(m => m.install({ clipboard, settings, downloader, watcher, popup, parseLink, getMainWindow: () => mainWindow, quit: () => { isQuitting = true; app.quit(); } }));
  });

}
