'use strict';
// Nur fuer Tests waehrend der Entwicklung, gesteuert ueber Umgebungsvariablen:
//   KLIPP_SCREENSHOT_DIR   Ordner fuer Screenshots von Hauptfenster und Popup
//   KLIPP_TEST_URL         Link, der dem Popup angeboten wird
//   KLIPP_TEST_DOWNLOAD=1  waehlt im Popup das Format KLIPP_TEST_FORMAT (mp3|mp4) und laedt herunter
//   KLIPP_TEST_CLIPBOARD   Link, der in die Zwischenablage geschrieben wird (testet die Erkennung)
//   KLIPP_TEST_SETTINGS=1  Screenshot der Einstellungen
//   KLIPP_TEST_QUIT=1      App nach dem Test beenden
const path = require('node:path');
const fs = require('node:fs');

function install({ clipboard, settings, downloader, watcher, popup, parseLink, getMainWindow, quit }) {
  const shotDir = process.env.KLIPP_SCREENSHOT_DIR;
  const testUrl = process.env.KLIPP_TEST_URL;
  const testFormat = process.env.KLIPP_TEST_FORMAT || 'mp3';
  if (!shotDir && !testUrl && !process.env.KLIPP_TEST_CLIPBOARD) return;
  const log = (...args) => console.log('[dev]', ...args);
  const maybeQuit = () => { if (process.env.KLIPP_TEST_QUIT) quit(); };

  const capture = async (win, name) => {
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
  popup.show = async (payload) => {
    await originalShow(payload);
    setTimeout(() => capture(popup.win, `popup-shown-${++shown}.png`), 1500);
  };

  setTimeout(async () => {
    const mainWindow = getMainWindow();
    await capture(mainWindow, 'main.png');
    if (process.env.KLIPP_TEST_SETTINGS && mainWindow) {
      await mainWindow.webContents.executeJavaScript("document.getElementById('btnSettings').click()");
      await capture(mainWindow, 'main-settings.png');
      await mainWindow.webContents.executeJavaScript("document.getElementById('btnCloseSettings').click()");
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
    if (!testUrl) return;
    const link = parseLink(testUrl);
    if (link) await popup.offerLink(link);
    setTimeout(() => capture(popup.win, 'popup-offer.png'), 1500);
    if (!process.env.KLIPP_TEST_DOWNLOAD) return;
    setTimeout(async () => {
      const item = await popup.choose(popup.offer && popup.offer.offerId, testFormat);
      log('enqueued', item && item.id);
      if (!item) { log('nothing enqueued'); maybeQuit(); return; }
      setTimeout(() => capture(popup.win, 'popup-running.png'), 2500);
      setTimeout(() => capture(getMainWindow(), 'main-running.png'), 2600);
      const onChange = (items) => {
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
  }, 2500);
}

module.exports = { install };
