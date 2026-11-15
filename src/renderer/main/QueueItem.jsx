import { useState } from 'react';
import { SOURCE_LABEL, STATUS_LABEL, baseName, hasEta, qualityLabel } from '../shared/lib.js';
import { PlayIcon } from '../shared/icons.jsx';

function metaParts(item) {
  const parts = [];
  const q = qualityLabel(item);
  parts.push(`${item.format.toUpperCase()}${q ? ' · ' + q : ''}`);
  if (item.source === 'spotify') {
    const sp = item.spotify || {};
    if (sp.collection && sp.collection.name) parts.push(`${sp.collection.kind === 'album' ? 'Album' : 'Playlist'}: ${sp.collection.name}`);
    else if (sp.album) parts.push(sp.album);
    if (sp.year) parts.push(sp.year);
  } else if ((item.source === 'tiktok' || item.source === 'instagram') && item.author) {
    parts.push(item.author);
  }
  if (item.kind === 'playlist' && item.playlistCount) parts.push(`Playlist · ${item.playlistIndex || 0}/${item.playlistCount}`);
  if (item.status === 'running') {
    parts.push(item.stage);
    if (item.downloaded || item.total) parts.push({ mono: `${item.downloaded}${item.total ? ' / ' + item.total : ''}` });
    if (item.speed) parts.push({ mono: item.speed });
    if (hasEta(item.eta)) parts.push({ mono: `ETA ${item.eta}` });
    if (item.kind === 'playlist' && item.currentTitle) parts.push(item.currentTitle);
  } else if (item.status === 'done' && item.files && item.files.length > 1) {
    parts.push(`${item.files.length} Dateien`);
  } else if (item.status === 'queued') {
    parts.push('Wartet auf Start');
  }
  return parts;
}

function Thumb({ url }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return <div className="item-thumb placeholder"><PlayIcon size={22} /></div>;
  }
  return <img className="item-thumb" src={url} alt="" onError={() => setFailed(true)} />;
}

export default function QueueItem({ item }) {
  const { queue, shell } = window.api;
  const downloading = item.stage === 'Lädt herunter';
  const indeterminate = item.status === 'running' && !downloading && (item.percent === 0 || item.percent >= 100);
  const barClass = ['bar', item.status === 'done' && 'done', item.status === 'error' && 'error', indeterminate && 'indeterminate'].filter(Boolean).join(' ');
  const width = item.status === 'done' || item.status === 'error' ? 100 : Math.max(0, Math.min(100, item.percent));
  const showPercent = item.status === 'running' && item.percent > 0 && item.percent < 100;
  const active = item.status === 'running' || item.status === 'queued';

  return (
    <article className={`item ${item.status}`}>
      <Thumb key={item.thumbnail || 'none'} url={item.thumbnail} />
      <div className="item-main">
        <div className="item-top">
          <div className="item-title" title={item.title}>{item.title}</div>
          {SOURCE_LABEL[item.source] && <span className={`badge source ${item.source}`}>{SOURCE_LABEL[item.source]}</span>}
          <span className={`badge ${item.status}`}>
            {STATUS_LABEL[item.status] || item.status}
            {showPercent && <span className="mono"> {item.percent.toFixed(0)}%</span>}
          </span>
        </div>
        <div className="item-meta">
          {metaParts(item).map((part, i) => (
            <span key={i}>
              {i > 0 && ' · '}
              {typeof part === 'string' ? part : <span className="mono">{part.mono}</span>}
            </span>
          ))}
        </div>
        {item.source === 'spotify' && item.match && (
          <div className="item-match" title={item.match.url || ''}>
            YouTube-Treffer: {item.match.title}{item.match.channel ? ` · ${item.match.channel}` : ''}
          </div>
        )}
        {item.status === 'error' && <div className="item-error">{item.error || 'Unbekannter Fehler'}</div>}
        {item.status === 'done' && item.filePath && <div className="item-file" title={item.filePath}>{baseName(item.filePath)}</div>}
        {['running', 'done', 'error'].includes(item.status) && (
          <div className={barClass}><i style={indeterminate ? undefined : { width: `${width}%` }} /></div>
        )}
      </div>
      <div className="item-actions">
        {active && <button className="ghost-btn small danger" onClick={() => queue.cancel(item.id)}>Abbrechen</button>}
        {item.status === 'done' && item.filePath && (
          <>
            <button className="ghost-btn small" onClick={() => shell.openPath(item.filePath)}>Öffnen</button>
            <button className="ghost-btn small" onClick={() => shell.showInFolder(item.filePath)}>Im Ordner zeigen</button>
          </>
        )}
        {/* Waehrend "Breche ab …" laeuft der alte Auftrag noch; retry() wuerde nichts tun. */}
        {(item.status === 'error' || item.status === 'cancelled') && item.stage !== 'Breche ab …' && <button className="ghost-btn small" onClick={() => queue.retry(item.id)}>Erneut versuchen</button>}
        {item.status !== 'running' && <button className="ghost-btn small" onClick={() => queue.remove(item.id)}>Entfernen</button>}
      </div>
    </article>
  );
}
