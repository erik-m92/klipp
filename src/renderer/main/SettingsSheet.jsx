import { CloseIcon } from '../shared/icons.jsx';

function Row({ label, desc, mono, children }) {
  return (
    <div className="setting">
      <div className="setting-text">
        <div className="setting-label">{label}</div>
        {desc && <div className={`setting-desc${mono ? ' mono' : ''}`}>{desc}</div>}
      </div>
      {children}
    </div>
  );
}

function Switch({ checked, onChange }) {
  return (
    <label className="switch">
      <input type="checkbox" checked={Boolean(checked)} onChange={e => onChange(e.target.checked)} />
      <span />
    </label>
  );
}

function toolText(tool, busy) {
  if (!tool) return busy ? 'wird geladen …' : 'nicht gefunden';
  return `${tool.version || '?'} · ${tool.source === 'managed' ? 'von der App verwaltet' : 'vom System'} · ${tool.path}`;
}

export default function SettingsSheet({ settings, updateSettings, setSettings, binaries, appInfo, onClose }) {
  const b = binaries || {};
  const chooseDir = async () => setSettings(await window.api.settings.chooseDownloadDir());
  const setSeconds = value => updateSettings({ popupAutoHideSec: Math.max(4, Math.min(120, Number(value) || 15)) });

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <aside className="sheet" aria-label="Einstellungen">
        <div className="sheet-head">
          <h2>Einstellungen</h2>
          <button id="btnCloseSettings" className="icon-btn" aria-label="Schließen" onClick={onClose}><CloseIcon size={18} /></button>
        </div>
        <div className="sheet-body">
          <Row label="Download-Ordner" desc={settings.downloadDir} mono>
            <button className="ghost-btn small" type="button" onClick={chooseDir}>Ändern …</button>
          </Row>
          <Row label="Zwischenablage überwachen" desc="Zeigt unten links ein Popup, sobald ein Link von YouTube, Spotify, TikTok oder Instagram kopiert wird.">
            <Switch checked={settings.clipboardWatch} onChange={v => updateSettings({ clipboardWatch: v })} />
          </Row>
          <Row label="Popup automatisch ausblenden" desc="Sekunden, bis das Popup ohne Auswahl verschwindet.">
            <input
              key={settings.popupAutoHideSec}
              type="number" className="num-input" min="4" max="120" step="1"
              defaultValue={settings.popupAutoHideSec}
              onBlur={e => setSeconds(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }}
            />
          </Row>
          <Row label="Standardformat" desc="Wird im Popup und im Hauptfenster vorausgewählt.">
            <select className="select-small" value={settings.defaultFormat} onChange={e => updateSettings({ defaultFormat: e.target.value })}>
              <option value="mp4">MP4 (Video)</option>
              <option value="mp3">MP3 (Audio)</option>
            </select>
          </Row>
          <Row label="Im Hintergrund weiterlaufen" desc="Beim Schließen des Fensters bleibt die App im Infobereich bzw. in der Menüleiste aktiv.">
            <Switch checked={settings.runInBackground} onChange={v => updateSettings({ runInBackground: v })} />
          </Row>
          <Row label="Beim Anmelden starten" desc="Startet versteckt mit dem System.">
            <Switch checked={settings.launchAtLogin} onChange={v => updateSettings({ launchAtLogin: v })} />
          </Row>
          <Row label="Benachrichtigung bei Fertigstellung" desc="Systembenachrichtigung, wenn ein Download fertig ist und das Fenster nicht im Vordergrund liegt.">
            <Switch checked={settings.notifyOnDone} onChange={v => updateSettings({ notifyOnDone: v })} />
          </Row>
          <Row label="Gleichzeitige Downloads">
            <select className="select-small" value={String(settings.maxConcurrent || 2)} onChange={e => updateSettings({ maxConcurrent: Number(e.target.value) })}>
              {[1, 2, 3, 4].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </Row>

          <h3 className="sheet-subhead">Hilfsprogramme</h3>
          <Row label="yt-dlp" desc={toolText(b.ytDlp, b.busy)} mono>
            <button className="ghost-btn small" type="button" disabled={b.busy || !b.ytDlp || b.ytDlp.source !== 'managed'} onClick={() => window.api.binaries.update()}>Aktualisieren</button>
          </Row>
          <Row label="ffmpeg" desc={toolText(b.ffmpeg, b.busy)} mono>
            <button className="ghost-btn small" type="button" disabled={b.busy} onClick={() => window.api.binaries.ensure()}>Neu prüfen</button>
          </Row>
          {b.error && <div className="field-error">{b.error}</div>}

          <div className="about">
            {appInfo ? `YT Downloader ${appInfo.version}` : 'YT Downloader'} · yt-dlp und ffmpeg werden beim ersten Start automatisch geladen.
          </div>
        </div>
      </aside>
    </>
  );
}
