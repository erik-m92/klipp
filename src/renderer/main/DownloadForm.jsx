import { useEffect, useRef, useState } from 'react';
import { AUDIO_QUALITIES, VIDEO_QUALITIES, baseName, cleanIpcError } from '../shared/lib.js';
import { DownloadIcon, FolderIcon, LinkIcon, MusicIcon, VideoIcon } from '../shared/icons.jsx';

function previewMeta(info) {
  if (info.source === 'spotify') {
    const kind = info.kind === 'album' ? `Album · ${info.count} Songs` : info.kind === 'playlist' ? `Playlist · ${info.count} Songs` : 'Song';
    return ['Spotify', kind, 'wird auf YouTube gesucht und als MP3 geladen'].join(' · ');
  }
  if (info.source === 'tiktok') return [info.author, 'TikTok-Video'].filter(Boolean).join(' · ');
  if (info.source === 'instagram') return [info.author, 'Instagram-Reel'].filter(Boolean).join(' · ');
  return [info.author, info.kind === 'playlist' ? 'Playlist' : 'Video'].filter(Boolean).join(' · ');
}

export default function DownloadForm({ settings, updateSettings }) {
  const [url, setUrl] = useState('');
  const [preview, setPreview] = useState(null);   // erkannter Link mit Titel und Vorschaubild
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const token = useRef(0);

  // Spotify-Links gibt es nur als MP3 (das Audio kommt von YouTube).
  const mp3Only = Boolean(preview && preview.source === 'spotify');
  const format = mp3Only ? 'mp3' : settings.defaultFormat === 'mp3' ? 'mp3' : 'mp4';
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
      let info = null;
      let message = '';
      try {
        info = await window.api.info.fetch(text);
      } catch (err) {
        message = cleanIpcError(err);
      }
      if (mine !== token.current) return;
      setLoading(false);
      setPreview(info);
      if (!info) setError(message || 'Dieser Link wird nicht unterstützt. Möglich sind YouTube, Spotify, TikTok und Instagram.');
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
      const p = preview && preview.url ? preview : { url: text };
      await window.api.queue.add({
        url: p.url || text,
        format,
        quality,
        title: p.title,
        author: p.author,
        thumbnail: p.thumbnail,
        entity: p.entity || null,
      });
      setUrl('');
      setPreview(null);
    } catch (err) {
      setError(cleanIpcError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const setQuality = v => updateSettings(format === 'mp3' ? { audioQuality: v } : { videoQuality: v });

  return (
    <section className="panel hero">
      <div className="url-row">
        <div className="url-field">
          <LinkIcon size={18} className="url-icon" />
          <input
            id="urlInput"
            type="text"
            placeholder="Link von YouTube, Spotify, TikTok oder Instagram einfügen …"
            spellCheck={false}
            autoComplete="off"
            value={url}
            onChange={e => setUrl(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') start(); }}
          />
          <button className="ghost-btn" type="button" onClick={paste}>Einfügen</button>
        </div>
        <button id="btnDownload" className="primary-btn" type="button" disabled={!preview || submitting} onClick={start}>
          <DownloadIcon size={18} />
          <span>Herunterladen</span>
        </button>
      </div>

      <div className="options-row">
        <div className="segmented" role="radiogroup" aria-label="Format">
          <button
            className="seg" role="radio" type="button"
            aria-checked={format === 'mp4'}
            disabled={mp3Only}
            title={mp3Only ? 'Spotify-Songs werden als MP3 geladen' : undefined}
            onClick={() => updateSettings({ defaultFormat: 'mp4' })}
          >
            <VideoIcon /><span>MP4 <small>Video</small></span>
          </button>
          <button className="seg" role="radio" type="button" aria-checked={format === 'mp3'} onClick={() => updateSettings({ defaultFormat: 'mp3' })}>
            <MusicIcon /><span>MP3 <small>Audio</small></span>
          </button>
        </div>
        <label className="select-wrap">
          <span className="select-label">Qualität</span>
          <select value={quality} onChange={e => setQuality(e.target.value)}>
            {qualities.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
        </label>
        <div className="spacer" />
        <button className="ghost-btn" type="button" title="Download-Ordner öffnen" onClick={() => window.api.shell.openDownloadDir()}>
          <FolderIcon />
          <span>{baseName(settings.downloadDir) || settings.downloadDir}</span>
        </button>
      </div>

      {(loading || preview) && (
        <div className="preview">
          {preview && preview.thumbnail && !loading && <img className="preview-thumb" src={preview.thumbnail} alt="" />}
          <div className="preview-text">
            <div className="preview-title">{loading ? 'Lade Informationen …' : preview.title || preview.url}</div>
            {!loading && <div className="preview-meta">{previewMeta(preview)}</div>}
          </div>
        </div>
      )}
      {error && !loading && <div className="field-error">{error}</div>}
    </section>
  );
}
