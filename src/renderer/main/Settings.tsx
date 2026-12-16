import type { ReactNode } from 'react';
import { Button, DRAG, INPUT, cn } from '../shared/ui';
import type { SetSettings, UpdateSettings } from './hooks';
import type { AppInfo, BinariesStatus, Format, Settings as SettingsData, Tool } from '../shared/types';

type BoolKey = 'clipboardWatch' | 'runInBackground' | 'launchAtLogin' | 'notifyOnDone';

const SELECT = cn(INPUT, 'px-2');

function Row({ label, desc, mono, children }: { label: string; desc?: string; mono?: boolean; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b py-3">
      <div className="min-w-0">
        <div className="text-sm font-medium">{label}</div>
        {desc && <div className={cn('text-xs text-muted-foreground', mono && 'font-mono break-all select-text')}>{desc}</div>}
      </div>
      {children}
    </div>
  );
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button" role="switch" aria-checked={Boolean(checked)} aria-label={label}
      className={cn('inline-flex h-5 w-9 shrink-0 items-center rounded-full px-0.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50', checked ? 'bg-primary' : 'bg-input')}
      onClick={() => onChange(!checked)}
    >
      <span className={cn('size-4 rounded-full transition-transform', checked ? 'translate-x-4 bg-primary-foreground' : 'bg-foreground')} />
    </button>
  );
}

function toolText(tool: Tool | null | undefined, busy: boolean | undefined): string {
  if (!tool) return busy ? 'downloading …' : 'not found';
  return `${tool.version || '?'} · ${tool.source === 'managed' ? 'managed by the app' : 'from system'} · ${tool.path}`;
}

interface Props {
  settings: SettingsData;
  updateSettings: UpdateSettings;
  setSettings: SetSettings;
  binaries: BinariesStatus | null;
  appInfo: AppInfo | null;
}

export default function Settings({ settings, updateSettings, setSettings, binaries, appInfo }: Props) {
  const b: Partial<BinariesStatus> = binaries || {};
  const chooseDir = async () => setSettings(await window.api.settings.chooseDownloadDir());
  const setSeconds = (value: string) => updateSettings({ popupAutoHideSec: Math.max(4, Math.min(120, Number(value) || 15)) });
  const toggle = (key: BoolKey, label: string, desc: string) => (
    <Row label={label} desc={desc}>
      <Switch label={label} checked={settings[key]} onChange={v => updateSettings({ [key]: v })} />
    </Row>
  );

  return (
    <main className="flex min-w-0 flex-1 flex-col">
      <div className={cn('flex h-[49px] shrink-0 items-center border-b px-4 text-sm font-medium', DRAG)}>Settings</div>
      <div className="flex-1 overflow-y-auto px-4 pb-6">
        <div className="flex max-w-2xl flex-col">
          <div className="pt-4 text-xs text-muted-foreground">General</div>
          <Row label="Download folder" desc={settings.downloadDir} mono>
            <Button size="sm" variant="outline" onClick={chooseDir}>Change …</Button>
          </Row>
          {toggle('clipboardWatch', 'Watch clipboard', 'Shows a popup in the bottom left when you copy a link from YouTube, Spotify, TikTok or Instagram.')}
          <Row label="Auto-hide popup" desc="Seconds until the popup disappears if you don’t pick anything.">
            <input
              key={settings.popupAutoHideSec}
              type="number" className={cn(INPUT, 'w-20 tabular-nums')} min="4" max="120" step="1"
              aria-label="Auto-hide popup"
              defaultValue={settings.popupAutoHideSec}
              onBlur={e => setSeconds(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
            />
          </Row>
          <Row label="Default format" desc="Preselected in the popup and the main window.">
            <select className={SELECT} aria-label="Default format" value={settings.defaultFormat} onChange={e => updateSettings({ defaultFormat: e.target.value as Format })}>
              <option value="mp4">MP4 (Video)</option>
              <option value="mp3">MP3 (Audio)</option>
            </select>
          </Row>
          {toggle('runInBackground', 'Keep running in background', 'Closing the window keeps the app running in the menu bar or tray.')}
          {toggle('launchAtLogin', 'Launch at login', 'Starts hidden when you log in.')}
          {toggle('notifyOnDone', 'Notify when done', 'System notification when a download finishes and the window isn’t in front.')}
          <Row label="Simultaneous downloads">
            <select className={SELECT} aria-label="Simultaneous downloads" value={String(settings.maxConcurrent || 2)} onChange={e => updateSettings({ maxConcurrent: Number(e.target.value) })}>
              {[1, 2, 3, 4].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </Row>

          <div className="pt-6 text-xs text-muted-foreground">Tools</div>
          <Row label="yt-dlp" desc={toolText(b.ytDlp, b.busy)} mono>
            <Button size="sm" variant="outline" disabled={b.busy || !b.ytDlp || b.ytDlp.source !== 'managed'} onClick={() => window.api.binaries.update()}>Update</Button>
          </Row>
          <Row label="ffmpeg" desc={toolText(b.ffmpeg, b.busy)} mono>
            <Button size="sm" variant="outline" disabled={b.busy} onClick={() => window.api.binaries.ensure()}>Check again</Button>
          </Row>
          {b.error && <div className="pt-3 text-sm text-destructive select-text">{b.error}</div>}

          <div className="pt-4 text-xs text-muted-foreground">
            {appInfo ? `Klipp ${appInfo.version}` : 'Klipp'} · yt-dlp and ffmpeg are downloaded automatically on first launch.
          </div>
        </div>
      </div>
    </main>
  );
}
