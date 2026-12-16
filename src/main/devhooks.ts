// Nur fuer Tests waehrend der Entwicklung, gesteuert ueber Umgebungsvariablen:
//   KLIPP_SCREENSHOT_DIR   Ordner fuer Screenshots von Hauptfenster und Popup
//   KLIPP_TEST_URL         Link, der dem Popup angeboten wird
//   KLIPP_TEST_DOWNLOAD=1  waehlt im Popup das Format KLIPP_TEST_FORMAT (mp3|mp4) und laedt herunter
//   KLIPP_TEST_CLIPBOARD   Link, der in die Zwischenablage geschrieben wird (testet die Erkennung)
//   KLIPP_TEST_SETTINGS=1  Screenshot der Einstellungen
//   KLIPP_TEST_QUIT=1      App nach dem Test beenden
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import type { BrowserWindow, Clipboard } from 'electron';
import type { Settings } from './settings';
import type { Downloader, Item } from './downloader';
import type { ClipboardWatcher } from './clipboard';
import type { PopupManager, ShowPayload } from './popup';
import type { Format, Link, PublicItem } from './types';

interface DevDeps {
  clipboard: Clipboard;
  settings: Settings;
  downloader: Downloader;
  watcher: ClipboardWatcher;
  popup: PopupManager;
  parseLink: (text: unknown) => Link | null;
  getMainWindow: () => BrowserWindow | null;
  quit: () => void;
}

export function install({ clipboard, settings, downloader, watcher, popup, parseLink, getMainWindow, quit }: DevDeps): void {
  const shotDir = process.env.KLIPP_SCREENSHOT_DIR;
  const testUrl = process.env.KLIPP_TEST_URL;
  const testFormat = (process.env.KLIPP_TEST_FORMAT || 'mp3') as Format;
  if (!shotDir && !testUrl && !process.env.KLIPP_TEST_CLIPBOARD) return;
  const log = (...args: unknown[]) => console.log('[dev]', ...args);
  if (process.env.KLIPP_DEMO) seedDemo(downloader);
  const maybeQuit = () => { if (process.env.KLIPP_TEST_QUIT) quit(); };

  const capture = async (win: BrowserWindow | null, name: string) => {
    if (!shotDir || !win || win.isDestroyed()) return;
    if (win === getMainWindow()) {
      win.show();
      win.moveTop();
      await new Promise(r => setTimeout(r, 400));
    }
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(shotDir, name), img.toPNG());
    log('screenshot', name);
  };

  let shown = 0;
  const originalShow = popup.show.bind(popup);
  popup.show = async (payload: ShowPayload) => {
    await originalShow(payload);
    setTimeout(() => capture(popup.win, `popup-shown-${++shown}.png`), 1500);
  };

  setTimeout(async () => {
    const mainWindow = getMainWindow();
    await capture(mainWindow, 'main.png');
    if (process.env.KLIPP_DEMO && mainWindow) {
      await mainWindow.webContents.executeJavaScript("document.querySelectorAll('button[aria-current]')[0].click()");
      await capture(mainWindow, 'main-detail.png');
      await mainWindow.webContents.executeJavaScript("document.querySelectorAll('button[aria-current]')[3].click()");
      await capture(mainWindow, 'main-detail-spotify.png');
      await popup.show({ state: 'offer', offer: { ...DEMO[0], offerId: 'demo', kind: 'video', infoLoaded: true, count: null, error: null, jobId: null } as unknown as ShowPayload['offer'], defaultFormat: 'mp4' });
    }
    if (process.env.KLIPP_TEST_SETTINGS && mainWindow) {
      await mainWindow.webContents.executeJavaScript("document.getElementById('btnSettings').click()");
      // Demo: eigenen Benutzernamen aus den angezeigten Pfaden entfernen.
      if (process.env.KLIPP_DEMO) await mainWindow.webContents.executeJavaScript(`(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (w.nextNode()) w.currentNode.nodeValue = w.currentNode.nodeValue.split(${JSON.stringify(os.homedir())}).join('/Users/you'); })()`);
      await capture(mainWindow, 'main-settings.png');
      await mainWindow.webContents.executeJavaScript("document.getElementById('navAll').click()");
    }
    if (process.env.KLIPP_TEST_CLIPBOARD) {
      // simuliert das Kopieren eines Links durch den Benutzer
      await clipboard.writeText('irgendein anderer Text');
      await new Promise(r => setTimeout(r, 1500));
      await clipboard.writeText(process.env.KLIPP_TEST_CLIPBOARD);
      log('clipboard set');
      setTimeout(async () => {
        log('watcher running:', watcher.running, 'lastText:', JSON.stringify(watcher.lastText), 'settings.clipboardWatch:', settings.get().clipboardWatch);
        log('popup visible:', popup.visible, 'offer:', popup.offer && popup.offer.title);
        if (!testUrl) maybeQuit();
      }, 5000);
    }
    if (!testUrl) { if (process.env.KLIPP_DEMO) setTimeout(maybeQuit, 3000); return; }
    const link = parseLink(testUrl);
    if (link) await popup.offerLink(link);
    setTimeout(() => capture(popup.win, 'popup-offer.png'), 1500);
    if (!process.env.KLIPP_TEST_DOWNLOAD) return;
    setTimeout(async () => {
      const item = await popup.choose(popup.offer?.offerId, testFormat);
      log('enqueued', item && item.id);
      if (!item) { log('nothing enqueued'); maybeQuit(); return; }
      setTimeout(() => capture(popup.win, 'popup-running.png'), 2500);
      setTimeout(() => capture(getMainWindow(), 'main-running.png'), 2600);
      const onChange = (items: PublicItem[]) => {
        const it = items.find(i => i.id === item.id);
        if (!it) return;
        if (it.status === 'running') log(it.stage, it.percent.toFixed(0) + '%', it.speed, it.eta);
        if (it.status === 'done' || it.status === 'error') {
          log('result', it.status, it.filePath || it.error);
          log('log:\n' + it.log.join('\n'));
          downloader.off('changed', onChange);
          setTimeout(async () => {
            await capture(popup.win, 'popup-done.png');
            await capture(getMainWindow(), 'main-done.png');
            maybeQuit();
          }, 1200);
        }
      };
      downloader.on('changed', onChange);
    }, 2500);
  }, process.env.KLIPP_DEMO ? 15000 : 2500); // Demo: warten, bis das yt-dlp-Update beim Start durch ist
}

// KLIPP_DEMO=1: erfundene Downloads fuer Website-Screenshots (keine echten Titel, Cover als SVG-Verlauf).
function cover(a: string, b: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="320" height="180" fill="url(#g)"/><circle cx="230" cy="70" r="60" fill="#fff" fill-opacity=".12"/><circle cx="90" cy="140" r="38" fill="#000" fill-opacity=".12"/></svg>`;
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
}

const DEMO = [
  { source: 'youtube', format: 'mp4', quality: '1080', title: 'Exploring the Swiss Alps in 4K – Drone Footage', author: 'Northbound Films', thumbnail: cover('#0f766e', '#a7f3d0'), status: 'running', stage: 'Downloading', percent: 62.4, downloaded: '412.3MiB', total: '661.0MiB', speed: '18.4MiB/s', eta: '00:13' },
  { source: 'spotify', format: 'mp3', quality: '320K', title: 'Golden Hour Drive', author: 'Mara Lune', thumbnail: cover('#f59e0b', '#be123c'), status: 'running', stage: 'Converting to MP3', percent: 100, spotify: { album: 'Coastlines', year: '2026' }, match: { title: 'Mara Lune – Golden Hour Drive (Official Audio)', channel: 'Mara Lune - Topic' } },
  { source: 'youtube', format: 'mp3', quality: '0', title: 'Lo-fi Beats for Deep Focus – 2 Hour Mix', author: 'Quiet Room Radio', thumbnail: cover('#6d28d9', '#f0abfc'), status: 'queued', stage: 'Queued', percent: 0 },
  { source: 'spotify', format: 'mp3', quality: '320K', title: 'Paper Planes at Midnight', author: 'The Velvet Hours', thumbnail: cover('#1e3a8a', '#38bdf8'), status: 'done', spotify: { album: 'Night Signals', year: '2025' }, match: { title: 'The Velvet Hours – Paper Planes at Midnight (Audio)', channel: 'The Velvet Hours' }, filePath: '/Users/demo/Downloads/Klipp/The Velvet Hours - Paper Planes at Midnight.mp3' },
  { source: 'tiktok', format: 'mp4', quality: '1080', title: '15-minute pasta that actually tastes good', author: '@kitchenkatja', thumbnail: cover('#ea580c', '#fde68a'), status: 'done', filePath: '/Users/demo/Downloads/Klipp/15-minute pasta that actually tastes good.mp4' },
  { source: 'instagram', format: 'mp4', quality: '1080', title: 'Sunrise surf session in Ericeira', author: '@saltwater.days', thumbnail: cover('#0369a1', '#fbcfe8'), status: 'done', filePath: '/Users/demo/Downloads/Klipp/Sunrise surf session in Ericeira.mp4' },
  { source: 'youtube', format: 'mp4', quality: '2160', title: 'How Mechanical Watches Work – Full Teardown', author: 'Gearbox Lab', thumbnail: cover('#334155', '#cbd5e1'), status: 'done', filePath: '/Users/demo/Downloads/Klipp/How Mechanical Watches Work - Full Teardown.mp4' },
  { source: 'spotify', format: 'mp3', quality: '320K', title: 'Neon Rain', author: 'Kite & Harbor', thumbnail: cover('#9d174d', '#6366f1'), status: 'done', spotify: { album: 'Neon Rain', year: '2026' }, filePath: '/Users/demo/Downloads/Klipp/Kite & Harbor - Neon Rain.mp3' },
  { source: 'youtube', format: 'mp3', quality: '192K', title: 'Morning Jazz Café – Relaxing Piano', author: 'Blue Note Lounge', thumbnail: cover('#78350f', '#fcd34d'), status: 'done', filePath: '/Users/demo/Downloads/Klipp/Morning Jazz Cafe - Relaxing Piano.mp3' },
  { source: 'tiktok', format: 'mp3', quality: '0', title: 'Original sound – late night guitar loop', author: '@strings.after.dark', thumbnail: cover('#111827', '#22d3ee'), status: 'done', filePath: '/Users/demo/Downloads/Klipp/late night guitar loop.mp3' },
  { source: 'youtube', format: 'mp4', quality: '1080', title: 'Building a Tiny Cabin in the Woods – Part 3', author: 'Timber & Trail', thumbnail: cover('#14532d', '#86efac'), status: 'done', filePath: '/Users/demo/Downloads/Klipp/Building a Tiny Cabin in the Woods - Part 3.mp4' },
  { source: 'youtube', format: 'mp4', quality: '1080', title: 'Private video', author: null, thumbnail: null, status: 'error', error: 'This video is private.' },
];

function seedDemo(downloader: Downloader): void {
  const now = Date.now();
  downloader.items = DEMO.map((d, i) => ({
    id: `demo-${i}`, url: 'https://example.com', kind: 'track', stage: d.status === 'done' ? 'Done' : 'Error', percent: 0,
    downloaded: '', total: '', speed: '', eta: '', playlistIndex: null, playlistCount: null, currentTitle: null,
    filePath: null, files: [], error: null, lastError: null, log: [], spotify: null, match: null,
    addedAt: now - i * 60000, finishedAt: null, _files: [], ...d,
  })) as unknown as Item[];
  downloader.changed(true);
}

