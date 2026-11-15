Benenne diese App von "YT Downloader" in "Klipp" um und stelle sie auf das neue Logo und englische Oberfläche um. Arbeite auf einem neuen Branch `rebrand-klipp`.

## 1. Logo
- Die neuen Vorlagen liegen in `branding/klipp-icon.svg` (App-Icon, 1024er viewBox) und `branding/klipp-tray.svg` (Tray-Glyphe, 32er viewBox, schwarz).
- Ersetze in `scripts/make-icons.js` die eingebetteten SVGs `appIcon` und `trayGlyph(color)` durch diese beiden Vorlagen (am besten die Dateien aus `branding/` einlesen; bei der Tray-Glyphe `#000000` durch die übergebene Farbe ersetzen). Benenne das Temp-Präfix `ytdl-icons-` in `klipp-icons-` um.
- Führe `npm run icons` aus und prüfe, dass `build/icon.png` (1024), `src/assets/icon.png` (256), `src/assets/trayTemplate.png` (16), `trayTemplate@2x.png` (32) und `tray-win.png` (32, weiß) neu erzeugt wurden.
- Markenfarben: Indigo `#4B3BFF`, Lime `#C6FF3D`, Weiß. Passe die Akzentfarbe der Oberfläche (CSS) daran an, wo bisher das alte Blau/Violett des Icons verwendet wird.

## 2. Umbenennung
- `package.json`: `name` → `klipp`, `productName` → `Klipp`, `description` auf Englisch.
- `electron-builder.yml`: `appId` → `de.erikmichel.klipp`, `productName` und `shortcutName` → `Klipp`.
- `src/main/main.js`: `setAppUserModelId`, `setName`, Fenstertitel, Tray-Tooltip, Tray-Menü, Benachrichtigungen.
- `src/main/popup.js`, `src/renderer/index.html`, `src/renderer/popup.html`, `src/renderer/main/App.jsx` (brand-name), `src/renderer/main/SettingsSheet.jsx`.
- `src/main/downloader.js`: Temp-Ordner `yt-downloader` → `klipp`.
- Suche danach mit grep nach `YT Downloader`, `yt-downloader`, `ytdownloader` und `YTDL` (außerhalb von `node_modules`, `dist`, `out`) und bereinige alle Reste. Die Umgebungsvariable `YTDL_USER_DATA` in `KLIPP_USER_DATA` umbenennen, die alte aber weiter als Fallback akzeptieren.

## 3. Bestehende Nutzerdaten übernehmen
- Der userData-Ordner heißt künftig `Klipp` statt `YT Downloader`. Füge beim Start, bevor `app.setPath('userData', …)` wirkt, eine einmalige Migration ein: Existiert der alte Ordner und der neue noch nicht, verschiebe den alten an den neuen Ort (bei Fehler kopieren und alten liegen lassen). Einstellungen und Verlauf dürfen nicht verloren gehen.

## 4. Englische Oberfläche
- Übersetze alle sichtbaren Texte (Hauptfenster, Popup, Einstellungen, Tray-Menü, Benachrichtigungen, Fehlermeldungen) ins Englische. Kurz und natürlich formulieren, z. B. "Herunterladen" → "Download", "Im Ordner zeigen" → "Show in folder", "MP3 laden" → "Get MP3".
- Kein i18n-Framework einbauen, die Texte direkt ersetzen.
- `electron-builder.yml`: `installerLanguages` auf `[en_US, de_DE]` (Englisch zuerst).
- Code-Kommentare dürfen deutsch bleiben.

## 5. Doku
- `README.md` und `FUNKTIONEN.md`: Namen auf Klipp ändern, Pfade (`/Applications/Klipp.app`, `~/Library/Application Support/Klipp`, `%APPDATA%\Klipp`) anpassen. Sprache der Doku unverändert lassen.

## 6. Prüfen
- `npm test` muss grün sein; Tests, die den alten Namen oder deutsche Texte erwarten, anpassen.
- `npm run build` muss durchlaufen.
- Zum Schluss: kurze Liste der geänderten Dateien und alles, was du bewusst nicht angefasst hast. Nicht committen, bevor ich es gesehen habe.
