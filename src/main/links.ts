// Gemeinsame Link-Erkennung fuer YouTube, Spotify, TikTok und Instagram.
import { parseYouTubeUrl, extractYouTubeUrl } from './youtube';
import { parseSpotifyUrl, extractSpotifyUrl } from './spotify';
import { parseSocialUrl, extractSocialUrl } from './social';
import type { Link } from './types';

export function parseLink(text: unknown): Link | null {
  return parseYouTubeUrl(text) || parseSpotifyUrl(text) || parseSocialUrl(text);
}

export function extractLink(text: unknown): Link | null {
  return extractYouTubeUrl(text) || extractSpotifyUrl(text) || extractSocialUrl(text);
}
