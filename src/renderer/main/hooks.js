import { useEffect, useState } from 'react';

// Einstellungen, Warteschlange und Tool-Status aus dem Hauptprozess, jeweils live aktualisiert.
export function useSettings() {
  const [settings, setSettings] = useState(null);
  useEffect(() => {
    window.api.settings.get().then(setSettings);
    return window.api.settings.onChange(setSettings);
  }, []);
  const update = patch => window.api.settings.set(patch).then(setSettings);
  return [settings, update, setSettings];
}

export function useQueue() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    window.api.queue.list().then(setItems);
    return window.api.queue.onChange(setItems);
  }, []);
  return items;
}

export function useBinaries() {
  const [status, setStatus] = useState(null);
  useEffect(() => {
    window.api.binaries.status().then(setStatus);
    return window.api.binaries.onStatus(setStatus);
  }, []);
  return status;
}

export function useAppInfo() {
  const [info, setInfo] = useState(null);
  useEffect(() => {
    window.api.app.info().then(setInfo);
  }, []);
  return info;
}
