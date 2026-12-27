/// <reference types="vite/client" />
import type { AddRequest, AppInfo, BinariesStatus, Format, LinkInfo, Offer, PopupAction, QueueItem, Settings, UpdateStatus } from './shared/types';

type Unsubscribe = () => void;

// Spiegelt src/preload/preload.ts
interface Api {
  platform: string;
  settings: {
    get(): Promise<Settings>;
    set(patch: Partial<Settings>): Promise<Settings>;
    chooseDownloadDir(): Promise<Settings>;
    onChange(cb: (settings: Settings) => void): Unsubscribe;
  };
  queue: {
    list(): Promise<QueueItem[]>;
    add(req: AddRequest): Promise<QueueItem>;
    cancel(id: string): Promise<unknown>;
    remove(id: string): Promise<unknown>;
    retry(id: string): Promise<boolean>;
    clearFinished(): Promise<unknown>;
    onChange(cb: (items: QueueItem[]) => void): Unsubscribe;
  };
  info: {
    fetch(text: string): Promise<LinkInfo | null>;
  };
  binaries: {
    status(): Promise<BinariesStatus>;
    ensure(): Promise<BinariesStatus>;
    update(): Promise<unknown>;
    onStatus(cb: (status: BinariesStatus) => void): Unsubscribe;
  };
  update: {
    status(): Promise<UpdateStatus | null>;
    install(): Promise<void>;
    onStatus(cb: (status: UpdateStatus) => void): Unsubscribe;
  };
  clipboard: {
    readText(): Promise<string>;
  };
  shell: {
    openPath(p: string): Promise<void>;
    showInFolder(p: string): Promise<void>;
    openDownloadDir(): Promise<string>;
  };
  app: {
    info(): Promise<AppInfo>;
  };
}

// Spiegelt src/preload/popup-preload.ts
interface PopupApi {
  choose(offerId: string, format: Format): Promise<unknown>;
  dismiss(): Promise<void>;
  hover(flag: boolean): Promise<void>;
  action(name: PopupAction): Promise<void>;
  onShow(cb: (p: { state: 'offer'; offer: Offer; defaultFormat: Format }) => void): Unsubscribe;
  onUpdate(cb: (p: { offer: Offer }) => void): Unsubscribe;
  onJob(cb: (p: { item: QueueItem }) => void): Unsubscribe;
  onHide(cb: () => void): Unsubscribe;
  onTimer(cb: (p: { ms: number }) => void): Unsubscribe;
  onBusy(cb: (p: { text?: string }) => void): Unsubscribe;
  onError(cb: (p: { text?: string }) => void): Unsubscribe;
  onBatch(cb: (p: { count: number; title: string }) => void): Unsubscribe;
}

declare global {
  interface Window {
    api: Api;
    popup: PopupApi;
  }
}
