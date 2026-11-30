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
  if (!tool) return busy ? 'downloading …' : 'not found';
  return `${tool.version || '?'} · ${tool.source === 'managed' ? 'managed by the app' : 'from system'} · ${tool.path}`;
}

export default function SettingsSheet({ settings, updateSettings, setSettings, binaries, appInfo, onClose }) {
  const b = binaries || {};
  const chooseDir = async () => setSettings(await window.api.settings.chooseDownloadDir());
  const setSeconds = value => updateSettings({ popupAutoHideSec: Math.max(4, Math.min(120, Number(value) || 15)) });

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <aside className="sheet" aria-label="Settings">
        <div className="sheet-head">
          <h2>Settings</h2>
          <button id="btnCloseSettings" className="icon-btn" aria-label="Close" onClick={onClose}><CloseIcon size={18} /></button>
        </div>
        <div className="sheet-body">
          <Row label="Download folder" desc={settings.downloadDir} mono>
            <button className="ghost-btn small" type="button" onClick={chooseDir}>Change …</button>
          </Row>
          <Row label="Watch clipboard" desc="Shows a popup in the bottom left when you copy a link from YouTube, Spotify, TikTok or Instagram.">
            <Switch checked={settings.clipboardWatch} onChange={v => updateSettings({ clipboardWatch: v })} />
          </Row>
          <Row label="Auto-hide popup" desc="Seconds until the popup disappears if you don’t pick anything.">
            <input
              key={settings.popupAutoHideSec}
              type="number" className="num-input" min="4" max="120" step="1"
              defaultValue={settings.popupAutoHideSec}
              onBlur={e => setSeconds(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }}
            />
          </Row>
          <Row label="Default format" desc="Preselected in the popup and the main window.">
            <select className="select-small" value={settings.defaultFormat} onChange={e => updateSettings({ defaultFormat: e.target.value })}>
              <option value="mp4">MP4 (Video)</option>
              <option value="mp3">MP3 (Audio)</option>
            </select>
          </Row>
          <Row label="Keep running in background" desc="Closing the window keeps the app running in the menu bar or tray.">
            <Switch checked={settings.runInBackground} onChange={v => updateSettings({ runInBackground: v })} />
          </Row>
          <Row label="Launch at login" desc="Starts hidden when you log in.">
            <Switch checked={settings.launchAtLogin} onChange={v => updateSettings({ launchAtLogin: v })} />
          </Row>
          <Row label="Notify when done" desc="System notification when a download finishes and the window isn’t in front.">
            <Switch checked={settings.notifyOnDone} onChange={v => updateSettings({ notifyOnDone: v })} />
          </Row>
          <Row label="Simultaneous downloads">
            <select className="select-small" value={String(settings.maxConcurrent || 2)} onChange={e => updateSettings({ maxConcurrent: Number(e.target.value) })}>
              {[1, 2, 3, 4].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </Row>

          <h3 className="sheet-subhead">Tools</h3>
          <Row label="yt-dlp" desc={toolText(b.ytDlp, b.busy)} mono>
            <button className="ghost-btn small" type="button" disabled={b.busy || !b.ytDlp || b.ytDlp.source !== 'managed'} onClick={() => window.api.binaries.update()}>Update</button>
          </Row>
          <Row label="ffmpeg" desc={toolText(b.ffmpeg, b.busy)} mono>
            <button className="ghost-btn small" type="button" disabled={b.busy} onClick={() => window.api.binaries.ensure()}>Check again</button>
          </Row>
          {b.error && <div className="field-error">{b.error}</div>}

          <div className="about">
            {appInfo ? `Klipp ${appInfo.version}` : 'Klipp'} · yt-dlp and ffmpeg are downloaded automatically on first launch.
          </div>
        </div>
      </aside>
    </>
  );
}
