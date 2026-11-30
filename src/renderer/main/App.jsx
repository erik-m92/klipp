import { useEffect, useState } from 'react';
import { useAppInfo, useBinaries, useQueue, useSettings } from './hooks.js';
import DownloadForm from './DownloadForm.jsx';
import QueueItem from './QueueItem.jsx';
import SettingsSheet from './SettingsSheet.jsx';
import { ClipboardIcon, GearIcon } from '../shared/icons.jsx';

function ToolsChip({ binaries, onClick }) {
  let cls = 'chip-busy';
  let text = 'Checking tools …';
  if (binaries) {
    if (binaries.busy) {
      const pct = typeof binaries.progress === 'number' ? ` ${Math.round(binaries.progress * 100)}%` : '';
      text = (binaries.message || 'Checking tools …') + pct;
    } else if (binaries.error || !binaries.ytDlp) {
      cls = 'chip-error';
      text = binaries.ytDlp ? 'Tool problems' : 'yt-dlp missing';
    } else {
      cls = 'chip-ok';
      text = `Ready · yt-dlp ${binaries.ytDlp.version || ''}${binaries.ffmpeg ? '' : ' · ffmpeg missing'}`;
    }
  }
  return (
    <div id="toolsChip" className={`chip ${cls}`} title="Tool status" onClick={onClick}>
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
          <span className="logo" aria-hidden="true"><ClipboardIcon size={18} width={2.2} /></span>
          <span className="brand-name">Klipp</span>
        </div>
        <div className="titlebar-right">
          <ToolsChip binaries={binaries} onClick={() => setSettingsOpen(true)} />
          <button id="btnSettings" className="icon-btn" title="Settings" aria-label="Settings" onClick={() => setSettingsOpen(true)}>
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
              <button className="ghost-btn small" type="button" onClick={() => window.api.queue.clearFinished()}>Clear finished</button>
            </div>
          </div>
          {items.length > 0 ? (
            <div className="queue">
              {items.map(item => <QueueItem key={item.id} item={item} />)}
            </div>
          ) : (
            <div className="empty">
              <div className="empty-icon"><ClipboardIcon size={28} /></div>
              <h3>Nothing downloaded yet</h3>
              <p>Copy a link from YouTube, Spotify, TikTok or Instagram anywhere. A small popup appears in the bottom left where you pick MP3 or MP4. Or paste the link above.</p>
              <p className="empty-hint">Spotify songs are looked up on YouTube, saved as MP3 and tagged with title, artist, album and cover from Spotify.</p>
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
