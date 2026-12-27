# Klipp: Was die App kann

Stand: Version 1.1.0, Dezember 2026

Klipp ist eine Desktop-App für **macOS und Windows**. Sie lädt Videos und Musik von YouTube, Spotify, TikTok und Instagram als **MP4** (Video) oder **MP3** (Audio) herunter. Die App beobachtet die Zwischenablage: Sobald ein passender Link kopiert wird, erscheint unten links ein kleines Popup, und ein Klick startet den Download.

## Inhalt

1. [Unterstützte Quellen](#1-unterstützte-quellen)
2. [Das Popup unten links](#2-das-popup-unten-links)
3. [Das Hauptfenster](#3-das-hauptfenster)
4. [Formate und Qualität](#4-formate-und-qualität)
5. [Spotify im Detail](#5-spotify-im-detail)
6. [TikTok und Instagram Reels im Detail](#6-tiktok-und-instagram-reels-im-detail)
7. [Wo die Dateien landen](#7-wo-die-dateien-landen)
8. [Einstellungen](#8-einstellungen)
9. [Hintergrundbetrieb](#9-hintergrundbetrieb)
10. [Hilfsprogramme](#10-hilfsprogramme)
11. [Grenzen und Hinweise](#11-grenzen-und-hinweise)
12. [Technik](#12-technik)

## 1. Unterstützte Quellen

| Quelle | Was erkannt wird | MP4 | MP3 |
|---|---|---|---|
| **YouTube** | Videos, Shorts, Livestream-Aufzeichnungen, Playlists, YouTube Music | ja | ja |
| **Spotify** | Songs, Alben, Playlists | nein | ja |
| **TikTok** | Videos, auch Kurzlinks aus der App | ja | ja |
| **Instagram** | Reels sowie Video-Beiträge | ja | ja |

Erkannte Link-Formen:

- **YouTube:** `youtube.com/watch?v=…`, `youtu.be/…`, `youtube.com/shorts/…`, `youtube.com/live/…`, `youtube.com/playlist?list=…`, `music.youtube.com/…`
- **Spotify:** `open.spotify.com/track/…`, `/album/…`, `/playlist/…`, auch mit Sprachkürzel wie `/intl-de/`, außerdem `spotify:track:…` und `spotify.link`-Kurzlinks
- **TikTok:** `tiktok.com/@name/video/…`, `vm.tiktok.com/…`, `vt.tiktok.com/…`, `tiktok.com/t/…`
- **Instagram:** `instagram.com/reel/…`, `/reels/…`, `/p/…`, `/tv/…`

## 2. Das Popup unten links

Das Popup ist der schnellste Weg zum Download. Die App muss dafür nicht im Vordergrund sein.

1. Du kopierst irgendwo einen Link, zum Beispiel im Browser oder in einer App.
2. Unten links erscheint das Popup mit Vorschaubild, Titel und der erkannten Quelle.
3. Du klickst auf **MP3** oder **MP4**. Bei Spotify gibt es nur „Get MP3“.
4. Das Popup zeigt den Fortschritt mit Prozent, Geschwindigkeit und Restzeit.
5. Am Ende bietet es **Open** und **Show in folder** an.

Weitere Eigenschaften:

- Das Popup nimmt dem aktiven Programm nicht den Fokus weg. Du kannst einfach weiterarbeiten.
- Ohne Klick blendet es sich nach 15 Sekunden aus. Die Zeit ist einstellbar. Ein Balken am unteren Rand zeigt die verbleibende Zeit.
- Solange die Maus über dem Popup steht, bleibt es sichtbar.
- Das **X** schließt nur das Popup. Ein laufender Download geht im Hauptfenster weiter.
- Das Standardformat ist farblich hervorgehoben.
- Bei mehreren Bildschirmen erscheint es auf dem Bildschirm, auf dem die Maus ist.
- Bei Spotify-Alben und -Playlists legt ein Klick alle Songs in die Warteschlange.
- Ein Link wird nur einmal angeboten. Was beim Start der App schon in der Zwischenablage lag, wird ignoriert.

## 3. Das Hauptfenster

**Link-Eingabe**

- Link einfügen oder mit dem Button **Paste** aus der Zwischenablage holen.
- Die App zeigt sofort eine Vorschau mit Titel, Urheber und Vorschaubild.
- Der Link darf auch mitten in einem Text stehen, er wird herausgesucht.
- Enter oder **Download** startet den Download.
- Nicht unterstützte Links werden mit einer klaren Meldung abgelehnt.

**Downloadliste**

Jeder Eintrag zeigt Vorschaubild, Titel, Quelle, Format, Qualität und Status.

- **Status:** Queued, Running, Done, Error, Cancelled
- **Während des Downloads:** Fortschrittsbalken, geladene Menge, Geschwindigkeit, Restzeit und der aktuelle Arbeitsschritt, zum Beispiel „Converting to MP3“
- **Aktionen:** Cancel, Retry, Open, Show in folder, Remove
- **Clear finished** räumt die Liste auf. Die Dateien bleiben erhalten.
- Bei Spotify steht dabei, welches YouTube-Video als Quelle gewählt wurde.
- Bei Fehlern steht die Ursache direkt im Eintrag.

Mehrere Downloads laufen gleichzeitig, standardmäßig zwei. Weitere warten in der Schlange.

## 4. Formate und Qualität

**MP4 (Video)**

| Einstellung | Bedeutung |
|---|---|
| Beste verfügbare | höchste Auflösung, bis 4K oder 8K |
| 2160p, 1440p | 4K bzw. 2K |
| **1080p** | Standard, läuft überall |
| 720p, 480p | kleinere Dateien |

- Bild und Ton werden zu einer MP4-Datei zusammengefügt.
- Bevorzugt werden H.264-Video und AAC-Ton, weil das auf allen Geräten abspielt.
- Titel und weitere Angaben werden in die Datei geschrieben.

**MP3 (Audio)**

| Einstellung | Bedeutung |
|---|---|
| **Beste** | variable Bitrate, etwa 250 kbit/s, Standard |
| 320, 192, 128 kbit/s | feste Bitrate |

- Das Vorschaubild wird als Cover eingebettet.
- Titel und Urheber werden als Tags gespeichert.

Die gewählte Qualität merkt sich die App getrennt für MP4 und MP3.

## 5. Spotify im Detail

Spotify-Musik ist kopiergeschützt und lässt sich nicht direkt herunterladen. Die App geht deshalb einen Umweg:

1. Sie liest Titel, Künstler, Album, Jahr, Länge und Cover von Spotify. Ein Spotify-Konto ist nicht nötig.
2. Sie sucht den Song auf YouTube und bewertet acht Treffer.
3. Sie lädt den besten Treffer als MP3.
4. Sie schreibt die Spotify-Angaben und das Spotify-Cover in die Datei.

So wählt die App den Treffer aus:

- Die Länge muss zum Original passen.
- Titel und Künstler müssen im Treffer vorkommen.
- Offizielles Audio vom Kanal des Künstlers hat Vorrang.
- Live-Aufnahmen, Cover, Remixe, Karaoke- und beschleunigte Versionen werden abgewertet, außer der Song heißt selbst so.
- Passt kein Treffer gut genug, bricht die App ab, statt etwas Falsches zu laden.

Alben und Playlists:

- Jeder Song wird einzeln gesucht und geladen.
- Alben bekommen Tracknummern und einen eigenen Ordner.
- Playlists landen in einem Ordner mit dem Playlist-Namen.

## 6. TikTok und Instagram Reels im Detail

- Öffentliche Videos funktionieren ohne Anmeldung.
- Das Popup zeigt nach wenigen Sekunden Titel, Urheber und Vorschaubild.
- Als MP4 wird H.264 bevorzugt, damit die Datei auch unter Windows und in Messengern abspielt.
- Als MP3 wird nur der Ton gespeichert, praktisch für Sounds.
- TikTok-Server lehnen einzelne Anfragen gelegentlich ab. Die App versucht es dann automatisch bis zu dreimal.
- TikTok-Videos werden so geladen, wie TikTok sie ausliefert. Ob ein Wasserzeichen enthalten ist, hängt vom Video ab.

## 7. Wo die Dateien landen

Standard ist der Ordner **Downloads**. Der Ordner ist in den Einstellungen änderbar.

| Inhalt | Dateiname |
|---|---|
| YouTube-Video | `Titel [ID].mp4` oder `Titel [ID].mp3` |
| YouTube-Playlist | Ordner `Playlist-Name`, darin `01 - Titel.mp4` |
| Spotify-Song | `Künstler - Titel.mp3` |
| Spotify-Album | Ordner `Künstler - Album`, darin `01 Titel.mp3` |
| Spotify-Playlist | Ordner `Playlist-Name`, darin `Künstler - Titel.mp3` |
| TikTok-Video | `Name - Beschreibung [ID].mp4` |
| Instagram-Reel | `Name - Reel ID.mp4` |

Zeichen, die in Dateinamen nicht erlaubt sind, werden entfernt. Lange TikTok-Beschreibungen werden gekürzt.

## 8. Einstellungen

Der Eintrag „Settings“ in der Seitenleiste öffnet die Einstellungen.

| Einstellung | Standard | Wirkung |
|---|---|---|
| Download folder | Downloads | Zielordner für alle Dateien |
| Watch clipboard | an | schaltet das Popup ein oder aus |
| Auto-hide popup | 15 Sekunden | 4 bis 120 Sekunden |
| Default format | MP4 | Vorauswahl im Popup und im Hauptfenster |
| Keep running in background | an | App bleibt nach dem Schließen des Fensters aktiv |
| Launch at login | aus | startet versteckt mit dem System |
| Notify when done | an | Systemmeldung, wenn das Fenster nicht im Vordergrund ist |
| Simultaneous downloads | 2 | 1 bis 4 |

Alle Einstellungen werden sofort gespeichert und bleiben nach einem Neustart erhalten.

## 9. Hintergrundbetrieb

- Beim Schließen des Fensters läuft die App weiter und beobachtet die Zwischenablage.
- Unter macOS sitzt sie in der **Menüleiste**, unter Windows im **Infobereich** neben der Uhr.
- Das Menü dort bietet: Fenster öffnen, Zwischenablage-Überwachung umschalten, Download-Ordner öffnen, Beenden.
- Die App startet nur einmal. Ein zweiter Start holt das vorhandene Fenster nach vorn.
- Ist „Keep running in background“ aus, beendet das Schließen des Fensters die App.
- Neue Versionen lädt Klipp selbst und installiert sie beim Beenden oder per Knopf in der Seitenleiste. Die portable EXE weist nur auf die neue Version hin.

## 10. Hilfsprogramme

Die App nutzt zwei bewährte Open-Source-Werkzeuge und kümmert sich selbst darum:

- **yt-dlp** lädt die Inhalte. Die App holt es beim ersten Start und aktualisiert es einmal pro Woche. In den Einstellungen gibt es zusätzlich **Update**.
- **ffmpeg** fügt Bild und Ton zusammen, wandelt in MP3 um und schreibt Cover und Tags. Ein vorhandenes ffmpeg wird verwendet, sonst lädt die App eine eigene Kopie.

Oben rechts zeigt eine Anzeige, ob beide bereit sind. Schlägt ein Download plötzlich fehl, hilft meist ein Klick auf **Update**, weil die Plattformen sich oft ändern.

## 11. Grenzen und Hinweise

- **Private Inhalte** gehen nicht: private Videos, private Instagram-Konten, Inhalte hinter einer Anmeldung oder Altersprüfung.
- **Spotify:** Der Ton stammt von YouTube. Bei sehr neuen oder unbekannten Songs kann der Treffer fehlen oder abweichen. Playlists liefern höchstens 50 Songs. Bei einzelnen Songs fehlt der Albumname.
- **Instagram:** Es wird das Video eines Beitrags geladen. Reine Foto-Beiträge und Storys werden nicht unterstützt.
- **Hohe Auflösungen:** Über 1080p liefert YouTube meist andere Videoformate als H.264. Solche Dateien laufen nicht in jedem Player. 1080p ist die sicherste Wahl.
- **Signatur:** Die Installer sind nicht signiert. macOS und Windows warnen beim ersten Start. Die README beschreibt, wie man die App trotzdem öffnet.
- **Rechte:** Bitte nur Inhalte herunterladen, für die du die Rechte hast oder deren Download erlaubt ist.

## 12. Technik

- **Electron** als Hülle, **React** für die Oberfläche, **Vite** als Build-Werkzeug
- Die Oberfläche ist auf Englisch.
- Hauptprozess in Node.js: Warteschlange, Zwischenablage-Überwachung, Popup-Fenster, Menüleisten-Symbol
- Oberfläche und Hauptprozess sind getrennt. Die Oberfläche hat keinen direkten Zugriff auf das System.
- Gebaut wird mit electron-builder: DMG und ZIP für macOS (Apple Silicon und Intel), Installer und portable EXE für Windows

Aufbau des Projekts und Befehle für Entwicklung und Build stehen in der [README](README.md).
