import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';

function on<T>(channel: string, cb: (data: T) => void): () => void {
  const handler = (_event: IpcRendererEvent, data: T) => cb(data);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('popup', {
  choose: (offerId: string, format: string) => ipcRenderer.invoke('popup:choose', { offerId, format }),
  dismiss: () => ipcRenderer.invoke('popup:dismiss'),
  hover: (flag: boolean) => ipcRenderer.invoke('popup:hover', flag),
  action: (name: string) => ipcRenderer.invoke('popup:action', { name }),
  onShow: (cb: (data: unknown) => void) => on('popup:show', cb),
  onUpdate: (cb: (data: unknown) => void) => on('popup:update', cb),
  onJob: (cb: (data: unknown) => void) => on('popup:job', cb),
  onHide: (cb: (data: unknown) => void) => on('popup:hide', cb),
  onTimer: (cb: (data: unknown) => void) => on('popup:timer', cb),
  onBusy: (cb: (data: unknown) => void) => on('popup:busy', cb),
  onError: (cb: (data: unknown) => void) => on('popup:error', cb),
  onBatch: (cb: (data: unknown) => void) => on('popup:batch', cb),
});
