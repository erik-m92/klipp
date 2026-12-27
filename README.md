# Klipp

Klipp is a desktop app for **macOS and Windows** that downloads content from **YouTube, Spotify, TikTok and Instagram** as **MP4** (video) or **MP3** (audio).

What makes it different: Klipp runs in the background and watches your clipboard. As soon as you copy a supported link anywhere, a **small popup appears in the bottom-left corner** and asks whether you want the link as MP3 or MP4. One click starts the download. The popup then shows the progress and offers **Open** and **Show in folder** when the file is ready.

Built with **Electron + React**. Downloading and converting is done by [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [ffmpeg](https://ffmpeg.org), which Klipp fetches and keeps up to date by itself. The architecture is inspired by [Arroxy](https://github.com/antonio-orionus/Arroxy).

## Contents

- [Download and install](#download-and-install)
- [Supported sources](#supported-sources)
- [How it works](#how-it-works)
- [Formats and quality](#formats-and-quality)
- [Spotify in detail](#spotify-in-detail)
- [TikTok and Instagram in detail](#tiktok-and-instagram-in-detail)
- [Where files are saved](#where-files-are-saved)
- [Settings](#settings)
- [Running in the background](#running-in-the-background)
- [Helper tools: yt-dlp and ffmpeg](#helper-tools-yt-dlp-and-ffmpeg)
- [Limitations](#limitations)
- [Development](#development)
- [Building installers](#building-installers)
- [Project structure](#project-structure)
- [Security](#security)
- [Legal](#legal)

## Download and install

Get the latest build from the [Releases page](https://github.com/erik-m92/klipp-release/releases).

| File | For |
|---|---|
| `Klipp-<version>-mac-arm64.dmg` | Mac with Apple Silicon (M1 and newer) |
| `Klipp-<version>-mac-x64.dmg` | Mac with Intel processor |
| `Klipp-<version>-win-x64-setup.exe` | Windows 64-bit, installer |
| `Klipp-<version>-win-x64-portable.exe` | Windows 64-bit, runs without installation |

The builds are **not code-signed**, so both systems warn on first launch:

- **macOS:** Gatekeeper blocks the first start. Open the DMG, drag Klipp into Applications, then run this once in Terminal. After that the app starts normally.
  ```bash
  xattr -cr "/Applications/Klipp.app"
  ```
  Alternatively, right-click the app and choose **Open**.
- **Windows:** SmartScreen shows "Unknown publisher". Click **More info**, then **Run anyway**.

On first launch Klipp downloads yt-dlp (and ffmpeg, if none is installed). This needs an internet connection and takes a moment.

### Updates

Klipp checks for a new version on launch and every six hours. It downloads the update in the background, shows a notification and a **Restart to update** button in the sidebar, and installs it when you click the button or the next time you quit Klipp.

- The **portable EXE** cannot replace itself. It only tells you about the new version and links to the download.
- Klipp 1.1.2 and older do not have this feature. Update once by hand from the [Releases page](https://github.com/erik-m92/klipp-release/releases).

## Supported sources

| Source | What is recognized | MP4 | MP3 |
|---|---|---|---|
| **YouTube** | Videos, Shorts, live stream recordings, playlists, YouTube Music | yes | yes |
| **Spotify** | Tracks, albums, playlists | no | yes |
| **TikTok** | Videos, including short links from the app | yes | yes |
| **Instagram** | Reels and video posts | yes | yes |

Recognized link forms:

- **YouTube:** `youtube.com/watch?v=…`, `youtu.be/…`, `youtube.com/shorts/…`, `youtube.com/live/…`, `youtube.com/playlist?list=…`, `music.youtube.com/…`
- **Spotify:** `open.spotify.com/track/…`, `/album/…`, `/playlist/…` (also with a locale prefix such as `/intl-de/`), `spotify:track:…` URIs and `spotify.link` short links
- **TikTok:** `tiktok.com/@name/video/…`, `vm.tiktok.com/…`, `vt.tiktok.com/…`, `tiktok.com/t/…`
- **Instagram:** `instagram.com/reel/…`, `/reels/…`, `/p/…`, `/tv/…`

A video link that also carries a playlist parameter (`watch?v=…&list=…`) is treated as a single video. Only a real playlist link downloads the whole playlist.

## How it works

### The popup

The popup is the fastest way to download. Klipp does not need to be in the foreground.

1. Copy a link anywhere, for example in your browser or in an app.
2. The popup appears in the bottom-left corner with thumbnail, title and the detected source.
3. Click **MP3** or **MP4**. Spotify links only offer MP3.
4. The popup shows progress with percentage, speed and remaining time.
5. When the download is finished it offers **Open** and **Show in folder**.

Good to know:

- The popup never takes focus away from the app you are working in.
- Without a click it hides after 15 seconds (adjustable). A bar at the bottom shows the remaining time.
- While the mouse is over the popup, it stays visible.
- The **X** only closes the popup. A running download continues in the main window.
- Your default format is highlighted.
- With several screens, the popup appears on the screen where the mouse is.
- For Spotify albums and playlists, one click queues all tracks.
- Each link is offered only once. Whatever was in the clipboard when Klipp started is ignored.

### The main window

**Link input**

- Paste a link, or use the **Paste** button to take it from the clipboard.
- Klipp immediately shows a preview with title, creator and thumbnail.
- The link may sit in the middle of other text. Klipp finds it.
- Press Enter or click **Download** to start.
- Unsupported links are rejected with a clear message.

**Download list**

Each entry shows thumbnail, title, source, format, quality and status.

- **Status:** Queued, Running, Done, Error, Cancelled
- **While downloading:** progress bar, downloaded amount, speed, remaining time and the current step, for example "Converting to MP3"
- **Actions:** Cancel, Retry, Open, Show in folder, Remove
- **Clear finished** tidies up the list. The files stay on disk.
- For Spotify, the entry shows which YouTube video was chosen as the audio source.
- If a download fails, the reason is shown directly in the entry.

Several downloads run at the same time, two by default. Further downloads wait in the queue.

## Formats and quality

**MP4 (video)**

| Setting | Meaning |
|---|---|
| Best available | highest resolution, up to 4K or 8K |
| 2160p, 1440p | 4K and 2K |
| **1080p** | default, plays everywhere |
| 720p, 480p | smaller files |

- Video and audio are merged into one MP4 file.
- H.264 video and AAC audio are preferred because they play on every device.
- Title and further metadata are written into the file.

**MP3 (audio)**

| Setting | Meaning |
|---|---|
| **Best** | variable bitrate, roughly 250 kbps, default |
| 320, 192, 128 kbps | fixed bitrate |

- The thumbnail is embedded as cover art.
- Title and creator are stored as tags.

Klipp remembers the chosen quality separately for MP4 and MP3.

## Spotify in detail

Spotify music is copy-protected (DRM) and cannot be downloaded directly. Klipp therefore takes a detour:

1. It reads title, artist, album, year, duration and cover from Spotify. No Spotify account and no API key are needed.
2. It searches for the song on YouTube and scores the first eight results.
3. It downloads the best result as MP3.
4. It writes the Spotify metadata and the Spotify cover into the file.

How Klipp picks the result:

- The duration has to match the original.
- Title and artist have to appear in the result.
- Official audio from the artist's own channel is preferred.
- Live recordings, covers, remixes, karaoke and sped-up versions are penalized, unless the song itself is called that.
- If no result is good enough, Klipp stops with an error instead of downloading the wrong song.

Albums and playlists:

- Every track is searched and downloaded individually.
- Albums get track numbers and their own folder.
- Playlists are saved in a folder named after the playlist.

## TikTok and Instagram in detail

- Public videos work without signing in.
- After a few seconds the popup shows title, creator and thumbnail.
- For MP4, H.264 is preferred over resolution so the file also plays on Windows and in messengers.
- MP3 stores only the audio, which is handy for sounds.
- TikTok's servers occasionally reject a request. Klipp then retries automatically, up to three attempts in total.
- TikTok videos are downloaded the way TikTok delivers them. Whether a watermark is included depends on the video.

## Where files are saved

The default is your **Downloads** folder. You can change it in the settings.

| Content | File name |
|---|---|
| YouTube video | `Title [ID].mp4` or `Title [ID].mp3` |
| YouTube playlist | folder `Playlist name`, inside `01 - Title.mp4` |
| Spotify track | `Artist - Title.mp3` |
| Spotify album | folder `Artist - Album`, inside `01 Title.mp3` |
| Spotify playlist | folder `Playlist name`, inside `Artist - Title.mp3` |
| TikTok video | `Name - Description [ID].mp4` |
| Instagram reel | `Name - Reel ID.mp4` |

Characters that are not allowed in file names are removed. Long TikTok descriptions are shortened to 70 characters.

## Settings

The Settings entry in the sidebar opens the settings.

| Setting | Default | Effect |
|---|---|---|
| Download folder | Downloads | target folder for all files |
| Watch clipboard | on | turns the popup on or off |
| Auto-hide popup | 15 seconds | 4 to 120 seconds |
| Default format | MP4 | preselection in the popup and the main window |
| Keep running in background | on | app stays active after the window is closed |
| Launch at login | off | starts hidden together with the system |
| Notify when done | on | system notification when the window is not in the foreground |
| Simultaneous downloads | 2 | 1 to 4 |

All settings are saved immediately and survive a restart.

## Running in the background

- When you close the window, Klipp keeps running and continues to watch the clipboard.
- On macOS it sits in the **menu bar**, on Windows in the **notification area** next to the clock.
- The menu there offers: **Open Klipp**, **Watch clipboard** (toggle), **Open download folder**, **Quit**.
- Klipp only starts once. Launching it a second time brings the existing window to the front.
- If "Keep running in background" is off, closing the window quits the app.

## Helper tools: yt-dlp and ffmpeg

Klipp relies on two proven open-source tools and manages them on its own:

- **yt-dlp** downloads the content. Klipp fetches it from the official GitHub releases on first launch and updates it once a week. The settings also have an **Update** button.
- **ffmpeg** merges video and audio, converts to MP3 and writes cover art and tags. If ffmpeg is already installed (on the `PATH`, or via Homebrew, MacPorts, WinGet or Chocolatey), Klipp uses that. Otherwise it downloads its own static build and verifies it against a SHA-256 checksum.

An indicator in the top-right corner shows whether both tools are ready. If downloads suddenly start failing, clicking **Update** usually helps, because the platforms change frequently.

yt-dlp needs a JavaScript runtime for YouTube. Klipp uses its own Electron binary for that (`ELECTRON_RUN_AS_NODE`), so nothing else has to be installed.

App data is stored in `~/Library/Application Support/Klipp` (macOS) or `%APPDATA%\Klipp` (Windows). That folder contains `settings.json` and the `bin/` folder with yt-dlp (and ffmpeg, if it had to be downloaded).

## Limitations

- **Private content** does not work: private videos, private Instagram accounts, and anything behind a login or age check.
- **Spotify:** The audio comes from YouTube. For very new or obscure songs the match can be missing or differ from the original. Playlists deliver at most 50 tracks. For single tracks the album name is missing.
- **Instagram:** Klipp downloads the video of a post. Photo-only posts and stories are not supported.
- **High resolutions:** Above 1080p YouTube mostly delivers VP9 or AV1 instead of H.264. The file is still an `.mp4`, but it does not play in every player (VLC yes, QuickTime not always). 1080p is the safest choice.
- **Signing:** The installers are not signed, see [Download and install](#download-and-install).
- **Language:** The interface is in English.

## Development

Requirements: Node.js 20.19 or newer (or 22.12 or newer).

```bash
npm install
npm run dev     # Vite dev server with hot reload + Electron
npm start       # builds the UI and starts Electron without the dev server
npm test        # unit tests for link detection (plain Node, no Electron needed)
```

Regenerate the icons from the SVGs in `branding/` (rendered by Electron):

```bash
npm run icons
```

### Automated end-to-end run

Klipp has test hooks that are only active when certain environment variables are set (see `src/main/devhooks.ts`). They let you drive the app without clicking:

| Variable | Effect |
|---|---|
| `KLIPP_SCREENSHOT_DIR` | folder for screenshots of the main window and the popup |
| `KLIPP_TEST_CLIPBOARD` | link that is written to the clipboard (tests the detection) |
| `KLIPP_TEST_URL` | link that is offered to the popup directly |
| `KLIPP_TEST_FORMAT` | `mp3` or `mp4`, default `mp3` |
| `KLIPP_TEST_DOWNLOAD=1` | picks `KLIPP_TEST_FORMAT` in the popup and downloads |
| `KLIPP_TEST_SETTINGS=1` | also takes a screenshot of the settings |
| `KLIPP_TEST_QUIT=1` | quits the app when the run is finished |

Example: take screenshots, put a link on the clipboard, download a short video as MP3 and quit.

```bash
KLIPP_SCREENSHOT_DIR=/tmp/shots KLIPP_TEST_CLIPBOARD="https://youtu.be/jNQXAC9IVRw" KLIPP_TEST_URL="https://youtu.be/jNQXAC9IVRw" KLIPP_TEST_FORMAT=mp3 KLIPP_TEST_DOWNLOAD=1 KLIPP_TEST_QUIT=1 npm start
```

## Building installers

```bash
npm run dist:mac    # DMG + ZIP for Apple Silicon and Intel
npm run dist:win    # NSIS installer + portable EXE for Windows x64
npm run dist        # both
npm run dist:dir    # unpacked app only, for a quick check
npm run release     # like dist, plus notarization of the macOS app and upload as a draft release
```

The results land in `dist/`. The Windows build also works on a Mac. Packaging is configured in `electron-builder.yml`.

The full release checklist (in German) is in [RELEASE.md](RELEASE.md).

### macOS signing and notarization

Every macOS build is signed with the Developer ID certificate and uses the Hardened Runtime (entitlements in `build/entitlements.mac.plist`). The `dist*` commands only sign, so test builds stay fast. `npm run release` also sets `APPLE_KEYCHAIN_PROFILE=klippchest`, which makes electron-builder notarize and staple the app (a few minutes per architecture). It then uploads the four installers and the files for the automatic updates (`latest.yml`, `latest-mac.yml`, the macOS ZIPs and the blockmaps) as a draft release to [klipp-release](https://github.com/erik-m92/klipp-release/releases) with the `gh` CLI; the draft stays private until you publish it.

Both must be in the login keychain of the build Mac. No credentials are stored in the repo:

- the certificate `Developer ID Application: Erik Michel (92MFC3R22K)`, check with `security find-identity -v -p codesigning`
- the notarytool profile `klippchest`, check with `xcrun notarytool history --keychain-profile klippchest` (create once with `xcrun notarytool store-credentials klippchest`)

Check a finished release build with:

```bash
codesign --verify --deep --strict dist/mac-arm64/Klipp.app
```

```bash
spctl -a -vv dist/mac-arm64/Klipp.app
```

The second command must report `accepted` and `source=Notarized Developer ID`.

The Windows executables are unsigned.

## Project structure

```
src/main/        main process (windows, tray, IPC)
  main.ts        entry point
  settings.ts    settings (JSON in the user data folder)
  binaries.ts    downloads and checks yt-dlp and ffmpeg
  downloader.ts  queue, runs yt-dlp, parses the progress
  clipboard.ts   clipboard watcher (polling)
  popup.ts       the popup window in the bottom-left corner
  updater.ts     automatic updates (electron-updater)
  youtube.ts     YouTube URL detection, oEmbed for title and thumbnail
  spotify.ts     Spotify URL detection, metadata via the embed page (no API key)
  social.ts      TikTok and Instagram URL detection, info via yt-dlp
  links.ts       shared link detection
  pages.ts       loads the UI (Vite server or build)
  devhooks.ts    test hooks (only active with environment variables)
  types.ts       shared data types
src/preload/     bridges between main and renderer process
src/renderer/    UI in React
  index.html, popup.html   entry pages for Vite
  main/          main window: App, DownloadForm, DetailPanel, Settings, hooks
  popup/         the popup
  shared/        theme, UI building blocks and helpers
src/assets/      tray icons
out/             compiled main process, preloads and UI (created by `npm run build`)
build/           app icons (macOS, Windows) for electron-builder
branding/        source SVGs for app and tray icon
scripts/         dev launcher and icon generator
test/            unit tests
vite.config.ts   Vite configuration
tsconfig*.json   TypeScript configuration (renderer / main process)
```

A detailed feature description in German is available in [FUNKTIONEN.md](FUNKTIONEN.md).

## Security

- The UI runs sandboxed with context isolation and without Node integration. It talks to the main process only through the narrow API exposed by the preload scripts.
- The built UI ships with a strict Content Security Policy (`script-src 'self'`).
- Electron fuses are hardened in the packaged app: the app only loads from its ASAR archive, and `NODE_OPTIONS` and the Node inspector arguments are disabled. `runAsNode` stays enabled on purpose, because yt-dlp uses Electron as its JavaScript runtime.
- The bundled ffmpeg download is verified against a pinned SHA-256 checksum.

## Legal

Please only download content you have the rights to, or whose download is permitted. Respect the terms of service of the platforms and the copyright laws of your country.

License: MIT.
