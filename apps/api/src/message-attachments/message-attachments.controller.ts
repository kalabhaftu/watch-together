import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  PayloadTooLargeException,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Readable } from 'node:stream';
import {
  MAX_MESSAGE_ATTACHMENT_BYTES,
  MAX_MESSAGE_ATTACHMENT_FILE_NAME_LENGTH,
  isMessageAttachmentId,
  isMessageAttachmentMediaType,
  isSafeMessageAttachmentFileName,
} from '../../../../packages/contracts/message-attachments.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { MessageAttachmentReadService } from './message-attachment-read.service.js';
import { MessageAttachmentUploadService } from './message-attachment-upload.service.js';

type AttachmentRequest = SessionRequest & {
  headers: SessionRequest['headers'] & {
    'content-type'?: string | string[];
    'content-length'?: string | string[];
    'content-encoding'?: string | string[];
    'transfer-encoding'?: string | string[];
    'x-file-name'?: string | string[];
  };
};

type AttachmentReply = {
  header(name: string, value: string | number): AttachmentReply;
  code(status: number): AttachmentReply;
  send(body?: unknown): unknown;
};

function readId(value: string): string {
  if (!isMessageAttachmentId(value)) throw new BadRequestException('Message attachment identifier is invalid.');
  return value.toLowerCase();
}

function readSingleHeader(value: string | string[] | undefined, label: string): string {
  if (typeof value !== 'string' || value.length === 0) throw new BadRequestException(`${label} is required.`);
  return value;
}

function uploadSize(request: AttachmentRequest): number {
  if (request.headers['content-encoding'] !== undefined || request.headers['transfer-encoding'] !== undefined) {
    throw new BadRequestException('Encoded and chunked attachment uploads are not supported.');
  }
  const rawSize = readSingleHeader(request.headers['content-length'], 'Content-Length');
  if (!/^[1-9]\d*$/.test(rawSize)) throw new BadRequestException('Content-Length is invalid.');
  const size = Number(rawSize);
  if (!Number.isSafeInteger(size)) throw new BadRequestException('Content-Length is invalid.');
  if (size > MAX_MESSAGE_ATTACHMENT_BYTES) {
    throw new PayloadTooLargeException('Each message attachment must be 4 MiB or smaller.');
  }
  return size;
}

function uploadFileName(request: AttachmentRequest): string {
  const encoded = readSingleHeader(request.headers['x-file-name'], 'X-File-Name');
  if (encoded.length > MAX_MESSAGE_ATTACHMENT_FILE_NAME_LENGTH * 12) {
    throw new BadRequestException('The attachment file name is invalid.');
  }
  let fileName: string;
  try {
    fileName = decodeURIComponent(encoded);
  } catch {
    throw new BadRequestException('The attachment file name is invalid.');
  }
  if (!isSafeMessageAttachmentFileName(fileName)) throw new BadRequestException('The attachment file name is invalid.');
  return fileName;
}

function readableBody(value: unknown): Readable {
  if (typeof value !== 'object' || value === null || !('pipe' in value) || typeof value.pipe !== 'function') {
    throw new BadRequestException('An octet-stream attachment body is required.');
  }
  return value as Readable;
}

function rejectQuery(value: unknown): void {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || Object.keys(value).length !== 0) {
    throw new BadRequestException('Message attachment routes do not accept query parameters.');
  }
}

function rejectBody(request: AttachmentRequest, body: unknown): void {
  const length = request.headers['content-length'];
  if (body !== undefined && body !== null || request.headers['content-type'] !== undefined ||
    (length !== undefined && length !== '0')) {
    throw new BadRequestException('This message attachment route does not accept a body.');
  }
}

function encodeDispositionFilename(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

@Controller('message-attachments')
export class MessageAttachmentsController {
  constructor(
    private readonly auth: AuthService,
    private readonly uploads: MessageAttachmentUploadService,
    private readonly reads: MessageAttachmentReadService,
  ) {}

  @Post('rooms/:roomId')
  @HttpCode(HttpStatus.CREATED)
  async uploadRoom(
    @Param('roomId') rawRoomId: string,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: AttachmentRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    rejectQuery(query);
    if (readSingleHeader(request.headers['content-type'], 'Content-Type').toLowerCase() !== 'application/octet-stream') {
      throw new BadRequestException('Message attachments must use application/octet-stream.');
    }
    const user = await this.currentUser(request);
    const attachment = await this.uploads.uploadRoom(
      user.id,
      readId(rawRoomId),
      uploadFileName(request),
      uploadSize(request),
      readableBody(body),
    );
    return { attachment };
  }

  @Post('conversations/:conversationId')
  @HttpCode(HttpStatus.CREATED)
  async uploadConversation(
    @Param('conversationId') rawConversationId: string,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: AttachmentRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    rejectQuery(query);
    if (readSingleHeader(request.headers['content-type'], 'Content-Type').toLowerCase() !== 'application/octet-stream') {
      throw new BadRequestException('Message attachments must use application/octet-stream.');
    }
    const user = await this.currentUser(request);
    const attachment = await this.uploads.uploadConversation(
      user.id,
      readId(rawConversationId),
      uploadFileName(request),
      uploadSize(request),
      readableBody(body),
    );
    return { attachment };
  }

  @Get(':id')
  async read(
    @Param('id') rawId: string,
    @Query() query: unknown,
    @Req() request: AttachmentRequest,
    @Res() response: AttachmentReply,
  ) {
    rejectQuery(query);
    const user = await this.currentUser(request);
    const attachment = await this.reads.openForUser(user.id, readId(rawId));
    const inline = isMessageAttachmentMediaType(attachment.mediaType) && attachment.mediaType !== 'application/octet-stream';
    response
      .header('cache-control', 'private, no-store')
      .header('content-length', attachment.sizeBytes)
      .header('content-type', inline ? attachment.mediaType : 'application/octet-stream')
      .header('content-disposition', inline
        ? 'inline'
        : `attachment; filename*=UTF-8''${encodeDispositionFilename(attachment.fileName)}`)
      .header('vary', 'Cookie')
      .header('x-content-type-options', 'nosniff');
    return response.code(HttpStatus.OK).send(attachment.stream);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async discard(
    @Param('id') rawId: string,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: AttachmentRequest,
  ): Promise<void> {
    assertAllowedBrowserOrigin(request);
    rejectQuery(query);
    rejectBody(request, body);
    const user = await this.currentUser(request);
    await this.uploads.discardPending(user.id, readId(rawId));
  }

  private async currentUser(request: AttachmentRequest) {
    return this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
  }
}
