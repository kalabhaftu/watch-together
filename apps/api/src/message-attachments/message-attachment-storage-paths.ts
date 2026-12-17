import { join } from 'node:path';
import {
  ensurePrivateMediaDirectory,
  getMediaStorageRoot,
} from '../media-library/media-storage-paths.js';
import { isMessageAttachmentId } from '../../../../packages/contracts/message-attachments.js';

export function getMessageAttachmentsRoot(): string {
  return join(getMediaStorageRoot(), 'message-attachments');
}

export function getMessageAttachmentStagingRoot(): string {
  return join(getMessageAttachmentsRoot(), '.staging');
}

export function getMessageAttachmentPath(attachmentId: string): string {
  assertMessageAttachmentId(attachmentId);
  return join(getMessageAttachmentsRoot(), `${attachmentId.toLowerCase()}.bin`);
}

export function getMessageAttachmentStagingPath(attachmentId: string, stagingName: string): string {
  assertMessageAttachmentId(attachmentId);
  if (!isValidMessageAttachmentStagingName(attachmentId, stagingName)) {
    throw new Error('MESSAGE_ATTACHMENT_STAGING_NAME_INVALID');
  }
  return join(getMessageAttachmentStagingRoot(), stagingName);
}

export async function ensureMessageAttachmentDirectories(): Promise<void> {
  await ensurePrivateMediaDirectory(getMediaStorageRoot());
  await ensurePrivateMediaDirectory(getMessageAttachmentsRoot());
  await ensurePrivateMediaDirectory(getMessageAttachmentStagingRoot());
}

export function assertMessageAttachmentId(attachmentId: string): void {
  if (!isMessageAttachmentId(attachmentId)) throw new Error('MESSAGE_ATTACHMENT_ID_INVALID');
}

export function isValidMessageAttachmentStagingName(attachmentId: string, stagingName: string): boolean {
  if (!isMessageAttachmentId(attachmentId)) return false;
  const match = /^([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.tmp$/i.exec(stagingName);
  return Boolean(match && match[1]!.toLowerCase() === attachmentId.toLowerCase());
}
