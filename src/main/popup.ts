import path from 'node:path';
import crypto from 'node:crypto';
import { BrowserWindow, screen, shell } from 'electron';
import { fetchInfo, thumbnailFor } from './youtube';
import * as spotify from './spotify';
import * as social from './social';
import { loadPage } from './pages';
import { openFile, showInFolder } from './files';
import type { Settings } from './settings';
import type { Downloader } from './downloader';
import type { Binaries } from './binaries';
import type { Format, Link, PublicItem, Source, SpotifyEntity } from './types';

const WIDTH = 400;
const HEIGHT = 150;
const MARGIN = 16;

export interface Offer {
  offerId: string;
  source: Source;
  url: string;
  kind: string;
  id: string | null;
  title: string;
  author: string | null;
  thumbnail: string | null;
  count: number | null;
  infoLoaded: boolean;
  error: string | null;
  jobId: string | null;
  entity: SpotifyEntity | null;
  pending: Promise<void> | null;
}

export type PublicOffer = Omit<Offer, 'pending' | 'entity'>;

export interface ShowPayload {
  state: 'offer';
  offer: PublicOffer;
  defaultFormat: Format;
}

interface PopupDeps {
  settings: Settings;
  downloader: Downloader;
  binaries: Binaries;
  showMainWindow: () => void;
}

// Das kleine Fenster unten links: "Link erkannt, MP3 oder MP4?"
export class PopupManager {
  settings: Settings;
  binaries: Binaries;
  downloader: Downloader;
  showMainWindow: () => void;
  win: BrowserWindow | null = null;
  loaded: Promise<void> | null = null;
  offer: Offer | null = null;
  jobId: string | null = null;
  hideTimer: NodeJS.Timeout | null = null;
  hovering = false;
  visible = false;

  constructor({ settings, downloader, binaries, showMainWindow }: PopupDeps) {
    this.settings = settings;
    this.binaries = binaries;
    this.downloader = downloader;
    this.showMainWindow = showMainWindow;
    downloader.on('changed', (items: PublicItem[]) => this.onQueueChanged(items));
  }

  ensureWindow(): BrowserWindow {
    if (this.win && !this.win.isDestroyed()) return this.win;
    const win = new BrowserWindow({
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
      title: 'Klipp Popup',
      webPreferences: {
        preload: path.join(__dirname, '../preload/popup-preload.js'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
      },
    });
    this.win = win;
    win.setAlwaysOnTop(true, 'floating', 1);
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    win.setMenu(null);
    this.loaded = new Promise(resolve => win.webContents.once('did-finish-load', () => resolve()));
    loadPage(win, 'popup.html');
    win.on('closed', () => { this.win = null; this.visible = false; });
    win.webContents.on('will-navigate', e => e.preventDefault());
    win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
    return win;
  }

  position(): void {
    if (!this.win) return;
    const point = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(point);
    const { x, y, height } = display.workArea;
    this.win.setBounds({ x: Math.round(x + MARGIN), y: Math.round(y + height - HEIGHT - MARGIN), width: WIDTH, height: HEIGHT });
  }

  send(channel: string, payload?: unknown): void {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send(channel, payload);
  }

  async offerLink(link: Link): Promise<void> {
    const isSpotify = link.source === 'spotify';
    const isSocial = link.source === 'tiktok' || link.source === 'instagram';
    const offer: Offer = {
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
        offer.url = entity.url!;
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
    })().catch((err: unknown) => {
      offer.error = err instanceof Error ? err.message : String(err);
    });
    await offer.pending;

    if (this.offer && this.offer.offerId === offer.offerId) {
      this.send('popup:update', { offer: this.publicOffer(offer) });
    } else if (offer.jobId && offer.infoLoaded) {
      // Der Nutzer hat schon geklickt: Titel und Cover am Auftrag nachtragen.
      this.downloader.updateMeta(offer.jobId, { title: offer.title, author: offer.author, thumbnail: offer.thumbnail });
    }
  }

  publicOffer(offer: Offer): PublicOffer {
    const { pending, entity, ...rest } = offer;
    return rest;
  }

  async show(payload: ShowPayload): Promise<void> {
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

  autoHideMs(): number {
    const sec = Number(this.settings.get().popupAutoHideSec);
    return Math.max(4, Number.isFinite(sec) ? sec : 15) * 1000;
  }

  armHideTimer(ms: number): void {
    if (this.hideTimer) clearTimeout(this.hideTimer);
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

  hide(): void {
    if (this.hideTimer) clearTimeout(this.hideTimer);
    this.hideTimer = null;
    this.offer = null;
    this.jobId = null;
    if (!this.visible) return;
    this.visible = false;
    this.hovering = false; // verschwindet das Fenster unter der Maus, kommt kein mouseleave
    this.send('popup:hide');
    setTimeout(() => {
      if (this.win && !this.win.isDestroyed() && !this.visible) this.win.hide();
    }, 260);
  }

  async choose(offerId: string | undefined, format: Format): Promise<PublicItem | null> {
    if (!this.offer || this.offer.offerId !== offerId) return null;
    const offer = this.offer;

    if (offer.source === 'spotify') {
      if (!offer.infoLoaded) {
        this.send('popup:busy', { text: 'Loading Spotify data …' });
        this.armHideTimer(0);
        await offer.pending;
        if (this.offer !== offer) return null;
        if (!offer.infoLoaded) {
          this.send('popup:error', { text: offer.error || 'Couldn’t load Spotify data.' });
          this.armHideTimer(12000);
          return null;
        }
      }
      const entity = offer.entity!;
      let items: PublicItem[];
      try {
        items = this.downloader.addSpotify(entity);
      } catch (err) {
        this.send('popup:error', { text: err instanceof Error ? err.message : String(err) });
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

  onQueueChanged(items: PublicItem[]): void {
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

  setHover(flag: unknown): void {
    this.hovering = Boolean(flag);
  }

  action(name: string): void {
    const item = this.jobId ? this.downloader.find(this.jobId) : null;
    switch (name) {
      case 'showInFolder':
        void showInFolder(item && item.filePath, this.settings.get().downloadDir);
        this.hide();
        break;
      case 'open':
        void openFile(item && item.filePath, this.settings.get().downloadDir);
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

  destroy(): void {
    if (this.hideTimer) clearTimeout(this.hideTimer);
    if (this.win && !this.win.isDestroyed()) this.win.destroy();
    this.win = null;
  }
}
