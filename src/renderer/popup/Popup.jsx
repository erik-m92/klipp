import { useEffect, useState } from 'react';
import { baseName, hasEta } from '../shared/lib.js';
import { CloseIcon, MusicIcon, PlayIcon, VideoIcon } from '../shared/icons.jsx';

const api = window.popup;

function offerEyebrow(offer) {
  const count = offer.count ? ` · ${offer.count} Songs` : '';
  if (offer.source === 'spotify') {
    if (offer.kind === 'album') return 'Spotify-Album erkannt' + count;
    if (offer.kind === 'playlist') return 'Spotify-Playlist erkannt' + count;
    return 'Spotify-Song erkannt';
  }
  if (offer.source === 'tiktok') return 'TikTok-Video erkannt';
  if (offer.source === 'instagram') return 'Instagram-Reel erkannt';
  return offer.kind === 'playlist' ? 'YouTube-Playlist erkannt' : 'YouTube-Link erkannt';
}

function jobView(item) {
  const fmt = item.format.toUpperCase();
  if (item.status === 'queued' || item.status === 'running') {
    const downloading = item.stage === 'Lädt herunter';
    const indeterminate = item.status === 'queued' || (!downloading && (item.percent === 0 || item.percent >= 100));
    const parts = [];
    if (downloading) {
      parts.push(`${item.percent.toFixed(0)}%`);
      if (item.speed) parts.push(item.speed);
      if (hasEta(item.eta)) parts.push('noch ' + item.eta);
    } else {
      parts.push(item.stage);
    }
    if (item.kind === 'playlist' && item.playlistCount) parts.push(`${item.playlistIndex || 0}/${item.playlistCount}`);
    return {
      eyebrow: item.status === 'queued' ? 'In der Warteschlange' : item.source === 'spotify' ? 'Lädt MP3 via YouTube …' : `Lädt ${fmt} …`,
      meta: parts.join(' · '),
      indeterminate,
      width: item.percent,
    };
  }
  if (item.status === 'done') {
    return {
      eyebrow: `${fmt} gespeichert`,
      meta: item.files && item.files.length > 1 ? `${item.files.length} Dateien` : item.filePath ? baseName(item.filePath) : 'Fertig',
      width: 100,
      done: true,
    };
  }
  return {
    eyebrow: item.status === 'cancelled' ? 'Abgebrochen' : 'Download fehlgeschlagen',
    meta: item.error || '',
    width: 100,
    failed: true,
    metaError: true,
  };
}

function Thumb({ url }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="thumb-wrap">
      {url && !failed
        ? <img className="thumb" src={url} alt="" onError={() => setFailed(true)} />
        : <div className="thumb-icon"><PlayIcon size={22} /></div>}
    </div>
  );
}

export default function Popup() {
  const [shown, setShown] = useState(false);
  // view.mode: 'offer' | 'busy' | 'job' | 'batch' | 'error'
  const [view, setView] = useState({ mode: 'offer', offer: null, defaultFormat: 'mp4' });
  const [timer, setTimer] = useState({ ms: 0, run: 0 });

  useEffect(() => {
    const offs = [
      api.onShow(({ offer, defaultFormat }) => {
        setView({ mode: 'offer', offer, defaultFormat });
        requestAnimationFrame(() => setShown(true));
      }),
      api.onUpdate(({ offer }) => setView(v => (v.offer && v.offer.offerId === offer.offerId && (v.mode === 'offer' || v.mode === 'busy')
        ? { ...v, offer, mode: offer.error ? 'error' : v.mode, text: offer.error }
        : v))),
      api.onBusy(({ text }) => setView(v => ({ ...v, mode: 'busy', text: text || 'Lade …' }))),
      api.onError(({ text }) => setView(v => ({ ...v, mode: 'error', text: text || 'Fehler', showApp: true }))),
      api.onBatch(({ count, title }) => setView(v => ({ ...v, mode: 'batch', count, title }))),
      api.onJob(({ item }) => setView(v => ({ ...v, mode: 'job', item }))),
      api.onHide(() => setShown(false)),
      api.onTimer(({ ms }) => setTimer(t => ({ ms, run: t.run + 1 }))),
    ];
    const onKey = (e) => { if (e.key === 'Escape') api.dismiss(); };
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
  let thumbnail = null;
  if (job) {
    eyebrow = job.eyebrow;
    title = item.title;
    thumbnail = item.thumbnail || (offer && offer.thumbnail);
  } else if (mode === 'batch') {
    eyebrow = `${view.count} Songs in die Warteschlange gelegt`;
    title = view.title;
    thumbnail = offer && offer.thumbnail;
  } else if (offer) {
    eyebrow = mode === 'error' && spotify ? 'Spotify-Link' : offerEyebrow(offer);
    title = offer.title || offer.url;
    thumbnail = offer.thumbnail;
  }

  const done = (job && job.done) || mode === 'batch';
  const failed = (job && job.failed) || mode === 'error';
  const cardClass = ['card', shown && 'show', done && 'done', failed && 'error', spotify && mode !== 'job' && 'spotify'].filter(Boolean).join(' ');
  const choose = format => offer && api.choose(offer.offerId, format);

  return (
    <div
      className={cardClass}
      onMouseEnter={() => api.hover(true)}
      onMouseLeave={() => api.hover(false)}
    >
      <Thumb key={thumbnail || 'none'} url={thumbnail} />
      <div className="body">
        <div className="eyebrow">{eyebrow}</div>
        <div className="title">{title || '…'}</div>

        {mode === 'offer' && offer && (
          <div className="row">
            {spotify ? (
              <button className="btn primary wide" type="button" onClick={() => choose('mp3')}>
                <MusicIcon size={15} width={2} /> MP3 laden <small>via YouTube</small>
              </button>
            ) : (
              <>
                <button className={`btn${view.defaultFormat === 'mp3' ? ' primary' : ''}`} type="button" onClick={() => choose('mp3')}>
                  <MusicIcon size={15} width={2} /> MP3
                </button>
                <button className={`btn${view.defaultFormat !== 'mp3' ? ' primary' : ''}`} type="button" onClick={() => choose('mp4')}>
                  <VideoIcon size={15} width={2} /> MP4
                </button>
              </>
            )}
          </div>
        )}

        {mode === 'busy' && (
          <div className="busy"><span className="spinner" /><span>{view.text}</span></div>
        )}

        {job && !job.done && (
          <div className="job">
            <div className={`bar${job.indeterminate ? ' indeterminate' : ''}`}>
              <i style={job.indeterminate ? undefined : { width: `${job.width}%` }} />
            </div>
            <div className={`meta${job.metaError ? ' error' : ''}`}>{job.meta}</div>
          </div>
        )}

        {job && job.done && (
          <div className="row">
            <button className="btn" type="button" onClick={() => api.action('showInFolder')}>Im Ordner zeigen</button>
            <button className="btn primary" type="button" onClick={() => api.action('open')}>Öffnen</button>
          </div>
        )}

        {mode === 'batch' && (
          <div className="job">
            <div className="meta">Jeder Song wird auf YouTube gesucht und als MP3 gespeichert.</div>
          </div>
        )}

        {mode === 'error' && (
          <div className="job"><div className="meta error">{view.text}</div></div>
        )}

        {((job && item.status === 'error') || mode === 'batch' || (mode === 'error' && view.showApp)) && (
          <div className="row">
            <button className="btn" type="button" onClick={() => api.action('showApp')}>In der App ansehen</button>
          </div>
        )}
      </div>

      {/* Das X blendet nur das Popup aus; ein laufender Download geht im Hauptfenster weiter. */}
      <button className="close" type="button" aria-label="Schließen" onClick={() => api.dismiss()}>
        <CloseIcon size={14} width={2.4} />
      </button>

      {timer.ms > 0 && (
        <div className="timer run">
          <i key={timer.run} style={{ animationDuration: `${timer.ms}ms` }} />
        </div>
      )}
    </div>
  );
}
