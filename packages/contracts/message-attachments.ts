export const MAX_MESSAGE_ATTACHMENTS = 5;
export const MAX_MESSAGE_ATTACHMENT_BYTES = 4_194_304;
export const MAX_MESSAGE_ATTACHMENT_FILE_NAME_LENGTH = 255;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_IMAGE_MEDIA_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'] as const;

export type MessageAttachmentMediaType = typeof SAFE_IMAGE_MEDIA_TYPES[number] | 'application/octet-stream';

export type MessageAttachment = {
  id: string;
  fileName: string;
  mediaType: MessageAttachmentMediaType;
  sizeBytes: number;
};

export type MessageAttachmentUploadResponse = { attachment: MessageAttachment };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Validates ordered attachment IDs and normalizes UUID case for stable idempotency checks. */
export function readMessageAttachmentIds(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > MAX_MESSAGE_ATTACHMENTS) return null;
  if (!value.every((id) => typeof id === 'string' && UUID_PATTERN.test(id))) return null;
  const ids = value.map((id) => (id as string).toLowerCase());
  return new Set(ids).size === ids.length ? ids : null;
}

export function isMessageAttachmentId(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

export function readMessageAttachments(value: unknown): MessageAttachment[] | null {
  if (!Array.isArray(value) || value.length > MAX_MESSAGE_ATTACHMENTS) return null;
  const attachments = value.map(readMessageAttachment);
  if (!attachments.every((attachment): attachment is MessageAttachment => attachment !== null)) return null;
  if (new Set(attachments.map((attachment) => attachment.id)).size !== attachments.length) return null;
  return attachments;
}

export function readMessageAttachment(value: unknown): MessageAttachment | null {
  if (!isRecord(value) || !hasExactKeys(value, ['id', 'fileName', 'mediaType', 'sizeBytes'])) return null;
  const { id, fileName, mediaType, sizeBytes } = value;
  if (
    !isMessageAttachmentId(id) ||
    !isSafeMessageAttachmentFileName(fileName) ||
    !isMessageAttachmentMediaType(mediaType) ||
    typeof sizeBytes !== 'number' || !Number.isSafeInteger(sizeBytes) ||
    sizeBytes < 1 || sizeBytes > MAX_MESSAGE_ATTACHMENT_BYTES
  ) return null;
  return { id: id.toLowerCase(), fileName, mediaType, sizeBytes };
}

export function readMessageAttachmentUploadResponse(value: unknown): MessageAttachmentUploadResponse | null {
  if (!isRecord(value) || !hasExactKeys(value, ['attachment'])) return null;
  const attachment = readMessageAttachment(value.attachment);
  return attachment ? { attachment } : null;
}

export function isMessageAttachmentMediaType(value: unknown): value is MessageAttachmentMediaType {
  return value === 'application/octet-stream' ||
    SAFE_IMAGE_MEDIA_TYPES.some((mediaType) => mediaType === value);
}

export function isSafeMessageAttachmentFileName(value: unknown): value is string {
  return typeof value === 'string' &&
    value.length > 0 &&
    Array.from(value).length <= MAX_MESSAGE_ATTACHMENT_FILE_NAME_LENGTH &&
    value.trim().length > 0 &&
    value !== '.' && value !== '..' &&
    !/[\\/\u0000-\u001f\u007f-\u009f]/u.test(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}
