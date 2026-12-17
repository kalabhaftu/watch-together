import { useCallback, useState, type ChangeEvent } from 'react';
import {
  MAX_MESSAGE_ATTACHMENT_BYTES,
  MAX_MESSAGE_ATTACHMENTS,
  isSafeMessageAttachmentFileName,
  type MessageAttachment,
} from '../../../packages/contracts/message-attachments';
import {
  discardDesktopMessageAttachment,
  uploadDesktopMessageAttachment,
  type DesktopMessageAttachmentScope,
} from './desktop-message-attachment-client';

export type DesktopMessageAttachmentDraft = {
  key: string;
  file: File;
  uploaded: MessageAttachment | null;
};

function scopeKey(scope: DesktopMessageAttachmentScope, accountId: string): string {
  return `${accountId.toLowerCase()}:${scope.kind}:${scope.id.toLowerCase()}`;
}

export function useDesktopMessageAttachments({
  scope,
  accountId,
}: {
  scope: DesktopMessageAttachmentScope;
  accountId: string;
}) {
  const key = scopeKey(scope, accountId);
  const [draftState, setDraftState] = useState<{ key: string; items: DesktopMessageAttachmentDraft[] }>(
    () => ({ key, items: [] }),
  );
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState('');
  const items = draftState.key === key ? draftState.items : [];

  const onFilesSelected = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    const existing = draftState.key === key ? draftState.items : [];
    const previousScopeUploads = draftState.key !== key
      ? draftState.items.flatMap((item) => item.uploaded ? [item.uploaded.id] : [])
      : [];
    const next: DesktopMessageAttachmentDraft[] = [];
    const errors: string[] = [];

    for (const file of files) {
      if (existing.length + next.length >= MAX_MESSAGE_ATTACHMENTS) {
        errors.push(`A message can include at most ${MAX_MESSAGE_ATTACHMENTS} files.`);
        break;
      }
      if (!isSafeMessageAttachmentFileName(file.name)) {
        errors.push(`${file.name || 'A selected file'} has an unsafe filename.`);
        continue;
      }
      if (file.size < 1 || file.size > MAX_MESSAGE_ATTACHMENT_BYTES) {
        errors.push(`${file.name} must be between 1 byte and 4 MiB.`);
        continue;
      }
      next.push({ key: crypto.randomUUID(), file, uploaded: null });
    }

    if (next.length > 0) {
      if (previousScopeUploads.length > 0) {
        void Promise.allSettled(previousScopeUploads.map((id) => discardDesktopMessageAttachment(id, accountId)));
      }
      setDraftState({ key, items: [...existing, ...next].slice(0, MAX_MESSAGE_ATTACHMENTS) });
    }
    setStatus(errors[0] ?? (next.length > 0 ? '' : ''));
  }, [accountId, draftState, key]);

  const remove = useCallback((draftKey: string) => {
    if (uploading) return;
    const selected = items.find((item) => item.key === draftKey);
    setDraftState((current) => current.key === key
      ? { ...current, items: current.items.filter((item) => item.key !== draftKey) }
      : current);
    if (selected?.uploaded) {
      void discardDesktopMessageAttachment(selected.uploaded.id, accountId).catch(() => {
        setStatus('The unused upload could not be removed yet. It will expire automatically.');
      });
    }
  }, [accountId, items, key, uploading]);

  const uploadSelected = useCallback(async (): Promise<MessageAttachment[]> => {
    const current = draftState.key === key ? [...draftState.items] : [];
    if (current.length === 0) return [];
    setUploading(true);
    setStatus(`Uploading ${current.length} ${current.length === 1 ? 'file' : 'files'}…`);
    try {
      for (let index = 0; index < current.length; index += 1) {
        const item = current[index]!;
        if (item.uploaded) continue;
        setStatus(`Uploading ${index + 1} of ${current.length}: ${item.file.name}`);
        const attachment = await uploadDesktopMessageAttachment(scope, accountId, item.file);
        current[index] = { ...item, uploaded: attachment };
        setDraftState((previous) => previous.key === key
          ? {
              ...previous,
              items: previous.items.map((candidate) =>
                candidate.key === item.key ? { ...candidate, uploaded: attachment } : candidate,
              ),
            }
          : previous);
      }
      setStatus('Attachments uploaded. Queueing the message…');
      return current.flatMap((item) => item.uploaded ? [item.uploaded] : []);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'An attachment could not be uploaded.');
      throw error;
    } finally {
      setUploading(false);
    }
  }, [accountId, draftState, key, scope]);

  const clear = useCallback(() => {
    setDraftState((current) => current.key === key ? { key, items: [] } : current);
    setStatus('');
  }, [key]);

  return { items, uploading, status, onFilesSelected, remove, uploadSelected, clear };
}
