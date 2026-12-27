'use client';

import { QueueImportSection } from './queue-import-section';
import { useId, useRef, useState } from 'react';
import { MAX_ROOM_QUEUE_IMPORT_ITEMS, type RoomQueueImportRequest } from '../../../../../../packages/contracts/room-queue-import';
import { RoomRequestError } from '../../room-request';
import { queueUrlImportPreview } from './queue-url-import-preview';
import { QueueUrlListInput } from './queue-url-list-input';

export function QueueUrlImport({
  revision,
  availableSlots,
  busy,
  onImport,
}: {
  revision: number;
  availableSlots: number;
  busy: boolean;
  onImport(request: RoomQueueImportRequest): Promise<void>;
}) {
  const inputId = useId();
  const submitting = useRef(false);
  const [text, setText] = useState('');
  const [bulk, setBulk] = useState(false);
  const [status, setStatus] = useState('');
  const preview = queueUrlImportPreview(text, revision, process.env.NODE_ENV === 'development');
  const capacityError = preview.lines.length > availableSlots ? 'The queue does not have enough space for these links.' : null;

  async function submit() {
    if (!preview.request || capacityError || busy || submitting.current) return;
    submitting.current = true;
    setStatus('');
    try {
      await onImport(preview.request);
      setText('');
      setStatus('Links added to the queue.');
    } catch (error) {
      if (error instanceof RoomRequestError && error.status === 409) {
        setStatus('The queue changed or is full. Review the latest queue before trying again.');
      } else if (!(error instanceof RoomRequestError) || error.status === 0 || error.status >= 500) {
        setStatus('The import outcome is uncertain. Check the queue before retrying to avoid duplicates.');
      } else {
        setStatus(error.message);
      }
    } finally {
      submitting.current = false;
    }
  }

  return (
    <QueueImportSection label="Import video links">
      <div className="queue-import-tabs" role="group" aria-label="Link entry mode">
        <button type="button" aria-pressed={!bulk} onClick={() => { setBulk(false); setText(text.split(/\r?\n/u)[0]); setStatus(''); }}>Single link</button>
        <button type="button" aria-pressed={bulk} onClick={() => { setBulk(true); setStatus(''); }}>Multiple links</button>
      </div>
      <p>{bulk ? `Paste up to ${MAX_ROOM_QUEUE_IMPORT_ITEMS} video links, one per line.` : 'Paste one video or YouTube link.'}</p>
      {bulk && <QueueUrlListInput disabled={busy} onLoaded={(value) => { setText(value); setStatus(''); }} />}
      <label htmlFor={inputId}>{bulk ? 'Video links' : 'Video link'}</label>
      <textarea
        id={inputId}
        value={text}
        onChange={(event) => { setText(bulk ? event.currentTarget.value : event.currentTarget.value.replace(/[\r\n]/gu, '')); setStatus(''); }}
        rows={bulk ? 5 : 2}
        placeholder="https://www.youtube.com/watch?v=..."
        disabled={busy}
        autoComplete="off"
        spellCheck={false}
      />
      {preview.error || capacityError ? <p className="form-message" role="status">{preview.error || capacityError}</p> : null}
      {preview.lines.length > 0 ? (
        <ol aria-label="Import preview">
          {preview.lines.map((line) => (
            <li key={line.line}>
              Line {line.line} · {line.error ?? line.url}
            </li>
          ))}
        </ol>
      ) : null}
      <button className="button-secondary" type="button" disabled={busy || !preview.request || !!capacityError} onClick={() => void submit()}>
        {bulk ? 'Add links to queue' : 'Add to queue'}
      </button>
      {status ? <p className="form-message" role="status">{status}</p> : null}
    </QueueImportSection>
  );
}
