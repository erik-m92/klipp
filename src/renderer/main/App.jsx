import { useEffect, useState } from 'react';
import { useAppInfo, useBinaries, useQueue, useSettings } from './hooks.js';
import DownloadForm from './DownloadForm.jsx';
import QueueItem from './QueueItem.jsx';
import SettingsSheet from './SettingsSheet.jsx';
import { ClipboardIcon, GearIcon, PlayIcon } from '../shared/icons.jsx';

function ToolsChip({ binaries, onClick }) {
  let cls = 'chip-busy';
  let text = 'Prüfe Tools …';
  if (binaries) {
    if (binaries.busy) {
      const pct = typeof binaries.progress === 'number' ? ` ${Math.round(binaries.progress * 100)}%` : '';
      text = (binaries.message || 'Prüfe Tools …') + pct;
    } else if (binaries.error || !binaries.ytDlp) {
      cls = 'chip-error';
      text = binaries.ytDlp ? 'Tools mit Problemen' : 'yt-dlp fehlt';
    } else {
      cls = 'chip-ok';
      text = `Bereit · yt-dlp ${binaries.ytDlp.version || ''}${binaries.ffmpeg ? '' : ' · ffmpeg fehlt'}`;
    }
  }
  return (
    <div id="toolsChip" className={`chip ${cls}`} title="Status der Hilfsprogramme" onClick={onClick}>
      <span className="chip-dot" />
      <span>{text}</span>
    </div>
  );
}

export default function App() {
  const [settings, updateSettings, setSettings] = useSettings();
  const items = useQueue();
  const binaries = useBinaries();
  const appInfo = useAppInfo();
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') setSettingsOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <div className="sky" aria-hidden="true" />

      <header className="titlebar">
        <div className="brand">
          <span className="logo" aria-hidden="true"><PlayIcon /></span>
          <span className="brand-name">YT Downloader</span>
        </div>
        <div className="titlebar-right">
          <ToolsChip binaries={binaries} onClick={() => setSettingsOpen(true)} />
          <button id="btnSettings" className="icon-btn" title="Einstellungen" aria-label="Einstellungen" onClick={() => setSettingsOpen(true)}>
            <GearIcon size={18} />
          </button>
        </div>
      </header>

      <main className="content">
        {settings && <DownloadForm settings={settings} updateSettings={updateSettings} />}

        <section className="panel downloads">
          <div className="section-head">
            <h2>Downloads</h2>
            <div className="section-actions">
              <button className="ghost-btn small" type="button" onClick={() => window.api.queue.clearFinished()}>Erledigte entfernen</button>
            </div>
          </div>
          {items.length > 0 ? (
            <div className="queue">
              {items.map(item => <QueueItem key={item.id} item={item} />)}
            </div>
          ) : (
            <div className="empty">
              <div className="empty-icon"><ClipboardIcon size={28} /></div>
              <h3>Noch nichts heruntergeladen</h3>
              <p>Kopiere irgendwo einen Link von YouTube, Spotify, TikTok oder Instagram. Unten links erscheint ein kleines Popup, in dem du MP3 oder MP4 wählst. Oder füge den Link oben ein.</p>
              <p className="empty-hint">Spotify-Songs werden anhand ihrer Daten auf YouTube gesucht, als MP3 geladen und mit Titel, Künstler, Album und Cover von Spotify getaggt.</p>
            </div>
          )}
        </section>
      </main>

      {settingsOpen && settings && (
        <SettingsSheet
          settings={settings}
          updateSettings={updateSettings}
          setSettings={setSettings}
          binaries={binaries}
          appInfo={appInfo}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </>
  );
}
