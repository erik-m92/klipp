// Gemeinsame Datenformen des Hauptprozesses.

export type Source = 'youtube' | 'spotify' | 'tiktok' | 'instagram';
export type Format = 'mp3' | 'mp4';
export type Status = 'queued' | 'running' | 'done' | 'error' | 'cancelled';

export interface Link {
  source: Source;
  kind: string; // 'video' | 'playlist' | 'track' | 'album' | 'short'
  id: string | null;
  url: string;
}

export interface MediaInfo {
  title: string | null;
  author: string | null;
  thumbnail: string | null;
  duration?: number | null;
}

export interface SpotifyCollection {
  kind: string;
  name: string;
  owner: string | null;
}

export interface SpotifyTrack {
  source: 'spotify';
  kind: 'track';
  id: string | null;
  url: string | null;
  title: string;
  artists: string[];
  album: string | null;
  albumArtist: string | null;
  year: string | null;
  durationMs: number | null;
  cover: string | null;
  trackNumber: number | null;
  trackTotal: number | null;
  collection: SpotifyCollection | null;
}

export interface SpotifyList {
  source: 'spotify';
  kind: 'album' | 'playlist';
  id: string | null;
  url: string;
  title: string;
  artists: string[];
  year: string | null;
  cover: string | null;
  durationMs: number | null;
  tracks: SpotifyTrack[];
  collection: null;
}

export type SpotifyEntity = SpotifyTrack | SpotifyList;

export interface SettingsData {
  downloadDir: string;
  defaultFormat: Format;
  videoQuality: string;
  audioQuality: string;
  clipboardWatch: boolean;
  popupAutoHideSec: number;
  runInBackground: boolean;
  launchAtLogin: boolean;
  notifyOnDone: boolean;
  maxConcurrent: number;
  backgroundHintShown: boolean;
}

export interface BinaryInfo {
  path: string;
  source: 'managed' | 'system';
  version: string | null;
}

export interface BinStatus {
  ytDlp: BinaryInfo | null;
  ffmpeg: BinaryInfo | null;
  busy: boolean;
  message: string;
  progress: number | null;
  error: string | null;
}

export interface UpdateStatus {
  version: string;
  portable: boolean; // nur Hinweis, keine Installation
}

export interface Match {
  id: string;
  title: string;
  channel: string | null;
  duration: number | null;
  score: number;
  url: string;
}

export interface PublicItem {
  id: string;
  source: Source;
  url: string;
  kind: string;
  format: Format;
  quality: string;
  title: string;
  author: string | null;
  thumbnail: string | null;
  spotify: SpotifyTrack | null;
  match: Match | null;
  status: Status;
  stage: string;
  percent: number;
  downloaded: string;
  total: string;
  speed: string;
  eta: string;
  playlistIndex: number | null;
  playlistCount: number | null;
  currentTitle: string | null;
  filePath: string | null;
  files: string[];
  error: string | null;
  lastError: string | null;
  log: string[];
  addedAt: number;
  finishedAt: number | null;
}
