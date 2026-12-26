import { useState } from 'react';
import { parseRoomQueueImportLines, type RoomQueueImportRequest } from '../../../packages/contracts/room-queue-import';

export function DesktopQueueImportForm({ revision, busy, onImport }: {
  revision: number;
  busy: boolean;
  onImport(request: RoomQueueImportRequest): Promise<boolean>;
}) {
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<RoomQueueImportRequest | null>(null);
  const [message, setMessage] = useState('');

  function prepare() {
    const parsed = parseRoomQueueImportLines(text, revision, import.meta.env.DEV);
    setPreview(parsed);
    setMessage(parsed ? '' : 'Enter up to 20 valid HTTPS video URLs, one per line.');
  }

  async function submit() {
    if (!preview || busy) return;
    const success = await onImport(preview);
    setPreview(null);
    if (success) {
      setText('');
      setMessage('Queue items imported.');
    } else setMessage('Import was not confirmed. Review the queue before trying again.');
  }

  return (
    <details className="room-settings-form">
      <summary>Import video URLs</summary>
      <label className="field-label" htmlFor="desktop-queue-import">One video URL per line</label>
      <textarea id="desktop-queue-import" value={text} maxLength={42000} disabled={busy}
        onChange={(event) => { setText(event.currentTarget.value); setPreview(null); setMessage(''); }} />
      <button className="secondary-button" type="button" disabled={busy || !text.trim()} onClick={prepare}>Preview import</button>
      {preview && <>
        <ol>{preview.items.map((item, index) => <li key={index}>
          {item.title && <strong>{item.title} </strong>}<span>{item.sourceUrl}</span>
        </li>)}</ol>
        <button className="secondary-button" type="button" disabled={busy} onClick={() => void submit()}>Import {preview.items.length} items</button>
      </>}
      {message && <p role="status">{message}</p>}
    </details>
  );
}
