import {
  BadRequestException,
  Controller,
  Get,
  HttpStatus,
  Param,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { parseMediaRange } from '../media-library/media-download-range.js';
import { RoomMediaPlaybackService } from './room-media-playback.service.js';

type RoomMediaRequest = SessionRequest & {
  headers: SessionRequest['headers'] & {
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

function readId(value: string): string {
  if (!UUID_PATTERN.test(value)) throw new BadRequestException('Room media identifier is invalid.');
  return value.toLowerCase();
}

function rejectQuery(value: unknown): void {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || Object.keys(value).length !== 0) {
    throw new BadRequestException('This room-media route does not accept query parameters.');
  }
}

@Controller('room-media')
export class RoomMediaPlaybackController {
  constructor(
    private readonly auth: AuthService,
    private readonly media: RoomMediaPlaybackService,
  ) {}

  @Get(':roomId/:assetId/playback')
  async playback(
    @Param('roomId') rawRoomId: string,
    @Param('assetId') rawAssetId: string,
    @Query() query: unknown,
    @Req() request: RoomMediaRequest,
    @Res() response: MediaReply,
  ) {
    rejectQuery(query);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const roomId = readId(rawRoomId);
    const assetId = readId(rawAssetId);
    const item = await this.media.playbackInfo(roomId, user.id, assetId);

    const etag = `"${item.sha256}"`;
    const lastModified = new Date(item.createdAt).toUTCString();
    const rawIfRange = request.headers['if-range'];
    const ifRangeMatches = rawIfRange === undefined ||
      (typeof rawIfRange === 'string' && (rawIfRange === etag || (
        Number.isFinite(Date.parse(rawIfRange)) &&
        Date.parse(rawIfRange) >= Math.floor(Date.parse(item.createdAt.toISOString()) / 1_000) * 1_000
      )));
    const rawRange = ifRangeMatches ? request.headers.range : undefined;
    const range = typeof rawRange === 'string' ? parseMediaRange(rawRange, item.sizeBytes) :
      rawRange === undefined ? parseMediaRange(undefined, item.sizeBytes) : { kind: 'invalid' as const };

    response
      .header('accept-ranges', 'bytes')
      .header('cache-control', 'private, no-store')
      .header('content-type', item.contentType)
      .header('content-disposition', 'inline')
      .header('etag', etag)
      .header('last-modified', lastModified)
      .header('vary', 'Cookie')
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
    return response.send(await this.media.openContent(
      item.ownerId,
      item.assetId,
      range.kind === 'partial' ? range.range : undefined,
    ));
  }
}
