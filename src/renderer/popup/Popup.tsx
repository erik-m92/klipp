import { useEffect, useState } from 'react';
import { baseName, hasEta } from '../shared/lib';
import { LoaderCircle, Music, Video, X } from 'lucide-react';
import { Bar, Button, Thumb, cn } from '../shared/ui';
import type { Format, Offer, QueueItem } from '../shared/types';

interface View {
  mode: 'offer' | 'busy' | 'job' | 'batch' | 'error';
  offer: Offer | null;
  defaultFormat: Format;
  item?: QueueItem;
  text?: string | null;
  showApp?: boolean;
  count?: number;
  title?: string;
}

interface JobView {
  eyebrow: string;
  meta: string;
  width: number;
  indeterminate?: boolean;
  done?: boolean;
  failed?: boolean;
  metaError?: boolean;
}

const api = window.popup;

function offerEyebrow(offer: Offer): string {
  const count = offer.count ? ` · ${offer.count} Songs` : '';
  if (offer.source === 'spotify') {
    if (offer.kind === 'album') return 'Spotify album detected' + count;
    if (offer.kind === 'playlist') return 'Spotify playlist detected' + count;
    return 'Spotify song detected';
  }
  if (offer.source === 'tiktok') return 'TikTok video detected';
  if (offer.source === 'instagram') return 'Instagram Reel detected';
  return offer.kind === 'playlist' ? 'YouTube playlist detected' : 'YouTube link detected';
}

function jobView(item: QueueItem): JobView {
  const fmt = item.format.toUpperCase();
  if (item.status === 'queued' || item.status === 'running') {
    const downloading = item.stage === 'Downloading';
    const indeterminate = item.status === 'queued' || (!downloading && (item.percent === 0 || item.percent >= 100));
    const parts: string[] = [];
    if (downloading) {
      parts.push(`${item.percent.toFixed(0)}%`);
      if (item.speed) parts.push(item.speed);
      if (hasEta(item.eta)) parts.push(item.eta + ' left');
    } else {
      parts.push(item.stage);
    }
    if (item.kind === 'playlist' && item.playlistCount) parts.push(`${item.playlistIndex || 0}/${item.playlistCount}`);
    return {
      eyebrow: item.status === 'queued' ? 'Queued' : item.source === 'spotify' ? 'Getting MP3 via YouTube …' : `Downloading ${fmt} …`,
      meta: parts.join(' · '),
      indeterminate,
      width: item.percent,
    };
  }
  if (item.status === 'done') {
    return {
      eyebrow: `${fmt} saved`,
      meta: item.files && item.files.length > 1 ? `${item.files.length} files` : item.filePath ? baseName(item.filePath) : 'Done',
      width: 100,
      done: true,
    };
  }
  return {
    eyebrow: item.status === 'cancelled' ? 'Cancelled' : 'Download failed',
    meta: item.error || '',
    width: 100,
    failed: true,
    metaError: true,
  };
}

export default function Popup() {
  const [shown, setShown] = useState(false);
  const [view, setView] = useState<View>({ mode: 'offer', offer: null, defaultFormat: 'mp4' });
  const [timer, setTimer] = useState({ ms: 0, run: 0 });

  useEffect(() => {
    const offs = [
      api.onShow(({ offer, defaultFormat }) => {
        setView({ mode: 'offer', offer, defaultFormat });
        setShown(true); // kein requestAnimationFrame: das ruht, solange das Fenster als verdeckt gilt
      }),
      api.onUpdate(({ offer }) => setView(v => (v.offer && v.offer.offerId === offer.offerId && (v.mode === 'offer' || v.mode === 'busy')
        ? { ...v, offer, mode: offer.error ? 'error' : v.mode, text: offer.error }
        : v))),
      api.onBusy(({ text }) => setView(v => ({ ...v, mode: 'busy', text: text || 'Loading …' }))),
      api.onError(({ text }) => setView(v => ({ ...v, mode: 'error', text: text || 'Error', showApp: true }))),
      api.onBatch(({ count, title }) => setView(v => ({ ...v, mode: 'batch', count, title }))),
      api.onJob(({ item }) => setView(v => ({ ...v, mode: 'job', item }))),
      api.onHide(() => setShown(false)),
      api.onTimer(({ ms }) => setTimer(t => ({ ms, run: t.run + 1 }))),
    ];
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') api.dismiss(); };
    document.addEventListener('keydown', onKey);
    return () => {
      offs.forEach(off => off());
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const { mode, offer, item } = view;
  const spotify = offer && offer.source === 'spotify';
  const job = mode === 'job' && item ? jobView(item) : null;

  let eyebrow = '';
  let title = '';
  let thumbnail: string | null = null;
  if (job && item) {
    eyebrow = job.eyebrow;
    title = item.title;
    thumbnail = item.thumbnail || (offer && offer.thumbnail);
  } else if (mode === 'batch') {
    eyebrow = `${view.count} songs added to the queue`;
    title = view.title || '';
    thumbnail = offer && offer.thumbnail;
  } else if (offer) {
    eyebrow = mode === 'error' && spotify ? 'Spotify link' : offerEyebrow(offer);
    title = offer.title || offer.url;
    thumbnail = offer.thumbnail;
  }

  const failed = (job && job.failed) || mode === 'error';
  const choose = (format: Format) => offer && api.choose(offer.offerId, format);
  const meta = 'truncate text-xs text-muted-foreground tabular-nums';
  const metaError = 'line-clamp-2 text-xs text-destructive';

  return (
    <div className="h-screen p-3.5 select-none">
      <div
        className={cn(
          'relative grid h-full grid-cols-[96px_minmax(0,1fr)] items-center gap-3 rounded-xl border bg-popover py-3 pr-9 pl-3 text-popover-foreground transition duration-200 ease-out',
          shown ? 'opacity-100' : 'translate-y-4 opacity-0',
        )}
        onMouseEnter={() => api.hover(true)}
        onMouseLeave={() => api.hover(false)}
      >
        <Thumb key={thumbnail || 'none'} url={thumbnail} className="size-24 rounded-lg" iconSize={22} />
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className={cn('truncate text-xs', failed ? 'text-destructive' : 'text-muted-foreground')}>{eyebrow}</div>
          <div className="line-clamp-2 text-sm leading-tight font-medium">{title || '…'}</div>

          {mode === 'offer' && offer && (
            <div className="flex gap-2">
              {spotify ? (
                <Button size="sm" className="flex-1" onClick={() => choose('mp3')}>
                  <Music size={14} /> Get MP3 <span className="font-normal opacity-70">via YouTube</span>
                </Button>
              ) : (
                <>
                  <Button size="sm" className="flex-1" variant={view.defaultFormat === 'mp3' ? 'default' : 'outline'} onClick={() => choose('mp3')}>
                    <Music size={14} /> MP3
                  </Button>
                  <Button size="sm" className="flex-1" variant={view.defaultFormat !== 'mp3' ? 'default' : 'outline'} onClick={() => choose('mp4')}>
                    <Video size={14} /> MP4
                  </Button>
                </>
              )}
            </div>
          )}

          {mode === 'busy' && (
            <div className="flex h-7 items-center gap-2 text-xs text-muted-foreground">
              <LoaderCircle size={14} className="animate-spin" />
              <span className="truncate">{view.text}</span>
            </div>
          )}

          {job && !job.done && (
            <div className="flex flex-col gap-1.5">
              <Bar percent={job.width} indeterminate={job.indeterminate} failed={job.failed} />
              <div className={job.metaError ? metaError : meta}>{job.meta}</div>
            </div>
          )}

          {job && job.done && (
            <div className="flex gap-2">
              <Button size="sm" className="flex-1" variant="outline" onClick={() => api.action('showInFolder')}>Show in folder</Button>
              <Button size="sm" className="flex-1" onClick={() => api.action('open')}>Open</Button>
            </div>
          )}

          {mode === 'batch' && <div className={meta}>Each song is looked up on YouTube and saved as MP3.</div>}

          {mode === 'error' && <div className={metaError}>{view.text}</div>}

          {((job && item?.status === 'error') || mode === 'batch' || (mode === 'error' && view.showApp)) && (
            <div className="flex gap-2">
              <Button size="sm" className="flex-1" variant="outline" onClick={() => api.action('showApp')}>View in app</Button>
            </div>
          )}
        </div>

        {/* Das X blendet nur das Popup aus; ein laufender Download geht im Hauptfenster weiter. */}
        <button
          type="button" aria-label="Close"
          className="absolute top-2 right-2 grid size-6 place-items-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          onClick={() => api.dismiss()}
        >
          <X size={14} />
        </button>

        {timer.ms > 0 && (
          <div className="absolute inset-x-5 bottom-1.5 h-0.5 overflow-hidden rounded-full bg-muted">
            <div key={timer.run} className="h-full origin-left animate-[shrink_linear_forwards] bg-muted-foreground" style={{ animationDuration: `${timer.ms}ms` }} />
          </div>
        )}
      </div>
    </div>
  );
}
