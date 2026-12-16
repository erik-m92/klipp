import { useEffect, useRef, useState } from 'react';
import { Download, Link, Music, Video } from 'lucide-react';
import { AUDIO_QUALITIES, VIDEO_QUALITIES, cleanIpcError } from '../shared/lib';
import { Button, INPUT, Tab, Thumb, cn } from '../shared/ui';
import type { UpdateSettings } from './hooks';
import type { Format, LinkInfo, Settings } from '../shared/types';

function previewMeta(info: LinkInfo): string {
  if (info.source === 'spotify') {
    const kind = info.kind === 'album' ? `Album · ${info.count} Songs` : info.kind === 'playlist' ? `Playlist · ${info.count} Songs` : 'Song';
    return ['Spotify', kind, 'looked up on YouTube and saved as MP3'].join(' · ');
  }
  if (info.source === 'tiktok') return [info.author, 'TikTok video'].filter(Boolean).join(' · ');
  if (info.source === 'instagram') return [info.author, 'Instagram Reel'].filter(Boolean).join(' · ');
  return [info.author, info.kind === 'playlist' ? 'Playlist' : 'Video'].filter(Boolean).join(' · ');
}

export default function DownloadForm({ settings, updateSettings }: { settings: Settings; updateSettings: UpdateSettings }) {
  const [url, setUrl] = useState('');
  const [preview, setPreview] = useState<LinkInfo | null>(null);   // erkannter Link mit Titel und Vorschaubild
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const token = useRef(0);

  // Spotify-Links gibt es nur als MP3 (das Audio kommt von YouTube).
  const mp3Only = Boolean(preview && preview.source === 'spotify');
  const format: Format = mp3Only ? 'mp3' : settings.defaultFormat === 'mp3' ? 'mp3' : 'mp4';
  const qualities = format === 'mp3' ? AUDIO_QUALITIES : VIDEO_QUALITIES;
  const quality = String(format === 'mp3' ? settings.audioQuality : settings.videoQuality);

  // Vorschau laden, kurz nachdem sich die Eingabe geaendert hat.
  useEffect(() => {
    const text = url.trim();
    const mine = ++token.current;
    setError('');
    setPreview(null); // alte Vorschau darf nicht fuer den neuen Link gelten
    if (!text) {
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    const timer = setTimeout(async () => {
      let info: LinkInfo | null = null;
      let message = '';
      try {
        info = await window.api.info.fetch(text);
      } catch (err) {
        message = cleanIpcError(err);
      }
      if (mine !== token.current) return;
      setLoading(false);
      setPreview(info);
      if (!info) setError(message || 'This link isn’t supported. Try YouTube, Spotify, TikTok or Instagram.');
    }, 250);
    return () => clearTimeout(timer);
  }, [url]);

  const paste = async () => {
    const text = await window.api.clipboard.readText();
    if (text) setUrl(text.trim());
  };

  const start = async () => {
    const text = url.trim();
    if (!text || submitting) return;
    setSubmitting(true);
    try {
      const p = preview?.url ? preview : null;
      await window.api.queue.add({
        url: p?.url || text,
        format,
        quality,
        title: p?.title,
        author: p?.author,
        thumbnail: p?.thumbnail,
        entity: p?.entity || null,
      });
      setUrl('');
      setPreview(null);
    } catch (err) {
      setError(cleanIpcError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const setQuality = (v: string) => updateSettings(format === 'mp3' ? { audioQuality: v } : { videoQuality: v });

  return (
    <section className="flex flex-col gap-2 border-b px-4 py-3">
      <div className="flex items-center gap-2">
        <label className="relative flex-1">
          <Link size={16} className="absolute top-1/2 left-2 -translate-y-1/2 text-muted-foreground" />
          <input
            id="urlInput"
            type="text"
            className={cn(INPUT, 'w-full pl-8')}
            placeholder="Paste a link from YouTube, Spotify, TikTok or Instagram …"
            aria-label="Link"
            spellCheck={false}
            autoComplete="off"
            value={url}
            onChange={e => setUrl(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') start(); }}
          />
        </label>
        <Button variant="ghost" onClick={paste}>Paste</Button>
        <Button id="btnDownload" disabled={!preview || submitting} onClick={start}>
          <Download size={16} />
          Download
        </Button>
      </div>

      <div className="flex items-center gap-2">
        <div className="flex gap-1" role="radiogroup" aria-label="Format">
          <Tab
            role="radio" aria-checked={format === 'mp4'} active={format === 'mp4'}
            disabled={mp3Only}
            title={mp3Only ? 'Spotify songs are saved as MP3' : undefined}
            onClick={() => updateSettings({ defaultFormat: 'mp4' })}
          >
            <Video size={16} /> MP4
          </Tab>
          <Tab role="radio" aria-checked={format === 'mp3'} active={format === 'mp3'} onClick={() => updateSettings({ defaultFormat: 'mp3' })}>
            <Music size={16} /> MP3
          </Tab>
        </div>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          Quality
          <select className={cn(INPUT, 'px-2 text-foreground')} value={quality} onChange={e => setQuality(e.target.value)}>
            {qualities.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
        </label>
      </div>

      {(loading || preview) && (
        <div className="flex items-center gap-3">
          {preview && !loading && <Thumb key={preview.thumbnail || 'none'} url={preview.thumbnail} className="h-9 w-16 rounded-sm" />}
          <div className="min-w-0">
            <div className="truncate font-medium">{loading ? 'Loading info …' : preview!.title || preview!.url}</div>
            {!loading && <div className="truncate text-xs text-muted-foreground">{previewMeta(preview!)}</div>}
          </div>
        </div>
      )}
      {error && !loading && <div className="text-sm text-destructive select-text">{error}</div>}
    </section>
  );
}
