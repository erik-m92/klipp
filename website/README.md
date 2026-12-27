# Klipp & KlippChest

Two desktop apps for **macOS and Windows** that work hand in hand for video creators:

- **Klipp** gets media onto your computer: copy a link, pick MP3 or MP4, done.
- **KlippChest** keeps it organized: index your music, clips and images, find anything in seconds and drag it straight into Premiere Pro or DaVinci Resolve.

| | Klipp | KlippChest |
|---|---|---|
| **What it is** | Downloader with clipboard detection | Media library for video editors |
| **Platforms** | macOS (Apple Silicon + Intel), Windows 64-bit | macOS, Windows |
| **Download** | [Releases](https://github.com/erik-m92/klipp-release/releases) | [Releases](https://github.com/erik-m92/klippchest-releases/releases) |

---

## Klipp

**Copy a link. Click once. Done.**

Klipp runs quietly in the background and watches your clipboard. As soon as you copy a supported link, a small popup appears in the bottom-left corner and asks: MP3 or MP4? One click starts the download, the popup shows the progress and offers **Open** and **Show in folder** when the file is ready.

### Supported sources

| Source | What is recognized | MP4 | MP3 |
|---|---|---|---|
| **YouTube** | Videos, Shorts, live recordings, playlists, YouTube Music | yes | yes |
| **Spotify** | Tracks, albums, playlists | – | yes |
| **TikTok** | Videos, including short links from the app | yes | yes |
| **Instagram** | Reels and video posts | yes | yes |

### Highlights

- **Popup that never gets in the way:** it never steals focus, hides by itself after a few seconds and appears on the screen where your mouse is.
- **Whole albums and playlists** with a single click.
- **Main window** with link preview, download queue, quality selection and history.
- **Always up to date:** Klipp fetches and updates its download engine (yt-dlp and ffmpeg) by itself.
- **Free and open source** under the MIT license.

### Install

| File | For |
|---|---|
| `Klipp-<version>-mac-arm64.dmg` | Mac with Apple Silicon (M1 and newer) |
| `Klipp-<version>-mac-x64.dmg` | Mac with Intel processor |
| `Klipp-<version>-win-x64-setup.exe` | Windows 64-bit, installer |
| `Klipp-<version>-win-x64-portable.exe` | Windows 64-bit, no installation needed |

Klipp is not code-signed yet, so your system warns on the first launch:

- **macOS:** drag Klipp into Applications, then right-click the app and choose **Open**. Or run once in Terminal:
  ```bash
  xattr -cr "/Applications/Klipp.app"
  ```
- **Windows:** SmartScreen shows "Unknown publisher". Click **More info**, then **Run anyway**.

---

## KlippChest

**Your media library, one drag away from the timeline.**

KlippChest indexes your own music, clips and images and makes them searchable, playable and draggable. Your files stay exactly where they are: KlippChest only remembers paths and metadata and never copies or moves anything.

### Highlights

- **Fast search** across title, artist, comment and tags, including Cyrillic titles via Latin transliteration. Search by tempo, too: type `120 bpm`.
- **Preview everything:** waveforms, thumbnails, video playback and loudness-matched audio, so every song plays at the same volume.
- **Drag & drop** files straight into Premiere Pro, DaVinci Resolve or any other app.
- **Premiere Pro panel:** set In and Out points in KlippChest, then insert just that part at the playhead. KlippChest also shows which files are already used in your open project.
- **Quick search from anywhere:** a global shortcut (default `Ctrl+Shift+Space`) opens a small search window above any app, drag the result out and keep working.
- **Organize your way:** tags with colors, playlists, ratings, favorites, categories and artist merging.
- **Stem separation:** split a song into vocals, drums, bass, rest and an instrumental mix (optional, set up with one click).
- **Duplicate finder:** finds identical files and safely moves extras to the system trash, keeping tags and playlists.
- **Safety nets:** undo, a trash for removed entries and automatic weekly backups of your library.
- **Runs in the tray** and can start with your system, so shortcuts are always ready.
- **English and German**, switchable without a restart.

### Install

Download the installer for your system from the [Releases page](https://github.com/erik-m92/klippchest-releases/releases). The macOS build is signed and notarized. KlippChest updates itself automatically.

On first start a short introduction helps you pick your language, add your media folders and try the quick search.

---

## Better together

1. Copy a link, and **Klipp** downloads the song or clip into your media folder.
2. **KlippChest** picks it up on the next scan, analyzes tempo and loudness and makes it searchable.
3. Hit the quick search shortcut, find it and drag it into your timeline.

---

## Privacy

Both apps run entirely on your computer. No account, no cloud, no tracking.

## Legal

Please only download content you have the rights to, or whose download is permitted. Respect the terms of service of each platform and the copyright laws of your country.
