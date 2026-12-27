# Neue Version bauen und veröffentlichen

Alle Befehle laufen im Projektordner. `1.2.0` ist überall nur ein Beispiel, setze deine Versionsnummer ein.

## Überblick

1. Änderungen machen und testen
2. Versionsnummer erhöhen
3. Committen und nach `main` bringen
4. Installer bauen
5. Auf GitHub als Release hochladen

## 1. Testen

```bash
npm install
```

```bash
npm test
```

```bash
npm run dev
```

`npm install` ist nur nach dem ersten Klonen oder nach Paket-Änderungen nötig. `npm run dev` startet die App mit Live-Aktualisierung.

## 2. Versionsnummer erhöhen

```bash
npm version 1.2.0 --no-git-tag-version
```

Das ändert `package.json` und `package-lock.json`. Die Dateinamen der Installer übernehmen die Nummer automatisch. Die Zeile „Stand: Version …“ oben in `FUNKTIONEN.md` von Hand anpassen.

Faustregel: Fehler behoben → `1.1.1`, neue Funktion → `1.2.0`, großer Umbau → `2.0.0`.

## 3. Committen und nach main bringen

Auf einem eigenen Branch arbeiten, dann:

```bash
git add -A
```

```bash
git commit -m "Version 1.2.0: kurz sagen, was neu ist"
```

```bash
git push -u origin HEAD
```

```bash
gh pr create --base main --fill
```

Den Pull Request auf GitHub mergen. Danach lokal auf den neuen Stand wechseln:

```bash
git switch main
```

```bash
git pull
```

## 4. Installer bauen

```bash
npm run release
```

Baut für Mac und Windows und geht komplett auf dem Mac. Die Mac-App wird mit der Developer ID signiert und bei Apple notarisiert, das dauert pro Architektur ein paar Minuten. Danach lädt der Befehl die Installer und die Dateien für die automatischen Updates als Entwurf ins Repo `klipp-release` hoch (Schritt 5). Schlägt der Build fehl, wird nichts hochgeladen.

Dafür muss im Schlüsselbund liegen (Zugangsdaten stehen nirgends im Projekt):

- das Zertifikat „Developer ID Application: Erik Michel (92MFC3R22K)“, prüfen mit `security find-identity -v -p codesigning`
- das notarytool-Profil „klippchest“, prüfen mit `xcrun notarytool history --keychain-profile klippchest`

Für Test-Builds ohne Notarisierung (nur signiert, schneller): `npm run dist`, nur Mac `npm run dist:mac`, nur Windows `npm run dist:win`. Diese nicht veröffentlichen.

Vor dem Veröffentlichen prüfen, die Antwort muss `accepted` und `source=Notarized Developer ID` enthalten:

```bash
spctl -a -vv dist/mac-arm64/Klipp.app
```

Die Ergebnisse liegen in `dist/`. Hochgeladen werden:

| Datei | Für |
|---|---|
| `Klipp-1.2.0-mac-arm64.dmg` | Mac mit Apple-Chip |
| `Klipp-1.2.0-mac-x64.dmg` | Mac mit Intel |
| `Klipp-1.2.0-win-x64-setup.exe` | Windows, Installer |
| `Klipp-1.2.0-win-x64-portable.exe` | Windows, ohne Installation |
| `Klipp-1.2.0-mac-*.zip` | automatische Updates auf dem Mac |
| `latest.yml`, `latest-mac.yml` | sagen der App, welche Version die neueste ist |
| `*.blockmap` | damit Updates nur die geänderten Teile laden |

Die Dateien für die Updates nicht aus dem Release löschen, sonst finden installierte Apps die neue Version nicht. Öffne die DMG vor dem Veröffentlichen einmal und starte die App. Der ganze Ordner `dist/` darf jederzeit gelöscht werden, er entsteht beim Bauen neu.

## 5. Auf GitHub veröffentlichen

Die Releases liegen im eigenen Repo [klipp-release](https://github.com/erik-m92/klipp-release), nicht im Code-Repo. `npm run release` hat dort nach dem Bauen schon einen Entwurf `v1.2.0` mit allen Dateien angelegt, den nur du siehst. Die Versionsnummer kommt aus `package.json`.

Zum Veröffentlichen auf GitHub im Repo `klipp-release` unter **Releases** den Entwurf öffnen, kurz eintragen, was neu ist, und **Publish release** klicken. Oder im Terminal:

```bash
gh release edit v1.2.0 --repo erik-m92/klipp-release --draft=false --notes "Kurz sagen, was neu ist"
```

Nur hochladen, ohne neu zu bauen (die Installer der aktuellen Version liegen schon in `dist/`):

```bash
npm run release:upload
```

Gibt es das Release `v1.2.0` schon, bricht der Upload ab und überschreibt nichts. Er bricht auch ab (ohne Meldung von `gh`), wenn `latest.yml` oder `latest-mac.yml` in `dist/` zu einer anderen Version gehören, dann neu bauen.

## 6. Automatische Updates

Sobald der Entwurf veröffentlicht ist, finden installierte Apps die neue Version selbst (beim Start und alle sechs Stunden), laden sie und installieren sie beim Beenden. Die portable EXE weist nur auf die neue Version hin.

Klipp 1.1.2 und älter können das noch nicht. Diese Nutzer müssen einmal von Hand über die [Releases-Seite](https://github.com/erik-m92/klipp-release/releases) aktualisieren.

## Wo was liegt

| Ordner | Inhalt |
|---|---|
| `src/` | der eigentliche Code |
| `branding/` | Logo-Vorlagen (SVG), nach Änderungen `npm run icons` |
| `build/` | App-Icon für den Installer |
| `scripts/`, `test/` | Hilfsskripte und Tests |
| `dist/`, `out/`, `node_modules/` | automatisch erzeugt, nicht in Git |
