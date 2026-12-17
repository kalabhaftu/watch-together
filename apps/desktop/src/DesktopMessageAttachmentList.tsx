import { useEffect, useRef, useState } from 'react';
import { isMessageAttachmentMediaType, type MessageAttachment } from '../../../packages/contracts/message-attachments';
import { downloadDesktopMessageAttachment } from './desktop-message-attachment-client';
import './styles/desktop-message-attachments.css';

function isInlineImage(value: MessageAttachment['mediaType']): boolean {
  return isMessageAttachmentMediaType(value) && value !== 'application/octet-stream';
}

function DesktopMessageAttachmentItem({
  attachment,
  accountId,
}: {
  attachment: MessageAttachment;
  accountId: string;
}) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const mountedRef = useRef(false);
  const inline = isInlineImage(attachment.mediaType);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => () => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }, [objectUrl]);

  async function prepareFile() {
    if (loading || objectUrl) return;
    setLoading(true);
    setError('');
    try {
      const blob = await downloadDesktopMessageAttachment(attachment, accountId);
      const nextObjectUrl = URL.createObjectURL(blob);
      if (!mountedRef.current) {
        URL.revokeObjectURL(nextObjectUrl);
        return;
      }
      setObjectUrl(nextObjectUrl);
    } catch (cause) {
      if (mountedRef.current) {
        setError(cause instanceof Error ? cause.message : 'This attachment could not be opened.');
      }
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }

  return (
    <li className="desktop-message-attachment">
      {inline ? (
        objectUrl ? <img src={objectUrl} alt={attachment.fileName} /> : null
      ) : null}
      {!objectUrl ? (
        <button type="button" className="text-button" onClick={() => void prepareFile()} disabled={loading}>
          {loading ? 'Loading…' : inline ? `Show image: ${attachment.fileName}` : `Prepare download: ${attachment.fileName}`}
        </button>
      ) : inline ? (
        <span className="desktop-message-attachment-actions">
          <a className="text-button" href={objectUrl} download={attachment.fileName}>Download {attachment.fileName}</a>
          <button type="button" className="text-button" onClick={() => setObjectUrl(null)}>Hide image</button>
        </span>
      ) : (
        <a className="text-button" href={objectUrl} download={attachment.fileName}>Download {attachment.fileName}</a>
      )}
      {error ? <p className="desktop-message-attachment-error" role="status">{error}</p> : null}
    </li>
  );
}

export function DesktopMessageAttachmentList({
  attachments,
  accountId,
}: {
  attachments: readonly MessageAttachment[];
  accountId: string;
}) {
  if (attachments.length === 0) return null;
  return (
    <ul className="desktop-message-attachment-list" aria-label="Message attachments">
      {attachments.map((attachment) => (
        <DesktopMessageAttachmentItem key={`${accountId}:${attachment.id}`} attachment={attachment} accountId={accountId} />
      ))}
    </ul>
  );
}
