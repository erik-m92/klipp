'use strict';
const { contextBridge, ipcRenderer } = require('electron');

function on(channel, cb) {
  const handler = (_event, data) => cb(data);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('popup', {
  platform: process.platform,
  choose: (offerId, format) => ipcRenderer.invoke('popup:choose', { offerId, format }),
  dismiss: () => ipcRenderer.invoke('popup:dismiss'),
  hover: (flag) => ipcRenderer.invoke('popup:hover', flag),
  action: (name) => ipcRenderer.invoke('popup:action', { name }),
  onShow: (cb) => on('popup:show', cb),
  onUpdate: (cb) => on('popup:update', cb),
  onJob: (cb) => on('popup:job', cb),
  onHide: (cb) => on('popup:hide', cb),
  onTimer: (cb) => on('popup:timer', cb),
  onBusy: (cb) => on('popup:busy', cb),
  onError: (cb) => on('popup:error', cb),
  onBatch: (cb) => on('popup:batch', cb),
});
