import { BadRequestException, Body, Controller, Delete, Get, Param, Post, Query, Req, Res } from '@nestjs/common';
import { readSharedSubtitleInput } from '../../../../packages/contracts/subtitles.js';
import { AuthService } from '../auth/auth.service.js';
import { sessionFromCookieHeader } from '../auth/session-http.js';
import { readSubtitleRouteId as id, rejectSubtitleRouteQuery, requireSubtitleJson, requireSubtitleMutationOrigin, type SubtitleReply, type SubtitleRequest } from '../media-library/media-subtitle-http.js';
import { RoomQueueSubtitlesService } from './room-queue-subtitles.service.js';

@Controller('room-queue-subtitles')
export class RoomQueueSubtitlesController {
  constructor(private readonly auth: AuthService, private readonly subtitles: RoomQueueSubtitlesService) {}
  private user(request: SubtitleRequest) {
    return this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
  }
  @Get(':roomId/:itemId')
  async list(@Param('roomId') room: string, @Param('itemId') item: string, @Query() query: unknown, @Req() req: SubtitleRequest) {
    rejectSubtitleRouteQuery(query, 'room-media');
    return this.subtitles.list(id(room, 'Room'), id(item, 'Queue item'), (await this.user(req)).id);
  }
  @Post(':roomId/:itemId')
  async create(@Param('roomId') room: string, @Param('itemId') item: string, @Body() body: unknown, @Query() query: unknown, @Req() req: SubtitleRequest) {
    requireSubtitleMutationOrigin(req); requireSubtitleJson(req); rejectSubtitleRouteQuery(query, 'room-media');
    const input = readSharedSubtitleInput(body);
    if (!input) throw new BadRequestException('Invalid subtitle.');
    return this.subtitles.create(id(room, 'Room'), id(item, 'Queue item'), (await this.user(req)).id, input);
  }
  @Get(':roomId/:itemId/:trackId')
  async track(@Param('roomId') room: string, @Param('itemId') item: string, @Param('trackId') track: string, @Query() query: unknown, @Req() req: SubtitleRequest, @Res() res: SubtitleReply) {
    rejectSubtitleRouteQuery(query, 'room-media');
    const { content } = await this.subtitles.track(id(room, 'Room'), id(item, 'Queue item'), id(track, 'Subtitle'), (await this.user(req)).id);
    return res.header('cache-control', 'private, no-store').header('content-type', 'text/vtt; charset=utf-8')
      .header('vary', 'Cookie').header('x-content-type-options', 'nosniff').send(content);
  }
  @Delete(':roomId/:itemId/:trackId')
  async remove(@Param('roomId') room: string, @Param('itemId') item: string, @Param('trackId') track: string, @Query() query: unknown, @Req() req: SubtitleRequest) {
    requireSubtitleMutationOrigin(req); rejectSubtitleRouteQuery(query, 'room-media');
    return this.subtitles.remove(id(room, 'Room'), id(item, 'Queue item'), id(track, 'Subtitle'), (await this.user(req)).id);
  }
}
