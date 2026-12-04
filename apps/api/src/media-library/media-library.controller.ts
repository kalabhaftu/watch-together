import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { readCreateMediaUploadInput, isMediaSha256 } from '../../../../packages/contracts/media-library.js';
import { parseMediaRange } from './media-download-range.js';
import { MediaLibraryService } from './media-library.service.js';
import { MediaUploadCompletionService } from './media-upload-completion.service.js';
import { MediaUploadPartsService } from './media-upload-parts.service.js';
import { MediaUploadSessionsService } from './media-upload-sessions.service.js';
import type { Readable } from 'node:stream';

type MediaRequest = SessionRequest & {
  headers: SessionRequest['headers'] & {
    'content-type'?: string | string[];
    'content-length'?: string | string[];
    'x-part-sha256'?: string | string[];
    range?: string | string[];
    'if-range'?: string | string[];
  };
};

type MediaReply = {
  header(name: string, value: string | number): MediaReply;
  code(status: number): MediaReply;
  send(body?: unknown): unknown;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readId(value: string, label: string): string {
  if (!UUID_PATTERN.test(value)) throw new BadRequestException(`${label} is invalid.`);
  return value.toLowerCase();
}

function rejectQuery(value: unknown): void {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || Object.keys(value).length !== 0) {
    throw new BadRequestException('This media-library route does not accept query parameters.');
  }
}

function jsonContentType(request: MediaRequest): boolean {
  const value = request.headers['content-type'];
  if (typeof value !== 'string') return false;
  return value.split(';', 1)[0]?.trim().toLowerCase() === 'application/json';
}

function rejectEmptyBody(request: MediaRequest, body: unknown): void {
  if (body !== undefined && body !== null) throw new BadRequestException('This route does not accept a body.');
  if (request.headers['content-type'] !== undefined) throw new BadRequestException('This route does not accept a body.');
  const length = request.headers['content-length'];
  if (length !== undefined && length !== '0') throw new BadRequestException('This route does not accept a body.');
}

function readableBody(value: unknown): Readable {
  if (typeof value !== 'object' || value === null || !('pipe' in value) || typeof value.pipe !== 'function') {
    throw new BadRequestException('An octet-stream upload part is required.');
  }
  return value as Readable;
}

function encodeDispositionFilename(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
}

@Controller('media-library')
export class MediaLibraryController {
  constructor(
    private readonly auth: AuthService,
    private readonly library: MediaLibraryService,
    private readonly uploadSessions: MediaUploadSessionsService,
    private readonly uploadParts: MediaUploadPartsService,
    private readonly uploadCompletion: MediaUploadCompletionService,
  ) {}

  @Get()
  async list(@Query() query: unknown, @Req() request: MediaRequest) {
    rejectQuery(query);
    const user = await this.currentUser(request);
    return this.library.list(user.id);
  }

  @Post('uploads')
  @HttpCode(HttpStatus.OK)
  async createUpload(@Body() body: unknown, @Query() query: unknown, @Req() request: MediaRequest) {
    assertAllowedBrowserOrigin(request);
    rejectQuery(query);
    if (!jsonContentType(request)) throw new BadRequestException('A JSON upload description is required.');
    const input = readCreateMediaUploadInput(body);
    if (!input) throw new BadRequestException('Upload description is invalid.');
    const user = await this.currentUser(request);
    if (input.expectedAccountId && input.expectedAccountId !== user.id.toLowerCase()) {
      throw new BadRequestException('Expected account does not match the signed-in account.');
    }
    return this.uploadSessions.createUpload(user.id, input);
  }

  @Get('uploads')
  async listUploads(@Query() query: unknown, @Req() request: MediaRequest) {
    rejectQuery(query);
    const user = await this.currentUser(request);
    return this.uploadSessions.listUploads(user.id);
  }

  @Get('uploads/:id')
  async getUpload(@Param('id') rawId: string, @Query() query: unknown, @Req() request: MediaRequest) {
    rejectQuery(query);
    const user = await this.currentUser(request);
    return this.uploadSessions.getUpload(user.id, readId(rawId, 'Upload identifier'));
  }

  @Put('uploads/:id/parts/:partNumber')
  @HttpCode(HttpStatus.OK)
  async uploadPart(
    @Param('id') rawId: string,
    @Param('partNumber') rawPartNumber: string,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: MediaRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    rejectQuery(query);
    const contentType = request.headers['content-type'];
    if (contentType !== 'application/octet-stream') {
      throw new BadRequestException('Upload parts must use application/octet-stream.');
    }
    const checksum = request.headers['x-part-sha256'];
    if (!isMediaSha256(checksum)) throw new BadRequestException('Part checksum is invalid.');
    if (!/^\d{1,3}$/.test(rawPartNumber)) throw new BadRequestException('Part number is invalid.');
    const user = await this.currentUser(request);
    return this.uploadParts.uploadPart(
      user.id,
      readId(rawId, 'Upload identifier'),
      Number(rawPartNumber),
      checksum,
      readableBody(body),
    );
  }

  @Post('uploads/:id/complete')
  @HttpCode(HttpStatus.OK)
  async completeUpload(
    @Param('id') rawId: string,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: MediaRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    rejectQuery(query);
    rejectEmptyBody(request, body);
    const user = await this.currentUser(request);
    return this.uploadCompletion.completeUpload(user.id, readId(rawId, 'Upload identifier'));
  }

  @Delete('uploads/:id')
  @HttpCode(HttpStatus.OK)
  async cancelUpload(
    @Param('id') rawId: string,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: MediaRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    rejectQuery(query);
    rejectEmptyBody(request, body);
    const user = await this.currentUser(request);
    return this.uploadCompletion.cancelUpload(user.id, readId(rawId, 'Upload identifier'));
  }

  @Get(':id/content')
  async download(
    @Param('id') rawId: string,
    @Query() query: unknown,
    @Req() request: MediaRequest,
    @Res() response: MediaReply,
  ) {
    rejectQuery(query);
    const user = await this.currentUser(request);
    const assetId = readId(rawId, 'Media identifier');
    const item = await this.library.downloadInfo(user.id, assetId);
    const rawRange = request.headers.range;
    const etag = `"${item.item.sha256}"`;
    const lastModified = new Date(item.item.createdAt).toUTCString();
    const rawIfRange = request.headers['if-range'];
    const ifRangeMatches = rawIfRange === undefined ||
      (typeof rawIfRange === 'string' && (rawIfRange === etag || (
        Number.isFinite(Date.parse(rawIfRange)) &&
        Date.parse(rawIfRange) >= Math.floor(Date.parse(item.item.createdAt) / 1_000) * 1_000
      )));
    const selectedRange = ifRangeMatches ? rawRange : undefined;
    const range = typeof selectedRange === 'string' ? parseMediaRange(selectedRange, item.sizeBytes) :
      selectedRange === undefined ? parseMediaRange(undefined, item.sizeBytes) : { kind: 'invalid' as const };

    response
      .header('accept-ranges', 'bytes')
      .header('cache-control', 'private, no-store')
      .header('content-type', 'application/octet-stream')
      .header('content-disposition', `attachment; filename*=UTF-8''${encodeDispositionFilename(item.item.fileName)}`)
      .header('etag', etag)
      .header('last-modified', lastModified)
      .header('x-content-type-options', 'nosniff');

    if (range.kind === 'invalid') {
      response.header('content-range', `bytes */${item.sizeBytes}`);
      return response.code(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE).send();
    }

    const start = range.kind === 'partial' ? range.range.start : 0;
    const end = range.kind === 'partial' ? range.range.end : item.sizeBytes - 1;
    response.header('content-length', end - start + 1);
    if (range.kind === 'partial') {
      response
        .header('content-range', `bytes ${start}-${end}/${item.sizeBytes}`)
        .code(HttpStatus.PARTIAL_CONTENT);
    }
    return response.send(await this.library.openContent(
      user.id,
      assetId,
      range.kind === 'partial' ? range.range : undefined,
    ));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(
    @Param('id') rawId: string,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: MediaRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    rejectQuery(query);
    rejectEmptyBody(request, body);
    const user = await this.currentUser(request);
    return this.library.remove(user.id, readId(rawId, 'Media identifier'));
  }

  private async currentUser(request: MediaRequest) {
    return this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
  }
}
