import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import type { AppInfo, BinariesStatus, QueueItem, Settings, UpdateStatus } from '../shared/types';

export type UpdateSettings = (patch: Partial<Settings>) => Promise<void>;
export type SetSettings = Dispatch<SetStateAction<Settings | null>>;

// Einstellungen, Warteschlange und Tool-Status aus dem Hauptprozess, jeweils live aktualisiert.
export function useSettings(): [Settings | null, UpdateSettings, SetSettings] {
  const [settings, setSettings] = useState<Settings | null>(null);
  useEffect(() => {
    window.api.settings.get().then(setSettings);
    return window.api.settings.onChange(setSettings);
  }, []);
  const update: UpdateSettings = patch => window.api.settings.set(patch).then(setSettings);
  return [settings, update, setSettings];
}

export function useQueue(): QueueItem[] {
  const [items, setItems] = useState<QueueItem[]>([]);
  useEffect(() => {
    window.api.queue.list().then(setItems);
    return window.api.queue.onChange(setItems);
  }, []);
  return items;
}

export function useBinaries(): BinariesStatus | null {
  const [status, setStatus] = useState<BinariesStatus | null>(null);
  useEffect(() => {
    window.api.binaries.status().then(setStatus);
    return window.api.binaries.onStatus(setStatus);
  }, []);
  return status;
}

export function useUpdate(): UpdateStatus | null {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  useEffect(() => {
    window.api.update.status().then(setStatus);
    return window.api.update.onStatus(setStatus);
  }, []);
  return status;
}

export function useAppInfo(): AppInfo | null {
  const [info, setInfo] = useState<AppInfo | null>(null);
  useEffect(() => {
    window.api.app.info().then(setInfo);
  }, []);
  return info;
}
