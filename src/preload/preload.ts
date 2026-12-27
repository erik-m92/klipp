import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
// Reine Durchreiche zum Hauptprozess; die genauen Typen fuer den Renderer stehen in src/renderer/env.d.ts.

function on<T>(channel: string, cb: (data: T) => void): () => void {
  const handler = (_event: IpcRendererEvent, data: T) => cb(data);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('api', {
  platform: process.platform,
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    set: (patch: unknown) => ipcRenderer.invoke('settings:set', patch),
    chooseDownloadDir: () => ipcRenderer.invoke('settings:chooseDir'),
    onChange: (cb: (data: unknown) => void) => on('settings:changed', cb),
  },
  queue: {
    list: () => ipcRenderer.invoke('queue:list'),
    add: (req: unknown) => ipcRenderer.invoke('queue:add', req),
    cancel: (id: string) => ipcRenderer.invoke('queue:cancel', id),
    remove: (id: string) => ipcRenderer.invoke('queue:remove', id),
    retry: (id: string) => ipcRenderer.invoke('queue:retry', id),
    clearFinished: () => ipcRenderer.invoke('queue:clearFinished'),
    onChange: (cb: (data: unknown) => void) => on('queue:changed', cb),
  },
  info: {
    fetch: (text: string) => ipcRenderer.invoke('info:fetch', text),
  },
  binaries: {
    status: () => ipcRenderer.invoke('binaries:status'),
    ensure: () => ipcRenderer.invoke('binaries:ensure'),
    update: () => ipcRenderer.invoke('binaries:update'),
    onStatus: (cb: (data: unknown) => void) => on('binaries:status', cb),
  },
  update: {
    status: () => ipcRenderer.invoke('update:status'),
    install: () => ipcRenderer.invoke('update:install'),
    onStatus: (cb: (data: unknown) => void) => on('update:status', cb),
  },
  clipboard: {
    readText: () => ipcRenderer.invoke('clipboard:read'),
  },
  shell: {
    openPath: (p: string) => ipcRenderer.invoke('shell:openPath', p),
    showInFolder: (p: string) => ipcRenderer.invoke('shell:showInFolder', p),
    openDownloadDir: () => ipcRenderer.invoke('shell:openDownloadDir'),
  },
  app: {
    info: () => ipcRenderer.invoke('app:info'),
  },
});
