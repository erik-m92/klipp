import { useState, type ButtonHTMLAttributes } from 'react';
import { ArrowDown, ArrowUp, Folder, Search, Settings as SettingsIcon } from 'lucide-react';
import { useAppInfo, useBinaries, useQueue, useSettings, useUpdate } from './hooks';
import DownloadForm from './DownloadForm';
import DetailPanel from './DetailPanel';
import Settings from './Settings';
import { SOURCE_DOT, SOURCE_LABEL, STATUS_LABEL, TABS, baseName, filterItems, sortItems } from '../shared/lib';
import { Button, DRAG, INPUT, NO_DRAG, Tab, Thumb, cn } from '../shared/ui';
import type { SortDir, SortKey, TabKey } from '../shared/lib';
import type { BinariesStatus, QueueItem, Source } from '../shared/types';

const COLUMNS: [SortKey, string][] = [['title', 'Title'], ['format', 'Format'], ['status', 'Status'], ['progress', 'Progress']];
const GRID = 'grid grid-cols-[minmax(0,1fr)_3.5rem_5.5rem_4.5rem] items-center gap-3 px-4';

function toolsStatus(binaries: BinariesStatus | null): { text: string; error?: boolean } {
  if (!binaries) return { text: 'Checking tools …' };
  if (binaries.busy) {
    const pct = typeof binaries.progress === 'number' ? ` ${Math.round(binaries.progress * 100)}%` : '';
    return { text: (binaries.message || 'Checking tools …') + pct };
  }
  if (binaries.error || !binaries.ytDlp) return { text: binaries.ytDlp ? 'Tool problems' : 'yt-dlp missing', error: true };
  return { text: `Ready · yt-dlp ${binaries.ytDlp.version || ''}${binaries.ffmpeg ? '' : ' · ffmpeg missing'}` };
}

interface NavItemProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active: boolean;
}

function NavItem({ active, children, ...rest }: NavItemProps) {
  return (
    <button
      type="button"
      className={cn('flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50', active ? 'bg-sidebar-accent' : 'hover:bg-sidebar-accent/50')}
      {...rest}
    >
      {children}
    </button>
  );
}

function progressText(item: QueueItem): string {
  if (item.status === 'done') return '100%';
  if (item.status === 'running' && item.percent > 0 && item.percent < 100) return `${item.percent.toFixed(0)}%`;
  return '–';
}

export default function App() {
  const [settings, updateSettings, setSettings] = useSettings();
  const items = useQueue();
  const binaries = useBinaries();
  const appInfo = useAppInfo();
  const update = useUpdate();
  const [view, setView] = useState<'downloads' | 'settings'>('downloads');
  const [source, setSource] = useState<Source | 'all'>('all');
  const [tab, setTab] = useState<TabKey>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ key: SortKey | null; dir: SortDir }>({ key: null, dir: 'asc' });
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const mac = window.api.platform === 'darwin';
  const tools = toolsStatus(binaries);
  const rows = sortItems(filterItems(items, { tab, source, query }), sort.key, sort.dir);
  const selected = items.find(i => i.id === selectedId);
  const count = (key: Source | 'all') => items.filter(i => key === 'all' || i.source === key).length;
  const showSource = (key: Source | 'all') => { setSource(key); setView('downloads'); };
  const toggleSort = (key: SortKey) => setSort(s => ({ key, dir: s.key === key && s.dir === 'asc' ? 'desc' : 'asc' }));

  return (
    <div className="flex h-screen overflow-hidden text-sm select-none">
      <aside className="flex w-56 shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground">
        {/* Auf dem Mac liegen die Fensterknoepfe ueber dem oberen Rand. */}
        <div className={cn('px-4 pb-2 text-base font-semibold', DRAG, mac ? 'pt-12' : 'pt-4')}>Klipp</div>
        <nav className="flex flex-1 flex-col gap-4 overflow-y-auto p-2">
          <div className="flex flex-col gap-0.5">
            <div className="px-2 py-1 text-xs text-muted-foreground">Sources</div>
            {([['all', 'All downloads'], ...Object.entries(SOURCE_LABEL)] as [Source | 'all', string][]).map(([key, label]) => (
              <NavItem key={key} id={key === 'all' ? 'navAll' : undefined} active={view === 'downloads' && source === key} onClick={() => showSource(key)}>
                {key !== 'all' && <span className={cn('size-2 rounded-full', SOURCE_DOT[key])} />}
                <span className="truncate">{label}</span>
                <span className="ml-auto text-xs text-muted-foreground tabular-nums">{count(key)}</span>
              </NavItem>
            ))}
          </div>
          <div className="flex flex-col gap-0.5">
            <div className="px-2 py-1 text-xs text-muted-foreground">App</div>
            <NavItem id="btnSettings" active={view === 'settings'} onClick={() => setView('settings')}>
              <SettingsIcon size={16} />
              <span>Settings</span>
            </NavItem>
            {settings && (
              <Button variant="ghost" className="justify-start px-2 font-normal" title="Open download folder" onClick={() => window.api.shell.openDownloadDir()}>
                <Folder size={16} />
                <span className="truncate">{baseName(settings.downloadDir) || settings.downloadDir}</span>
              </Button>
            )}
          </div>
        </nav>
        {update && (
          <Button
            id="btnUpdate"
            className="m-2"
            title={update.portable ? 'Opens the download page' : 'Restarts Klipp and cancels running downloads. Otherwise the update is installed when you quit.'}
            onClick={() => window.api.update.install()}
          >
            {update.portable ? `Download Klipp ${update.version}` : `Restart to update to ${update.version}`}
          </Button>
        )}
        <button
          type="button"
          title="Tool status"
          className={cn('truncate border-t px-4 py-2 text-left text-xs', tools.error ? 'text-destructive' : 'text-muted-foreground')}
          onClick={() => setView('settings')}
        >
          {tools.text}
        </button>
      </aside>

      {view === 'settings' ? (
        settings && <Settings settings={settings} updateSettings={updateSettings} setSettings={setSettings} binaries={binaries} appInfo={appInfo} />
      ) : (
        <main className="flex min-w-0 flex-1 flex-col">
          <div className={cn('flex items-center gap-1 border-b px-4 py-2', DRAG)}>
            {TABS.map(([key, label]) => (
              <Tab key={key} className={NO_DRAG} active={tab === key} onClick={() => setTab(key)}>{label}</Tab>
            ))}
            <div className="flex-1" />
            <Button variant="ghost" size="sm" className={NO_DRAG} onClick={() => window.api.queue.clearFinished()}>Clear finished</Button>
            <label className={cn('relative w-64', NO_DRAG)}>
              <Search size={16} className="absolute top-1/2 left-2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                className={cn(INPUT, 'w-full pl-8')}
                placeholder="Search downloads"
                aria-label="Search downloads"
                spellCheck={false}
                value={query}
                onChange={e => setQuery(e.target.value)}
              />
            </label>
          </div>

          {settings && <DownloadForm settings={settings} updateSettings={updateSettings} />}

          <div className="flex min-h-0 flex-1">
            <div className="flex min-w-0 flex-1 flex-col">
              <div className={cn(GRID, 'h-8 shrink-0 border-b text-xs text-muted-foreground')}>
                {COLUMNS.map(([key, label]) => (
                  <button key={key} type="button" className={cn('flex items-center gap-1 hover:text-foreground', key === 'progress' && 'justify-end')} onClick={() => toggleSort(key)}>
                    {label}
                    {sort.key === key && (sort.dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                  </button>
                ))}
              </div>
              <div className="flex-1 overflow-y-auto">
                {rows.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={item.id === selectedId}
                    className={cn(GRID, 'h-9 w-full text-left text-sm outline-none focus-visible:bg-accent/50', item.id === selectedId ? 'bg-accent' : 'hover:bg-accent/50')}
                    onClick={() => setSelectedId(item.id === selectedId ? null : item.id)}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={cn('size-2 shrink-0 rounded-full', SOURCE_DOT[item.source])} title={SOURCE_LABEL[item.source]} />
                      <Thumb key={item.thumbnail || 'none'} url={item.thumbnail} className="size-6 rounded-sm" iconSize={12} />
                      <span className="truncate" title={item.title}>{item.title}</span>
                    </span>
                    <span className="text-muted-foreground">{item.format.toUpperCase()}</span>
                    <span className={item.status === 'error' ? 'text-destructive' : 'text-muted-foreground'}>{STATUS_LABEL[item.status] || item.status}</span>
                    <span className="text-right text-muted-foreground tabular-nums">{progressText(item)}</span>
                  </button>
                ))}
                {rows.length === 0 && (items.length > 0 ? (
                  <p className="p-8 text-center text-muted-foreground">No downloads match this view.</p>
                ) : (
                  <div className="mx-auto flex max-w-md flex-col gap-2 p-8 text-center text-muted-foreground">
                    <h2 className="font-medium text-foreground">Nothing downloaded yet</h2>
                    <p>Copy a link from YouTube, Spotify, TikTok or Instagram anywhere. A small popup appears in the bottom left where you pick MP3 or MP4. Or paste the link above.</p>
                    <p className="text-xs">Spotify songs are looked up on YouTube, saved as MP3 and tagged with title, artist, album and cover from Spotify.</p>
                  </div>
                ))}
              </div>
            </div>
            {selected && <DetailPanel item={selected} />}
          </div>
        </main>
      )}
    </div>
  );
}
