// Datenformen, wie sie der Hauptprozess ueber IPC liefert (src/main/*).

export type Source = 'youtube' | 'spotify' | 'tiktok' | 'instagram';
export type Format = 'mp4' | 'mp3';
export type Status = 'queued' | 'running' | 'done' | 'error' | 'cancelled';

export interface Settings {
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

export interface SpotifyTrack {
  source: 'spotify';
  kind: 'track';
  id: string;
  url: string;
  title: string;
  artists: string[];
  album: string | null;
  albumArtist: string | null;
  year: string | null;
  durationMs: number | null;
  cover: string | null;
  trackNumber: number | null;
  trackTotal: number | null;
  collection: { kind: 'album' | 'playlist'; name: string; owner: string | null } | null;
}

export interface SpotifyCollection {
  source: 'spotify';
  kind: 'album' | 'playlist';
  id: string;
  url: string;
  title: string;
  artists: string[];
  year: string | null;
  cover: string | null;
  durationMs: number | null;
  tracks: SpotifyTrack[];
  collection: null;
}

export type SpotifyEntity = SpotifyTrack | SpotifyCollection;

export interface YouTubeMatch {
  id: string;
  title: string;
  channel: string | null;
  duration: number | null;
  score: number;
  url: string;
}

export interface QueueItem {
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
  match: YouTubeMatch | null;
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

export interface Tool {
  path: string;
  source: 'managed' | 'system';
  version: string | null;
}

export interface BinariesStatus {
  ytDlp: Tool | null;
  ffmpeg: Tool | null;
  busy: boolean;
  message: string;
  progress: number | null;
  error: string | null;
}

export interface UpdateStatus {
  version: string;
  portable: boolean;
}

export interface AppInfo {
  version: string;
  platform: string;
  userData: string;
}

// Antwort von info:fetch (Vorschau im Hauptfenster).
export interface LinkInfo {
  source: Source;
  kind: string;
  id: string | null;
  url: string;
  title: string | null;
  author: string | null;
  thumbnail: string | null;
  count?: number | null;
  entity?: SpotifyEntity;
}

export interface AddRequest {
  url: string;
  format: Format;
  quality: string;
  title?: string | null;
  author?: string | null;
  thumbnail?: string | null;
  entity?: SpotifyEntity | null;
}

// Angebot im Popup (popup.js publicOffer).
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
}

export type PopupAction = 'showInFolder' | 'open' | 'showApp';
