'use strict';
// Gemeinsame Link-Erkennung fuer YouTube, Spotify, TikTok und Instagram.
const { parseYouTubeUrl, extractYouTubeUrl } = require('./youtube');
const { parseSpotifyUrl, extractSpotifyUrl } = require('./spotify');
const { parseSocialUrl, extractSocialUrl } = require('./social');

function parseLink(text) {
  return parseYouTubeUrl(text) || parseSpotifyUrl(text) || parseSocialUrl(text);
}

function extractLink(text) {
  return extractYouTubeUrl(text) || extractSpotifyUrl(text) || extractSocialUrl(text);
}

module.exports = { parseLink, extractLink };
