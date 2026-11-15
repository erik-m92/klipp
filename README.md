# YT Downloader

Desktop-App für **macOS und Windows**, die Inhalte von **YouTube, Spotify, TikTok und Instagram (Reels)** als **MP4** oder **MP3** herunterlädt. Gebaut mit **Electron + React**.

Eine ausführliche Beschreibung aller Funktionen steht in [FUNKTIONEN.md](FUNKTIONEN.md).

Das Besondere: Die App läuft im Hintergrund und beobachtet die Zwischenablage. Sobald du irgendwo einen unterstützten Link kopierst, erscheint **unten links ein kleines Popup** und fragt, ob du den Link als MP3 oder MP4 laden willst. Ein Klick, fertig. Das Popup zeigt danach den Fortschritt und bietet am Ende „Öffnen“ / „Im Ordner zeigen“ an.

Orientiert an [Arroxy](https://github.com/antonio-orionus/Arroxy): Electron als Hülle, [yt-dlp](https://github.com/yt-dlp/yt-dlp) und [ffmpeg](https://ffmpeg.org) als Download- und Konvertierungs-Engine. Beide werden beim ersten Start automatisch geladen (yt-dlp hält sich danach wöchentlich selbst aktuell), ein auf dem System vorhandenes ffmpeg (z. B. per Homebrew) wird bevorzugt verwendet.

## Funktionen

- MP4 (H.264/AAC bevorzugt, Qualität wählbar: bis 4K, 1440p, 1080p, 720p, 480p)
- MP3 (beste VBR-Qualität oder 320/192/128 kbit/s) inklusive Cover und Metadaten
- **Spotify-Links** (Song, Album, Playlist): Die App liest Titel, Künstler, Album, Jahr, Länge und Cover von Spotify, sucht den Song auf YouTube (bevorzugt offizielles Audio vom Künstlerkanal, Länge muss passen, Live/Cover/Remix werden abgewertet), lädt ihn als MP3 und schreibt die Spotify-Tags samt Cover hinein. Alben landen in einem Ordner „Künstler - Album“ mit Tracknummern, Playlists in einem Ordner mit dem Playlist-Namen. Spotify selbst wird nicht heruntergeladen (DRM); Playlists liefern maximal 50 Songs.
- **TikTok-Videos und Instagram Reels** als MP4 (H.264 bevorzugt) oder MP3, ohne Anmeldung für öffentliche Inhalte
- Zwischenablage-Erkennung für Links von YouTube, Spotify, TikTok und Instagram mit Popup unten links (abschaltbar, Auto-Ausblenden einstellbar)
- Warteschlange mit Fortschritt, Geschwindigkeit, Restzeit, Abbrechen, Erneut versuchen
- Playlists (landen in einem Unterordner mit dem Playlist-Namen)
- Läuft nach dem Schließen des Fensters im Infobereich (Windows) bzw. in der Menüleiste (macOS) weiter
- Optional: Start beim Anmelden, Systembenachrichtigung bei Fertigstellung
- Frei wählbarer Download-Ordner (Standard: Downloads)

## Entwicklung

Voraussetzung: Node.js 20 oder neuer.

```bash
npm install
npm run dev     # Vite-Server mit Hot Reload + Electron
npm start       # baut die Oberfläche und startet Electron ohne Dev-Server
```

Icons neu erzeugen (macOS nutzt `qlmanage`, sonst `rsvg-convert` oder ImageMagick):

```bash
npm run icons
```

Automatisierter Test ohne Klicken (macht Screenshots, schreibt einen Link in die Zwischenablage, lädt ein kurzes Video und beendet sich; siehe `src/main/devhooks.js`):

```bash
YTDL_SCREENSHOT_DIR=/tmp/shots YTDL_TEST_CLIPBOARD="https://youtu.be/jNQXAC9IVRw" YTDL_TEST_URL="https://youtu.be/jNQXAC9IVRw" YTDL_TEST_FORMAT=mp3 YTDL_TEST_DOWNLOAD=1 YTDL_TEST_QUIT=1 npm start
```

## Installer bauen

```bash
npm run dist:mac    # DMG + ZIP für Apple Silicon und Intel (dist/)
npm run dist:win    # NSIS-Installer + portable EXE für Windows x64 (dist/)
npm run dist        # beides
```

Der Windows-Build funktioniert auch auf dem Mac. Beide Builds sind **nicht signiert**:

- **macOS**: Gatekeeper blockiert den ersten Start. Einmal im Terminal ausführen, danach startet die App normal:
  ```bash
  xattr -cr "/Applications/YT Downloader.app"
  ```
  Alternativ: Rechtsklick auf die App → „Öffnen“.
- **Windows**: SmartScreen zeigt „Unbekannter Herausgeber“. „Weitere Informationen“ → „Trotzdem ausführen“.

## Aufbau

```
src/main/        Hauptprozess (Fenster, Tray, IPC)
  main.js        Einstiegspunkt
  settings.js    Einstellungen (JSON im Benutzerdatenordner)
  binaries.js    lädt/prüft yt-dlp und ffmpeg
  downloader.js  Warteschlange, startet yt-dlp, parst den Fortschritt
  clipboard.js   Zwischenablage-Überwachung (Polling)
  popup.js       das Popup-Fenster unten links
  youtube.js     YouTube-URL-Erkennung, oEmbed für Titel und Thumbnail
  spotify.js     Spotify-URL-Erkennung, Metadaten über die Embed-Seite (kein API-Key nötig)
  social.js      TikTok- und Instagram-URL-Erkennung, Infos über yt-dlp
  links.js       gemeinsame Link-Erkennung
  pages.js       lädt die Oberfläche (Vite-Server oder Build)
  devhooks.js    Test-Hooks (nur mit Umgebungsvariablen aktiv)
src/preload/     Brücken zwischen Haupt- und Renderer-Prozess
src/renderer/    Oberfläche in React
  index.html, popup.html   Einstiegsseiten für Vite
  main/          Hauptfenster: App, DownloadForm, QueueItem, SettingsSheet, hooks
  popup/         das Popup
  shared/        Icons und Hilfsfunktionen
out/renderer/    gebaute Oberfläche (entsteht durch `npm run build`)
vite.config.mjs  Vite-Konfiguration
src/assets/      Tray-Icons
build/           App-Icon für electron-builder
```

Daten der App: `~/Library/Application Support/YT Downloader` (macOS) bzw. `%APPDATA%\YT Downloader` (Windows). Dort liegen `settings.json` und der Ordner `bin/` mit yt-dlp (und ffmpeg, falls es geladen werden musste).

## Hinweise

- yt-dlp braucht für YouTube eine JavaScript-Laufzeit. Die App nutzt dafür ihr eigenes Electron (`ELECTRON_RUN_AS_NODE`), es muss also nichts zusätzlich installiert werden.
- Bei „Beste verfügbare“ Qualität liefert YouTube über 1080p meist VP9/AV1 statt H.264. Die Datei ist dann trotzdem eine .mp4, läuft aber nicht in jedem Player (VLC ja, QuickTime teils nicht). 1080p ist die kompatibelste Wahl.
- Bitte nur Inhalte herunterladen, für die du die Rechte hast.
