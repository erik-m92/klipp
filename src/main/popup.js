'use strict';
const path = require('node:path');
const crypto = require('node:crypto');
const { BrowserWindow, screen, shell } = require('electron');
const { fetchInfo, thumbnailFor } = require('./youtube');
const spotify = require('./spotify');
const social = require('./social');
const { loadPage } = require('./pages');

const WIDTH = 400;
const HEIGHT = 150;
const MARGIN = 16;

// Das kleine Fenster unten links: "Link erkannt, MP3 oder MP4?"
class PopupManager {
  constructor({ settings, downloader, binaries, showMainWindow }) {
    this.settings = settings;
    this.binaries = binaries;
    this.downloader = downloader;
    this.showMainWindow = showMainWindow;
    this.win = null;
    this.loaded = null;
    this.offer = null;
    this.jobId = null;
    this.hideTimer = null;
    this.hovering = false;
    this.visible = false;
    downloader.on('changed', items => this.onQueueChanged(items));
  }

  ensureWindow() {
    if (this.win && !this.win.isDestroyed()) return this.win;
    this.win = new BrowserWindow({
      width: WIDTH,
      height: HEIGHT,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      hasShadow: false,
      show: false,
      backgroundColor: '#00000000',
      title: 'YT Downloader Popup',
      webPreferences: {
        preload: path.join(__dirname, '../preload/popup-preload.js'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
      },
    });
    this.win.setAlwaysOnTop(true, 'floating', 1);
    this.win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    this.win.setMenu(null);
    this.loaded = new Promise(resolve => this.win.webContents.once('did-finish-load', resolve));
    loadPage(this.win, 'popup.html');
    this.win.on('closed', () => { this.win = null; this.visible = false; });
    this.win.webContents.on('will-navigate', e => e.preventDefault());
    this.win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
    return this.win;
  }

  position() {
    const point = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(point);
    const { x, y, height } = display.workArea;
    this.win.setBounds({ x: Math.round(x + MARGIN), y: Math.round(y + height - HEIGHT - MARGIN), width: WIDTH, height: HEIGHT });
  }

  send(channel, payload) {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send(channel, payload);
  }

  async offerLink(link) {
    const isSpotify = link.source === 'spotify';
    const isSocial = link.source === 'tiktok' || link.source === 'instagram';
    const offer = {
      offerId: crypto.randomUUID(),
      source: link.source || 'youtube',
      url: link.url,
      kind: link.kind,
      id: link.id,
      title: isSpotify ? 'Spotify' : isSocial ? social.genericTitle(link) : link.kind === 'playlist' ? 'YouTube-Playlist' : 'YouTube-Video',
      author: null,
      thumbnail: isSpotify || isSocial ? null : thumbnailFor(link),
      count: null,
      infoLoaded: false,
      error: null,
      jobId: null,
      entity: null,
      pending: null,
    };
    this.offer = offer;
    this.jobId = null;
    await this.show({ state: 'offer', offer: this.publicOffer(offer), defaultFormat: this.settings.get().defaultFormat });

    offer.pending = (async () => {
      if (isSpotify) {
        const entity = await spotify.fetchEntity(link);
        offer.entity = entity;
        offer.kind = entity.kind;
        offer.id = entity.id;
        offer.url = entity.url;
        offer.title = spotify.displayTitle(entity);
        offer.author = entity.artists.join(', ');
        offer.thumbnail = entity.cover;
        offer.count = entity.kind === 'track' ? null : entity.tracks.length;
      } else {
        const info = isSocial ? await social.fetchInfo(link, this.binaries) : await fetchInfo(link.url);
        if (!info) return;
        Object.assign(offer, { title: info.title || offer.title, author: info.author, thumbnail: info.thumbnail || offer.thumbnail });
      }
      offer.infoLoaded = true;
    })().catch((err) => {
      offer.error = err.message;
    });
    await offer.pending;

    if (this.offer && this.offer.offerId === offer.offerId) {
      this.send('popup:update', { offer: this.publicOffer(offer) });
    } else if (offer.jobId && offer.infoLoaded) {
      // Der Nutzer hat schon geklickt: Titel und Cover am Auftrag nachtragen.
      this.downloader.updateMeta(offer.jobId, { title: offer.title, author: offer.author, thumbnail: offer.thumbnail });
    }
  }

  publicOffer(offer) {
    const { pending, entity, ...rest } = offer;
    return rest;
  }

  async show(payload) {
    this.ensureWindow();
    await this.loaded;
    if (!this.win || this.win.isDestroyed()) return;
    this.position();
    this.send('popup:show', payload);
    if (!this.visible) {
      this.win.showInactive();
      this.visible = true;
    }
    this.armHideTimer(this.autoHideMs());
  }

  autoHideMs() {
    const sec = Number(this.settings.get().popupAutoHideSec);
    return Math.max(4, Number.isFinite(sec) ? sec : 15) * 1000;
  }

  armHideTimer(ms) {
    clearTimeout(this.hideTimer);
    this.hideTimer = null;
    if (!ms) {
      this.send('popup:timer', { ms: 0 });
      return;
    }
    this.send('popup:timer', { ms });
    this.hideTimer = setTimeout(() => {
      if (this.hovering) {
        this.armHideTimer(3000);
        return;
      }
      this.hide();
    }, ms);
  }

  hide() {
    clearTimeout(this.hideTimer);
    this.hideTimer = null;
    this.offer = null;
    this.jobId = null;
    if (!this.visible) return;
    this.visible = false;
    this.send('popup:hide');
    setTimeout(() => {
      if (this.win && !this.win.isDestroyed() && !this.visible) this.win.hide();
    }, 260);
  }

  async choose(offerId, format) {
    if (!this.offer || this.offer.offerId !== offerId) return null;
    const offer = this.offer;

    if (offer.source === 'spotify') {
      if (!offer.infoLoaded) {
        this.send('popup:busy', { text: 'Lade Spotify-Daten …' });
        this.armHideTimer(0);
        await offer.pending;
        if (this.offer !== offer) return null;
        if (!offer.infoLoaded) {
          this.send('popup:error', { text: offer.error || 'Spotify-Daten konnten nicht geladen werden.' });
          this.armHideTimer(12000);
          return null;
        }
      }
      const entity = offer.entity;
      let items;
      try {
        items = this.downloader.addSpotify(entity);
      } catch (err) {
        this.send('popup:error', { text: err.message });
        this.armHideTimer(12000);
        return null;
      }
      const item = items[0];
      this.offer = null;
      if (entity.kind === 'track') {
        offer.jobId = item.id;
        this.jobId = item.id;
        this.send('popup:job', { item });
        this.armHideTimer(0);
        return item;
      }
      this.jobId = null;
      this.send('popup:batch', { count: items.length, title: entity.title });
      this.armHideTimer(8000);
      return item;
    }

    const { url, kind, title, author, thumbnail, source } = offer;
    const item = this.downloader.add({ source, url, kind, format, title: offer.infoLoaded ? title : null, author, thumbnail });
    offer.jobId = item.id;
    this.offer = null;
    this.jobId = item.id;
    this.send('popup:job', { item });
    this.armHideTimer(0); // bleibt sichtbar, solange der Download laeuft
    return item;
  }

  onQueueChanged(items) {
    if (!this.jobId || !this.visible) return;
    const item = items.find(i => i.id === this.jobId);
    if (!item) {
      this.hide();
      return;
    }
    this.send('popup:job', { item });
    if (item.status === 'done' && !this.hideTimer) this.armHideTimer(10000);
    else if ((item.status === 'error' || item.status === 'cancelled') && !this.hideTimer) this.armHideTimer(15000);
  }

  setHover(flag) {
    this.hovering = Boolean(flag);
  }

  action(name) {
    const item = this.jobId ? this.downloader.find(this.jobId) : null;
    switch (name) {
      case 'showInFolder':
        if (item && item.filePath) shell.showItemInFolder(item.filePath);
        else shell.openPath(this.settings.get().downloadDir);
        this.hide();
        break;
      case 'open':
        if (item && item.filePath) shell.openPath(item.filePath);
        this.hide();
        break;
      case 'cancel':
        if (item) this.downloader.cancel(item.id);
        break;
      case 'showApp':
        this.showMainWindow();
        this.hide();
        break;
      default:
        break;
    }
  }

  destroy() {
    clearTimeout(this.hideTimer);
    if (this.win && !this.win.isDestroyed()) this.win.destroy();
    this.win = null;
  }
}

module.exports = { PopupManager };
