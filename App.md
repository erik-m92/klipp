# Klipp: App-Beschreibung für den Nachbau in Swift

Stand: Version 1.1.0 (Electron). Diese Datei beschreibt, was die App tut, wie sie es intern macht und womit man jeden Teil in Swift/SwiftUI für macOS umsetzt. Was der Nutzer sieht, steht ausführlicher in [FUNKTIONEN.md](FUNKTIONEN.md).

## 1. Was die App ist

Klipp ist eine Menüleisten-App. Sie lädt Inhalte von **YouTube, Spotify, TikTok und Instagram** als **MP4** oder **MP3**. Sie beobachtet die Zwischenablage. Wird ein passender Link kopiert, erscheint unten links ein kleines Popup, und ein Klick startet den Download. Ein Hauptfenster zeigt die Warteschlange und die Einstellungen.

Die eigentliche Arbeit machen zwei externe Programme: **yt-dlp** (Download) und **ffmpeg** (Zusammenfügen, MP3, Cover, Tags). Die App ist eine Oberfläche mit Warteschlange um diese beiden.

## 2. Aufbau heute (Electron) und in Swift

| Heute (Electron) | Datei | In Swift |
|---|---|---|
| Hauptprozess, Fenster, Tray, IPC | `src/main/main.ts` | `@main App` mit `MenuBarExtra` + `Window`, kein IPC nötig |
| Einstellungen als JSON | `src/main/settings.ts` | `@AppStorage` / `UserDefaults` |
| Zwischenablage abfragen | `src/main/clipboard.ts` | `NSPasteboard.general.changeCount` per `Timer` |
| Link-Erkennung | `youtube.ts`, `spotify.ts`, `social.ts`, `links.ts` | `URLComponents` + `NSRegularExpression` / Swift Regex |
| Popup-Fenster | `src/main/popup.ts` | `NSPanel` (nonactivating) mit `NSHostingView` |
| Warteschlange, yt-dlp-Aufrufe | `src/main/downloader.ts` | `@Observable`-Klasse + `Process` + Swift Concurrency |
| yt-dlp/ffmpeg holen und prüfen | `src/main/binaries.ts` | `URLSession` + `CryptoKit` (SHA-256) + `Process` |
| Spotify-Metadaten | `src/main/spotify.ts` | `URLSession` + `JSONSerialization` |
| Oberfläche (React) | `src/renderer/**` | SwiftUI-Views |
| Mitteilungen | `Notification` | `UserNotifications` (`UNUserNotificationCenter`) |
| Autostart | `app.setLoginItemSettings` | `SMAppService.mainApp.register()` (ServiceManagement) |
| Nur eine Instanz | `requestSingleInstanceLock` | bei macOS-Apps automatisch |
| Datei öffnen / im Finder zeigen | `shell.openPath`, `showItemInFolder` | `NSWorkspace.shared.open(_:)`, `activateFileViewerSelecting(_:)` |
| Ordner wählen | `dialog.showOpenDialog` | `NSOpenPanel` (`canChooseDirectories = true`) |

## 3. Datenmodell

### Link (Ergebnis der Erkennung)

```swift
enum Source: String, Codable { case youtube, spotify, tiktok, instagram }

struct Link: Equatable {
    var source: Source
    var kind: String   // youtube: "video" | "playlist"; spotify: "track" | "album" | "playlist" | "short"; tiktok/instagram: "video"
    var id: String?
    var url: URL       // normalisierte URL
}
```

### Download-Auftrag

```swift
enum Status: String { case queued, running, done, error, cancelled }
enum Format: String { case mp4, mp3 }

@Observable final class DownloadItem: Identifiable {
    let id = UUID()
    var source: Source
    var url: URL
    var kind: String
    var format: Format
    var quality: String          // siehe Abschnitt 6
    var title: String
    var author: String?
    var thumbnail: URL?
    var spotify: SpotifyTrack?   // nur bei Spotify
    var match: YouTubeMatch?     // gewählter YouTube-Treffer bei Spotify
    var status: Status = .queued
    var stage = "Queued"         // "Downloading", "Converting to MP3", ...
    var percent: Double = 0
    var downloaded = "", total = "", speed = "", eta = ""
    var playlistIndex: Int?, playlistCount: Int?
    var currentTitle: String?
    var files: [URL] = []        // fertige Dateien
    var error: String?
    var log: [String] = []       // letzte ~200 Zeilen, für die Detailansicht
    var addedAt = Date(), finishedAt: Date?
    var process: Process?        // laufender yt-dlp-Prozess (zum Abbrechen)
}
```

### Einstellungen (alle mit Standardwert)

| Schlüssel | Typ | Standard | Bereich |
|---|---|---|---|
| `downloadDir` | Pfad | `~/Downloads` | |
| `defaultFormat` | `mp4`/`mp3` | `mp4` | |
| `videoQuality` | String | `1080` | `best`, `2160`, `1440`, `1080`, `720`, `480` |
| `audioQuality` | String | `0` | `0` (beste VBR), `320K`, `192K`, `128K` |
| `clipboardWatch` | Bool | `true` | |
| `popupAutoHideSec` | Int | `15` | 4 bis 120 |
| `runInBackground` | Bool | `true` | |
| `launchAtLogin` | Bool | `false` | |
| `notifyOnDone` | Bool | `true` | |
| `maxConcurrent` | Int | `2` | 1 bis 4 |

## 4. Funktionen im Einzelnen

### 4.1 Link-Erkennung

Zwei Funktionen pro Quelle, in dieser Reihenfolge geprüft: YouTube, Spotify, TikTok/Instagram.

- `parse(text)`: Der ganze Text muss genau ein Link sein (kein Leerzeichen). Fehlt `https://`, wird es ergänzt. Wird von der Zwischenablage-Überwachung benutzt.
- `extract(text)`: Sucht den ersten passenden Link irgendwo im Text. Satzzeichen am Ende (`)>]"',.`) werden abgeschnitten. Wird vom Eingabefeld und vom Paste-Button benutzt.

| Quelle | Hosts | Pfade |
|---|---|---|
| YouTube | `youtube.com`, `www.`, `m.`, `music.`, `youtu.be`, `youtube-nocookie.com` | `/watch?v=ID` (Video), `/watch?list=` ohne `v` und `/playlist?list=` (Playlist), `/shorts/`, `/live/`, `/embed/`, `/v/`, `youtu.be/ID`. ID: `[\w-]{6,}` |
| Spotify | `open.spotify.com`, `play.spotify.com` | `/(intl-xx/)?(embed/)?(track\|album\|playlist)/ID`, ID genau 22 Zeichen `[A-Za-z0-9]` |
| Spotify | `spotify:track:ID` usw. | URI-Form |
| Spotify | `spotify.link`, `spotify.app.link` | Kurzlink, wird per HTTP-Weiterleitung aufgelöst |
| TikTok | `tiktok.com`, `www.`, `m.`, `vm.`, `vt.` | `/@name/video/123`, `/v/123`, `vm./vt.tiktok.com/CODE`, `/t/CODE` |
| Instagram | `instagram.com`, `www.`, `m.`, `instagr.am` | `/(user/)?(reel\|reels\|p\|tv)/CODE`, nicht `audio` |

Für die Link-Erkennung gibt es heute Tests (`test/links.test.mts`). Die Fälle dort eignen sich direkt als XCTest-/Swift-Testing-Fälle.

### 4.2 Zwischenablage-Überwachung

- Alle **700 ms** wird die Zwischenablage gelesen. In Swift reicht ein Vergleich von `NSPasteboard.general.changeCount`, erst bei Änderung wird `string(forType: .string)` gelesen.
- Was beim Start schon in der Zwischenablage liegt, wird ignoriert.
- Gleicher Text wie zuletzt: ignorieren. Leer oder länger als 2000 Zeichen: ignorieren.
- Ist `parse(text)` ein Link, wird das Popup gezeigt.
- Ein- und ausschaltbar über `clipboardWatch` und das Menüleisten-Menü.

### 4.3 Vorschau-Infos (Titel, Urheber, Bild)

| Quelle | Weg | Dauer |
|---|---|---|
| YouTube | oEmbed: `GET https://www.youtube.com/oembed?format=json&url=<URL>` → `title`, `author_name`, `thumbnail_url`. Sofort-Vorschaubild: `https://i.ytimg.com/vi/<ID>/mqdefault.jpg` | schnell, Timeout 7 s |
| Spotify | Embed-Seite, siehe 4.6 | schnell |
| TikTok, Instagram | `yt-dlp --no-warnings --no-playlist -J -- <URL>` → JSON: `title`, `uploader`/`channel`/`creator`, `thumbnail`, `duration`. Bei Instagram ist der Titel die erste Zeile von `description`. Titel auf 90 Zeichen kürzen | einige Sekunden, Timeout 30 s |

### 4.4 Warteschlange

- Neue Aufträge kommen oben in die Liste. Abgearbeitet wird die älteste wartende zuerst.
- Höchstens `maxConcurrent` laufen gleichzeitig. Nach jedem Ende rückt der nächste nach.
- Vor dem Start wartet ein Auftrag, bis yt-dlp/ffmpeg bereit sind („Waiting for tools …“).
- Aktionen: **Cancel** (wartend: sofort; laufend: Prozess beenden mit `SIGINT`, nach 4 s `SIGKILL`), **Retry** (nur bei Fehler/Abbruch), **Remove**, **Clear finished** (Dateien bleiben).
- Fortschritts-Updates an die Oberfläche höchstens alle 200 ms, Statuswechsel sofort.
- Liste filterbar nach Tab (All, Active, Done, Failed), Quelle und Suchtext (Titel, Urheber), sortierbar nach Titel, Format, Status, Fortschritt.
- Die Liste wird **nicht** gespeichert. Nach einem Neustart ist sie leer.

### 4.5 Download YouTube, TikTok, Instagram (über yt-dlp)

Gemeinsame Argumente:

```
--no-colors --newline --progress --no-simulate --no-mtime
--progress-template "download:[P]%(progress._percent_str)s|%(progress._downloaded_bytes_str|)s|%(progress._total_bytes_str|)s|%(progress._total_bytes_estimate_str|)s|%(progress._speed_str|)s|%(progress._eta_str|)s"
--progress-template "postprocess:[PP]%(progress.status)s|%(progress.postprocessor)s"
--print "before_dl:[ITEM]%(playlist_index|)s|%(playlist_count|)s|%(title)s"
--print "before_dl:[THUMB]%(thumbnail|)s"
--print "after_move:filepath"
--ffmpeg-location <ffmpeg>
--embed-metadata
```

Ausgabepfad (`-o`) je Quelle:

| Fall | Vorlage |
|---|---|
| YouTube-Video | `<dir>/%(title)s [%(id)s].%(ext)s` + `--no-playlist` |
| YouTube-Playlist | `<dir>/%(playlist_title)s/%(playlist_index)s - %(title)s.%(ext)s` + `--yes-playlist` |
| TikTok | `<dir>/%(uploader\|TikTok)s - %(title).70s [%(id)s].%(ext)s` + `--no-playlist` |
| Instagram | `<dir>/%(channel,uploader\|Instagram)s - Reel %(id)s.%(ext)s` + `--no-playlist` |

Format:

- **MP3:** `-f ba/b -x --audio-format mp3 --audio-quality <0|320K|192K|128K> --embed-thumbnail`
- **MP4:** `-f bv*+ba/b -S <sort> --merge-output-format mp4 --remux-video mp4`
  - YouTube: `-S res:<q>,fps,vcodec:h264,acodec:aac,ext:mp4:m4a` (bei `best` nur `res`)
  - TikTok/Instagram: `-S vcodec:h264,res:<q>,fps,acodec:aac,ext:mp4:m4a` (H.264 vor Auflösung)

Am Ende `-- <URL>`.

Ausgabe von yt-dlp zeilenweise lesen (stdout **und** stderr, im Quiet-Modus landen Fortschrittszeilen auf stderr):

| Zeile beginnt mit | Bedeutung |
|---|---|
| `[P]` | Fortschritt: Prozent, geladen, gesamt, Schätzung, Geschwindigkeit, Restzeit, getrennt durch `\|` |
| `[PP]started\|Name` | Nachbearbeitung, Name übersetzen: `ExtractAudio` → „Converting to MP3“, `Merger` → „Merging video and audio“, `EmbedThumbnail` → „Embedding cover“, `Metadata`/`FFmpegMetadata` → „Writing metadata“, `VideoRemuxer` → „Converting container“, `MoveFiles` → „Moving file“ |
| `[ITEM]i\|n\|Titel` | neuer Eintrag (Playlist-Position, echter Titel) |
| `[THUMB]url` | Vorschaubild, falls noch keins da ist |
| absoluter Pfad | fertige Datei |
| `ERROR: ...` | letzte Fehlermeldung, bereinigt (ohne `ERROR:`, ohne `[extractor] id:`, ohne „Please report this issue …“) |

Wiederholung: Endet yt-dlp mit einem Fehler, der „403“ enthält, bis zu **3 Versuche** mit 1,5 s Pause (vor allem TikTok).

Playlist mit Fehler: Meldung „X of Y downloaded.“ plus Fehlertext.

### 4.6 Spotify

Spotify-Audio ist DRM-geschützt. Die App lädt nur die Metadaten von Spotify und den Ton von YouTube.

**Metadaten** (ohne Konto, ohne API-Schlüssel):

1. Kurzlinks über die HTTP-Weiterleitung auflösen.
2. `GET https://open.spotify.com/embed/<kind>/<id>` mit Browser-User-Agent.
3. Im HTML `<script id="__NEXT_DATA__" type="application/json">…</script>` suchen, JSON parsen, Objekt unter `props.pageProps.state.data.entity`.
4. Song: `name`, `artists[].name`, `duration` (ms), `releaseDate.isoString` (Jahr), größtes Bild aus `visualIdentity.image[]` oder `coverArt.sources[]`.
5. Album/Playlist: `name`, `subtitle` (Künstler bzw. Besitzer), `trackList[]` mit `uri`, `title`, `subtitle` (Künstler, mit Komma getrennt), `duration`. Höchstens 50 Songs.

Album und Playlist werden in einzelne Song-Aufträge zerlegt. Album-Songs bekommen Albumname, Albumkünstler, Jahr, Cover, Tracknummer und Trackanzahl. Playlist-Songs holen ihre Daten beim Start einzeln nach.

**YouTube-Suche:** `yt-dlp --no-warnings --flat-playlist -J -- "ytsearch8:<Künstler> - <Titel>"`, dann jeden der 8 Treffer bewerten:

| Kriterium | Punkte |
|---|---|
| Längenabweichung ≤2 s / ≤5 / ≤10 / ≤20 / ≤45 / mehr | +40 / +30 / +18 / +5 / −10 / −40 |
| Kerntitel (ohne Klammern und „feat.“) im Treffer-Titel | +25, sonst anteilig −10 bis +10 nach Wörtern |
| Künstler in Titel oder Kanal | +20, sonst −10 |
| Kanal ist der Künstler | +10 |
| Kanal endet auf „ - Topic“ | +15 |
| „official audio“ / „audio“ / „lyrics“ | +12 / +4 / +3 |
| „official video“ | +2 |
| Störwort (live, cover, remix, karaoke, instrumental, reaction, sped up, slowed, nightcore, 8d, reverb, acoustic, tutorial, lesson, parody, mashup, extended, edit, concert, rehearsal, teaser, trailer, snippet, preview), außer es steht im Spotify-Titel | je −30 |
| Aufrufe | +log10(Aufrufe), höchstens +8 |

Vergleich immer auf normalisiertem Text: klein, Akzente entfernt, `&` → `and`, nur `a-z0-9` und Leerzeichen. Bester Treffer unter **20 Punkten**: abbrechen mit „No good match on YouTube“.

**Laden und taggen:**

1. Treffer mit yt-dlp als MP3 in einen Temp-Ordner laden.
2. Spotify-Cover laden.
3. ffmpeg schreibt die Zieldatei neu, ohne Neukodierung:
   ```
   ffmpeg -y -hide_banner -loglevel error -i in.mp3 -i cover.jpg -map 0:a -map 1 -c copy
     -map_metadata -1 -id3v2_version 3 -write_id3v1 1
     -metadata title=… -metadata artist=… -metadata album_artist=… -metadata album=…
     -metadata date=… -metadata track=n/N -metadata comment=<Spotify-URL>
     -metadata:s:v title="Album cover" -metadata:s:v comment="Cover (front)" -disposition:v attached_pic
     out.mp3
   ```
4. Temp-Ordner löschen.

Zielpfade: Song `<dir>/Künstler - Titel.mp3`, Album `<dir>/Albumkünstler - Album/01 Titel.mp3`, Playlist `<dir>/Playlist-Name/Künstler - Titel.mp3`. Zwei verschiedene Songs mit gleichem Namen in derselben Sitzung bekommen ` (2)`, ` (3)` angehängt.

Dateinamen bereinigen: `\ / : * ? " < > |` und Steuerzeichen entfernen, Leerzeichen zusammenfassen, Punkte am Anfang und Punkte/Leerzeichen am Ende entfernen, höchstens 150 Zeichen, leer → „Untitled“.

### 4.7 Hilfsprogramme yt-dlp und ffmpeg

Ablage: `~/Library/Application Support/Klipp/bin/`.

**ffmpeg:** Zuerst ein vorhandenes suchen (`which ffmpeg`, `/opt/homebrew/bin/ffmpeg`, `/usr/local/bin/ffmpeg`, `/opt/local/bin/ffmpeg`, dann die eigene Kopie). Gilt, wenn `ffmpeg -version` antwortet. Sonst laden von `https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1/ffmpeg-darwin-<arm64|x64>.gz`, entpacken (gzip), **SHA-256 prüfen** (Werte in `src/main/binaries.ts`), `chmod 755`.

**yt-dlp:** Eigene Kopie bevorzugen. Fehlt sie, laden von `https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos` (Universal Binary). Notfalls `which yt-dlp`. Gilt, wenn `--version` eine Version `JJJJ.MM.TT` liefert.

**Auto-Update:** Einmal pro Woche `yt-dlp -U`. Zeitstempel in `bin/yt-dlp.lastcheck`. Nach einem Fehlschlag am nächsten Tag erneut. Downloads warten, solange das Update läuft. Knopf **Update** in den Einstellungen macht dasselbe sofort.

Downloads immer in `<datei>.part` schreiben und erst am Ende umbenennen. Fortschritt in der Statusanzeige zeigen.

**Wichtig für Swift: JavaScript-Laufzeit.** yt-dlp braucht für YouTube eine JS-Laufzeit. Electron gibt sich selbst als Node aus (`--no-js-runtimes --js-runtimes node:<electron>` mit `ELECTRON_RUN_AS_NODE=1`). Eine Swift-App hat das nicht. Optionen: **deno** wie yt-dlp und ffmpeg selbst laden und mit `--js-runtimes deno:<pfad>` übergeben (empfohlen von yt-dlp), oder ein vorhandenes `node`/`deno` suchen. Ohne Laufzeit fallen bei YouTube Formate weg oder Downloads schlagen fehl.

Umgebung für yt-dlp: `PYTHONIOENCODING=utf-8`, `PYTHONUTF8=1`.

## 5. Oberfläche

### 5.1 Popup unten links

- Fenster ohne Rahmen, immer im Vordergrund, auf allen Spaces und über Vollbild-Apps, **nimmt keinen Fokus** (Swift: `NSPanel` mit `.nonactivatingPanel`, `level = .floating`, `collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]`, `orderFrontRegardless()`).
- Erscheint unten links auf dem Bildschirm, auf dem die Maus ist (`NSEvent.mouseLocation`, passenden `NSScreen` suchen, `visibleFrame`).
- Inhalt: Vorschaubild, Titel, Quelle, Knöpfe **MP3** und **MP4** (Standardformat hervorgehoben), bei Spotify nur „Get MP3“, bei Spotify-Listen „alle Songs einreihen“.
- Schließt sich nach `popupAutoHideSec`, Balken unten zeigt die Restzeit. Maus darüber hält den Timer an.
- Nach dem Klick: Fortschritt (Prozent, Geschwindigkeit, Restzeit), am Ende **Open** und **Show in folder**.
- **X** schließt nur das Popup, der Download läuft weiter.
- Derselbe Link wird nicht zweimal angeboten.

### 5.2 Hauptfenster

- **Seitenleiste:** Downloads, Settings. Oben rechts Statusanzeige für yt-dlp und ffmpeg.
- **Eingabe:** Textfeld, Paste-Knopf, Format MP4/MP3, Qualitätsauswahl, Download-Knopf, Enter startet. Vorschau erscheint beim Tippen/Einfügen. Nicht unterstützte Links: klare Fehlermeldung.
- **Liste:** Vorschaubild, Titel, Quelle (Farbpunkt: YouTube neutral, Spotify grün, TikTok cyan, Instagram pink), Format und Qualität, Status, Fortschrittsbalken, Arbeitsschritt, Geschwindigkeit, Restzeit. Aktionen pro Eintrag. Tabs, Quellenfilter, Suche, Sortierung.
- **Detailansicht** eines Eintrags: alle Angaben, gewählter YouTube-Treffer bei Spotify, Log-Zeilen, Fehlertext, Dateien.
- **Settings:** alle Einstellungen aus Abschnitt 3, Ordnerwahl, Tool-Versionen mit **Update**-Knopf.
- Oberfläche auf Englisch, nur Rot als zusätzliche Farbe für Fehler und Löschen. Schrift heute Geist, in Swift reicht die Systemschrift.

### 5.3 Menüleiste und Hintergrund

- Symbol in der Menüleiste (Template-Bild `src/assets/trayTemplate.png`). Menü: Fenster öffnen, Zwischenablage überwachen an/aus, Download-Ordner öffnen, Beenden.
- Fenster schließen: App läuft weiter, wenn `runInBackground` an ist, sonst beendet sie sich. Beim ersten Mal ein Hinweis, dass die App weiterläuft.
- Autostart startet versteckt (nur Menüleiste).
- Mitteilung bei fertigem oder fehlgeschlagenem Download, wenn das Fenster nicht vorne ist und `notifyOnDone` an ist.
- In Swift: `LSUIElement` nicht setzen, wenn das Dock-Symbol bleiben soll; sonst per `NSApp.setActivationPolicy(.accessory/.regular)` umschalten, je nachdem ob das Fenster offen ist.

## 6. Qualitätsstufen

| MP4 | Anzeige | MP3 | Anzeige |
|---|---|---|---|
| `best` | Best available (up to 4K/8K) | `0` | Best (VBR, approx. 250 kbps) |
| `2160` | 2160p · 4K | `320K` | 320 kbps |
| `1440` | 1440p | `192K` | 192 kbps |
| `1080` | 1080p · Full HD (recommended) | `128K` | 128 kbps |
| `720` | 720p | | |
| `480` | 480p | | |

## 7. Hinweise für den Swift-Nachbau

- **Sandbox:** Eine App-Store-Sandbox verbietet das Starten heruntergeladener Programme. Die App muss **ohne Sandbox** laufen (Verteilung außerhalb des App Stores, mit Developer-ID signiert und notarisiert). Hardened Runtime ist möglich. Heruntergeladene Binaries bekommen das Quarantäne-Attribut nicht, wenn sie per `URLSession` geladen werden. Falls doch: `com.apple.quarantine` entfernen.
- **Prozesse:** `Process` mit `executableURL`, `arguments`, `environment`; `Pipe` für stdout/stderr, zeilenweise über `FileHandle.bytes.lines` lesen. Abbrechen mit `process.interrupt()` (SIGINT), nach 4 s `process.terminate()`/`kill(pid, SIGKILL)`.
- **Nebenläufigkeit:** Warteschlange als `@MainActor @Observable` Klasse, jeder Download als `Task`. Fortschritt auf dem Main Actor setzen.
- **Netzwerk:** `URLSession` mit Timeout. Für Spotify einen Desktop-Browser-User-Agent setzen.
- **Keine Abhängigkeiten nötig.** Alles oben geht mit Foundation, AppKit, SwiftUI, CryptoKit, ServiceManagement und UserNotifications.
- Mindestversion: macOS 14 (für `@Observable` und `MenuBarExtra` mit Fenster-Stil).

## 8. Grenzen (gelten auch für den Nachbau)

- Keine privaten oder login-geschützten Inhalte.
- Spotify: Ton kommt von YouTube, Treffer kann fehlen oder abweichen. Playlists höchstens 50 Songs. Einzelne Songs ohne Albumname.
- Instagram: nur Videos, keine Foto-Beiträge oder Storys.
- Über 1080p liefert YouTube meist VP9/AV1 statt H.264. Solche MP4 laufen nicht überall.
- Spotify-Embed-Seite und Plattformen ändern sich. Bricht etwas, zuerst yt-dlp aktualisieren, bei Spotify den JSON-Pfad prüfen.
