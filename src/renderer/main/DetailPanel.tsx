import { SOURCE_DOT, SOURCE_LABEL, STATUS_LABEL, baseName, formatLabel, hasEta } from '../shared/lib';
import { Bar, Button, Thumb, cn } from '../shared/ui';
import type { ReactNode } from 'react';
import type { QueueItem } from '../shared/types';

function Field({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={cn('text-sm', className)}>{children}</div>
    </div>
  );
}

function collectionText(item: QueueItem): string {
  const sp = item.spotify;
  const parts: string[] = [];
  if (sp?.collection?.name) parts.push(`${sp.collection.kind === 'album' ? 'Album' : 'Playlist'}: ${sp.collection.name}`);
  else if (sp?.album) parts.push(sp.album);
  if (sp?.year) parts.push(sp.year);
  if (item.kind === 'playlist' && item.playlistCount) parts.push(`Playlist · ${item.playlistIndex || 0}/${item.playlistCount}`);
  return parts.join(' · ');
}

function transferText(item: QueueItem): string {
  const parts: string[] = [];
  if (item.downloaded || item.total) parts.push(`${item.downloaded}${item.total ? ' / ' + item.total : ''}`);
  if (item.speed) parts.push(item.speed);
  if (hasEta(item.eta)) parts.push(`ETA ${item.eta}`);
  return parts.join(' · ');
}

export default function DetailPanel({ item }: { item: QueueItem }) {
  const { queue, shell } = window.api;
  const running = item.status === 'running';
  const indeterminate = running && item.stage !== 'Downloading' && (item.percent === 0 || item.percent >= 100);
  const collection = collectionText(item);
  const transfer = running ? transferText(item) : '';
  const status = running ? `${STATUS_LABEL.running} · ${item.stage}` : item.status === 'queued' ? 'Waiting to start' : STATUS_LABEL[item.status] || item.status;

  return (
    <aside className="flex w-64 shrink-0 flex-col gap-4 overflow-y-auto border-l p-4 xl:w-80">
      <Thumb key={item.thumbnail || 'none'} url={item.thumbnail} className="aspect-video w-full rounded-md" iconSize={24} />
      <Field label="Title" className="font-medium select-text">{item.title}</Field>
      <Field label="Source" className="flex items-center gap-2">
        <span className={cn('size-2 shrink-0 rounded-full', SOURCE_DOT[item.source])} />
        <span className="truncate">{[SOURCE_LABEL[item.source], item.author].filter(Boolean).join(' · ')}</span>
      </Field>
      <Field label="Format">{formatLabel(item)}</Field>
      {collection && <Field label="Collection">{collection}</Field>}
      <Field label="Status" className="flex flex-col gap-2">
        <span>{status}</span>
        {running && <Bar percent={item.percent} indeterminate={indeterminate} />}
        {transfer && <span className="text-xs text-muted-foreground tabular-nums">{transfer}</span>}
        {running && item.kind === 'playlist' && item.currentTitle && <span className="truncate text-xs text-muted-foreground">{item.currentTitle}</span>}
      </Field>
      {item.source === 'spotify' && item.match && (
        <Field label="YouTube match" className="select-text" >
          <span title={item.match.url || ''}>{item.match.title}{item.match.channel ? ` · ${item.match.channel}` : ''}</span>
        </Field>
      )}
      {item.status === 'error' && <Field label="Error" className="text-destructive select-text">{item.error || 'Unknown error'}</Field>}
      {item.status === 'done' && item.filePath && (
        <Field label={item.files && item.files.length > 1 ? `${item.files.length} files` : 'File'} className="font-mono text-xs break-all select-text">
          <span title={item.filePath}>{baseName(item.filePath)}</span>
        </Field>
      )}

      <div className="flex flex-wrap gap-2">
        {item.status === 'done' && item.filePath && (
          <>
            <Button size="sm" onClick={() => shell.openPath(item.filePath!)}>Open</Button>
            <Button size="sm" variant="outline" onClick={() => shell.showInFolder(item.filePath!)}>Show in folder</Button>
          </>
        )}
        {/* Waehrend "Breche ab …" laeuft der alte Auftrag noch; retry() wuerde nichts tun. */}
        {(item.status === 'error' || item.status === 'cancelled') && item.stage !== 'Cancelling …' && (
          <Button size="sm" variant="outline" onClick={() => queue.retry(item.id)}>Retry</Button>
        )}
        {(running || item.status === 'queued') && <Button size="sm" variant="destructive" onClick={() => queue.cancel(item.id)}>Cancel</Button>}
        {!running && <Button size="sm" variant="destructive" onClick={() => queue.remove(item.id)}>Remove</Button>}
      </div>
    </aside>
  );
}
