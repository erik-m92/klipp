'use strict';
const { contextBridge, ipcRenderer } = require('electron');

function on(channel, cb) {
  const handler = (_event, data) => cb(data);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('api', {
  platform: process.platform,
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    set: (patch) => ipcRenderer.invoke('settings:set', patch),
    chooseDownloadDir: () => ipcRenderer.invoke('settings:chooseDir'),
    onChange: (cb) => on('settings:changed', cb),
  },
  queue: {
    list: () => ipcRenderer.invoke('queue:list'),
    add: (req) => ipcRenderer.invoke('queue:add', req),
    cancel: (id) => ipcRenderer.invoke('queue:cancel', id),
    remove: (id) => ipcRenderer.invoke('queue:remove', id),
    retry: (id) => ipcRenderer.invoke('queue:retry', id),
    clearFinished: () => ipcRenderer.invoke('queue:clearFinished'),
    onChange: (cb) => on('queue:changed', cb),
  },
  info: {
    fetch: (text) => ipcRenderer.invoke('info:fetch', text),
  },
  binaries: {
    status: () => ipcRenderer.invoke('binaries:status'),
    ensure: () => ipcRenderer.invoke('binaries:ensure'),
    update: () => ipcRenderer.invoke('binaries:update'),
    onStatus: (cb) => on('binaries:status', cb),
  },
  clipboard: {
    readText: () => ipcRenderer.invoke('clipboard:read'),
  },
  shell: {
    openPath: (p) => ipcRenderer.invoke('shell:openPath', p),
    showInFolder: (p) => ipcRenderer.invoke('shell:showInFolder', p),
    openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
    openDownloadDir: () => ipcRenderer.invoke('shell:openDownloadDir'),
  },
  app: {
    info: () => ipcRenderer.invoke('app:info'),
  },
});
