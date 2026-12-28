import {
  MAX_MESSAGE_ATTACHMENT_BYTES,
  MAX_MESSAGE_ATTACHMENT_FILE_NAME_LENGTH,
} from '../../../../packages/contracts/message-attachments.js';
import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';

const binary: ApiSchema = { type: 'string', format: 'binary' };
const attachment: ApiSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'fileName', 'mediaType', 'sizeBytes'],
  properties: {
    id: { type: 'string', format: 'uuid' },
    fileName: { type: 'string', minLength: 1, maxLength: MAX_MESSAGE_ATTACHMENT_FILE_NAME_LENGTH },
    mediaType: { type: 'string', enum: ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/octet-stream'] },
    sizeBytes: { type: 'integer', minimum: 1, maximum: MAX_MESSAGE_ATTACHMENT_BYTES },
  },
};

const upload: OperationContract = {
  body: binary,
  bodyMediaType: 'application/octet-stream',
  headers: [
    { name: 'Content-Length', required: true, schema: { type: 'integer', minimum: 1, maximum: MAX_MESSAGE_ATTACHMENT_BYTES } },
    {
      name: 'X-File-Name', required: true,
      schema: { type: 'string', minLength: 1, maxLength: MAX_MESSAGE_ATTACHMENT_FILE_NAME_LENGTH * 12 },
      description: 'Percent-encoded file name. Path separators and control characters are rejected after decoding.',
    },
  ],
  response: {
    type: 'object', additionalProperties: false, required: ['attachment'], properties: { attachment },
  },
  description: 'Uploads a private attachment for the specified destination. Send a fixed-length, unencoded body; chunked uploads are rejected.',
};

export const messageAttachmentContracts: Record<string, OperationContract> = {
  'MessageAttachmentsController.uploadRoom': upload,
  'MessageAttachmentsController.uploadConversation': upload,
  'MessageAttachmentsController.read': {
    noBody: true,
    response: binary,
    responseMediaType: ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/octet-stream'],
    description: 'Streams an attachment only to an authorized viewer. Images may be returned inline; other files are downloads. Responses are private and not cached.',
  },
  'MessageAttachmentsController.discard': {
    noBody: true,
    description: 'Discards an unattached upload owned by the caller. Returns 204 with no body.',
  },
};
