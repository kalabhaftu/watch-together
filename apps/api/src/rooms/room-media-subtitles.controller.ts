import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { sessionFromCookieHeader } from '../auth/session-http.js';
import {
  readSubtitleRouteId,
  rejectSubtitleRouteQuery,
  type SubtitleReply,
  type SubtitleRequest,
} from '../media-library/media-subtitle-http.js';
import { RoomMediaSubtitlesService } from './room-media-subtitles.service.js';

@Controller('room-media')
export class RoomMediaSubtitlesController {
  constructor(
    private readonly auth: AuthService,
    private readonly subtitles: RoomMediaSubtitlesService,
  ) {}

  @Get(':roomId/:assetId/subtitles')
  async list(
    @Param('roomId') rawRoomId: string,
    @Param('assetId') rawAssetId: string,
    @Query() query: unknown,
    @Req() request: SubtitleRequest,
  ) {
    rejectSubtitleRouteQuery(query, 'room-media');
    const user = await this.currentUser(request);
    return this.subtitles.list(
      readSubtitleRouteId(rawRoomId, 'Room identifier'),
      user.id,
      readSubtitleRouteId(rawAssetId, 'Media identifier'),
    );
  }

  @Get(':roomId/:assetId/subtitles/:subtitleId')
  async track(
    @Param('roomId') rawRoomId: string,
    @Param('assetId') rawAssetId: string,
    @Param('subtitleId') rawSubtitleId: string,
    @Query() query: unknown,
    @Req() request: SubtitleRequest,
    @Res() response: SubtitleReply,
  ) {
    rejectSubtitleRouteQuery(query, 'room-media');
    const user = await this.currentUser(request);
    const roomId = readSubtitleRouteId(rawRoomId, 'Room identifier');
    const assetId = readSubtitleRouteId(rawAssetId, 'Media identifier');
    const subtitleId = readSubtitleRouteId(rawSubtitleId, 'Subtitle identifier');
    const { content } = await this.subtitles.track(roomId, user.id, assetId, subtitleId);
    const sizeBytes = Buffer.byteLength(content, 'utf8');
    if (!content.startsWith('WEBVTT\n\n') && !/^WEBVTT[ \t][^\n]*\n\n/.test(content)) {
      throw new BadRequestException('Room subtitle content is invalid.');
    }
    return response
      .header('cache-control', 'private, no-store')
      .header('content-type', 'text/vtt; charset=utf-8')
      .header('content-length', sizeBytes)
      .header('vary', 'Cookie')
      .header('x-content-type-options', 'nosniff')
      .send(content);
  }

  private currentUser(request: SubtitleRequest) {
    return this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
  }
}
