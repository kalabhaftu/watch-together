import { invoke } from '@tauri-apps/api/core';
import {
  MAX_MESSAGE_ATTACHMENT_BYTES,
  isMessageAttachmentId,
  isSafeMessageAttachmentFileName,
  readMessageAttachmentUploadResponse,
  type MessageAttachment,
} from '../../../packages/contracts/message-attachments';

export type DesktopMessageAttachmentScope = {
  kind: 'room' | 'conversation';
  id: string;
};

export async function uploadDesktopMessageAttachment(
  scope: DesktopMessageAttachmentScope,
  expectedAccountId: string,
  file: File,
): Promise<MessageAttachment> {
  if (!isSafeMessageAttachmentFileName(file.name) || file.size < 1 || file.size > MAX_MESSAGE_ATTACHMENT_BYTES) {
    throw new Error(`${file.name || 'This file'} must have a safe filename and be between 1 byte and 4 MiB.`);
  }
  if (!isMessageAttachmentId(scope.id) || !isMessageAttachmentId(expectedAccountId)) {
    throw new Error('The message destination or account is invalid.');
  }

  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    throw new Error(`${file.name} could not be read from this device.`);
  }
  if (bytes.byteLength !== file.size || bytes.byteLength > MAX_MESSAGE_ATTACHMENT_BYTES) {
    throw new Error(`${file.name} changed while it was being read.`);
  }

  const response = await invoke<unknown>('desktop_upload_message_attachment', {
    scopeKind: scope.kind,
    scopeId: scope.id,
    expectedAccountId,
    fileName: file.name,
    bytes: Array.from(bytes),
  });
  const parsed = readMessageAttachmentUploadResponse(response);
  if (!parsed || parsed.attachment.fileName !== file.name || parsed.attachment.sizeBytes !== file.size) {
    throw new Error('The attachment service returned an unexpected response.');
  }
  return parsed.attachment;
}

export async function discardDesktopMessageAttachment(attachmentId: string, expectedAccountId: string): Promise<void> {
  if (!isMessageAttachmentId(attachmentId) || !isMessageAttachmentId(expectedAccountId)) {
    throw new Error('The message attachment or account is invalid.');
  }
  await invoke('desktop_discard_message_attachment', { attachmentId, expectedAccountId });
}

export async function downloadDesktopMessageAttachment(
  attachment: MessageAttachment,
  expectedAccountId: string,
): Promise<Blob> {
  const response = await invoke<unknown>('desktop_download_message_attachment', {
    attachmentId: attachment.id,
    expectedAccountId,
    fileName: attachment.fileName,
    mediaType: attachment.mediaType,
    sizeBytes: attachment.sizeBytes,
  });
  if (!isRecord(response) || !hasExactKeys(response, ['mediaType', 'sizeBytes', 'bytes']) ||
    response.mediaType !== attachment.mediaType || response.sizeBytes !== attachment.sizeBytes ||
    !Array.isArray(response.bytes) || response.bytes.length !== attachment.sizeBytes) {
    throw new Error('The attachment download returned an unexpected response.');
  }
  const bytes = new Uint8Array(response.bytes.length);
  for (let index = 0; index < response.bytes.length; index += 1) {
    const byte: unknown = response.bytes[index];
    if (typeof byte !== 'number' || !Number.isInteger(byte) || byte < 0 || byte > 255) {
      throw new Error('The attachment download returned an unexpected response.');
    }
    bytes[index] = byte;
  }
  return new Blob([bytes.buffer as ArrayBuffer], { type: attachment.mediaType });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}
