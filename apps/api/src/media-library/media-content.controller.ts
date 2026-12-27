import {
  BadRequestException,
  Controller,
  Get,
  HttpStatus,
  NotFoundException,
  Param,
  Query,
  Req,
  Res,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { browserPlaybackMediaType } from '../../../../packages/contracts/media-library.js';
import { MEDIA_RENDITION_PROFILES, type MediaRenditionProfile } from '../../../../packages/contracts/media-processing.js';
import { AuthService } from '../auth/auth.service.js';
import { sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { parseMediaRange } from './media-download-range.js';
import { MediaLibraryService } from './media-library.service.js';
import { buildHlsMasterPlaylist, hlsContentType, validateHlsVariantPlaylist } from './hls-playlist.js';
import { isHlsPlaylist, parseHlsFileName } from './hls-file-policy.js';

type MediaRequest = SessionRequest & {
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

type ContentDisposition = 'attachment' | 'inline';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readId(value: string): string {
  if (!UUID_PATTERN.test(value)) throw new BadRequestException('Media identifier is invalid.');
  return value.toLowerCase();
}

function readProfile(value: string): MediaRenditionProfile {
  if (!MEDIA_RENDITION_PROFILES.includes(value as MediaRenditionProfile)) {
    throw new BadRequestException('HLS rendition profile is invalid.');
  }
  return value as MediaRenditionProfile;
}

function rejectQuery(value: unknown): void {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || Object.keys(value).length !== 0) {
    throw new BadRequestException('This media-library route does not accept query parameters.');
  }
}

function encodeDispositionFilename(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
}

@Controller('media-library')
export class MediaContentController {
  constructor(
    private readonly auth: AuthService,
    private readonly library: MediaLibraryService,
  ) {}

  @Get(':id/content')
  async download(
    @Param('id') rawId: string,
    @Query() query: unknown,
    @Req() request: MediaRequest,
    @Res() response: MediaReply,
  ) {
    rejectQuery(query);
    const user = await this.currentUser(request);
    const assetId = readId(rawId);
    const item = await this.library.downloadInfo(user.id, assetId);
    return this.stream(request, response, user.id, assetId, item, 'application/octet-stream', 'attachment');
  }

  @Get(':id/playback')
  async playback(
    @Param('id') rawId: string,
    @Query() query: unknown,
    @Req() request: MediaRequest,
    @Res() response: MediaReply,
  ) {
    rejectQuery(query);
    const user = await this.currentUser(request);
    const assetId = readId(rawId);
    const item = await this.library.downloadInfo(user.id, assetId);
    const contentType = browserPlaybackMediaType(item.item.fileName);
    if (!contentType) {
      throw new UnsupportedMediaTypeException('Only MP4 and WebM media can be played in the browser.');
    }
    return this.stream(request, response, user.id, assetId, item, contentType, 'inline');
  }

  @Get(':id/thumbnail')
  async thumbnail(
    @Param('id') rawId: string,
    @Query() query: unknown,
    @Req() request: MediaRequest,
    @Res() response: MediaReply,
  ) {
    rejectQuery(query);
    const user = await this.currentUser(request);
    const file = await this.library.openThumbnail(user.id, readId(rawId));
    return response
      .header('cache-control', 'private, no-store')
      .header('content-type', 'image/jpeg')
      .header('content-disposition', 'inline')
      .header('content-length', file.sizeBytes)
      .header('vary', 'Cookie')
      .header('x-content-type-options', 'nosniff')
      .send(file.stream);
  }

  @Get(':id/hls/master.m3u8')
  async hlsMaster(
    @Param('id') rawId: string,
    @Query() query: unknown,
    @Req() request: MediaRequest,
    @Res() response: MediaReply,
  ) {
    rejectQuery(query);
    const user = await this.currentUser(request);
    const renditions = await this.library.hlsRenditions(user.id, readId(rawId));
    const body = buildHlsMasterPlaylist(renditions);
    return response
      .header('cache-control', 'private, no-store')
      .header('content-type', hlsContentType('master.m3u8'))
      .header('content-disposition', 'inline')
      .header('content-length', Buffer.byteLength(body))
      .header('vary', 'Cookie')
      .header('x-content-type-options', 'nosniff')
      .send(body);
  }

  @Get(':id/hls/:profile/:file')
  async hlsFile(
    @Param('id') rawId: string,
    @Param('profile') rawProfile: string,
    @Param('file') fileName: string,
    @Query() query: unknown,
    @Req() request: MediaRequest,
    @Res() response: MediaReply,
  ) {
    rejectQuery(query);
    const fileKind = parseHlsFileName(fileName);
    if (!fileKind) throw new BadRequestException('HLS file identifier is invalid.');
    const user = await this.currentUser(request);
    const assetId = readId(rawId);
    const profile = readProfile(rawProfile);
    if (isHlsPlaylist(fileKind)) {
      const renditions = await this.library.hlsRenditions(user.id, assetId);
      const rendition = renditions.find((candidate) => candidate.profile === profile);
      if (!rendition) throw new NotFoundException('HLS rendition is not available.');
      const track = 'trackId' in fileKind ? rendition.audioTracks?.find((item) => item.id === fileKind.trackId) : undefined;
      if ('trackId' in fileKind && !track) throw new NotFoundException('HLS audio track is not available.');
      const source = await this.library.readHlsVariantPlaylist(user.id, assetId, profile, fileName);
      const body = validateHlsVariantPlaylist(source, track?.segmentCount ?? rendition.segmentCount, track?.id);
      return response
        .header('cache-control', 'private, no-store')
        .header('content-type', hlsContentType(fileName))
        .header('content-disposition', 'inline')
        .header('content-length', Buffer.byteLength(body))
        .header('vary', 'Cookie')
        .header('x-content-type-options', 'nosniff')
        .send(body);
    }
    const file = await this.library.openHlsFile(user.id, assetId, profile, fileName);
    return response
      .header('cache-control', 'private, no-store')
      .header('content-type', hlsContentType(fileName))
      .header('content-disposition', 'inline')
      .header('content-length', file.sizeBytes)
      .header('vary', 'Cookie')
      .header('x-content-type-options', 'nosniff')
      .send(file.stream);
  }

  private async stream(
    request: MediaRequest,
    response: MediaReply,
    userId: string,
    assetId: string,
    item: Awaited<ReturnType<MediaLibraryService['downloadInfo']>>,
    contentType: string,
    disposition: ContentDisposition,
  ) {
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
      .header('content-type', contentType)
      .header('etag', etag)
      .header('last-modified', lastModified)
      .header('x-content-type-options', 'nosniff');
    if (disposition === 'attachment') {
      response.header('content-disposition', `attachment; filename*=UTF-8''${encodeDispositionFilename(item.item.fileName)}`);
    } else {
      response.header('content-disposition', 'inline');
    }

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
      userId,
      assetId,
      range.kind === 'partial' ? range.range : undefined,
    ));
  }

  private async currentUser(request: MediaRequest) {
    return this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
  }
}
