'use client';

import {
  MAX_MESSAGE_ATTACHMENT_BYTES,
  isMessageAttachmentId,
  readMessageAttachmentUploadResponse,
  type MessageAttachment,
} from '../../../../../packages/contracts/message-attachments';

export type MessageAttachmentUploadScope =
  | { kind: 'room'; id: string }
  | { kind: 'conversation'; id: string };

export class MessageAttachmentClientError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'MessageAttachmentClientError';
    this.status = status;
  }
}

export async function uploadMessageAttachment(
  scope: MessageAttachmentUploadScope,
  file: File,
): Promise<MessageAttachment> {
  if (!isMessageAttachmentId(scope.id)) {
    throw new MessageAttachmentClientError('The message destination is invalid.', 400);
  }
  if (file.size < 1) {
    throw new MessageAttachmentClientError('Empty files cannot be attached.', 400);
  }
  if (file.size > MAX_MESSAGE_ATTACHMENT_BYTES) {
    throw new MessageAttachmentClientError('Each attachment must be 4 MiB or smaller.', 413);
  }

  const pathScope = scope.kind === 'room' ? 'rooms' : 'conversations';
  let response: Response;
  try {
    response = await fetch(`/api/message-attachments/${pathScope}/${encodeURIComponent(scope.id)}`, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-File-Name': encodeURIComponent(file.name),
      },
      body: file,
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new MessageAttachmentClientError('The attachment upload could not reach the service. Try again.', 0);
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    if (response.ok) {
      throw new MessageAttachmentClientError('The attachment service returned an unexpected response.', 502);
    }
  }

  if (!response.ok) {
    const message = typeof payload === 'object' && payload !== null && 'message' in payload &&
      typeof payload.message === 'string'
      ? payload.message
      : 'The attachment could not be uploaded.';
    throw new MessageAttachmentClientError(message, response.status);
  }

  const result = readMessageAttachmentUploadResponse(payload);
  if (!result) throw new MessageAttachmentClientError('The attachment service returned an unexpected response.', 502);
  return result.attachment;
}

export async function discardMessageAttachment(attachmentId: string): Promise<void> {
  if (!isMessageAttachmentId(attachmentId)) {
    throw new MessageAttachmentClientError('The message attachment is invalid.', 400);
  }

  let response: Response;
  try {
    response = await fetch(`/api/message-attachments/${encodeURIComponent(attachmentId)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new MessageAttachmentClientError('The unused attachment could not be removed yet.', 0);
  }

  if (response.status === 204) return;
  let payload: unknown = null;
  try { payload = await response.json(); } catch { /* Use the safe fallback below. */ }
  const message = typeof payload === 'object' && payload !== null && 'message' in payload &&
    typeof payload.message === 'string'
    ? payload.message
    : 'The unused attachment could not be removed yet.';
  throw new MessageAttachmentClientError(message, response.status);
}
