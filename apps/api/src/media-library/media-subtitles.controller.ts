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
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { sessionFromCookieHeader } from '../auth/session-http.js';
import { readSharedSubtitleInput } from '../../../../packages/contracts/subtitles.js';
import {
  readSubtitleRouteId,
  rejectSubtitleRouteQuery,
  requireSubtitleJson,
  requireSubtitleMutationOrigin,
  type SubtitleRequest,
  type SubtitleReply,
} from './media-subtitle-http.js';
import { MediaSubtitlesService } from './media-subtitles.service.js';

@Controller('media-library')
export class MediaSubtitlesController {
  constructor(
    private readonly auth: AuthService,
    private readonly subtitles: MediaSubtitlesService,
  ) {}

  @Get(':assetId/subtitles')
  async list(
    @Param('assetId') rawAssetId: string,
    @Query() query: unknown,
    @Req() request: SubtitleRequest,
  ) {
    rejectSubtitleRouteQuery(query, 'media-library');
    const user = await this.currentUser(request);
    return this.subtitles.list(user.id, readSubtitleRouteId(rawAssetId, 'Media identifier'));
  }

  @Post(':assetId/subtitles')
  @HttpCode(HttpStatus.OK)
  async create(
    @Param('assetId') rawAssetId: string,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: SubtitleRequest,
  ) {
    requireSubtitleMutationOrigin(request);
    rejectSubtitleRouteQuery(query, 'media-library');
    requireSubtitleJson(request);
    const input = readSharedSubtitleInput(body);
    if (!input) throw new BadRequestException('Subtitle description is invalid.');
    const user = await this.currentUser(request);
    return this.subtitles.create(user.id, readSubtitleRouteId(rawAssetId, 'Media identifier'), input);
  }

  @Get(':assetId/subtitles/:subtitleId')
  async content(
    @Param('assetId') rawAssetId: string,
    @Param('subtitleId') rawSubtitleId: string,
    @Query() query: unknown,
    @Req() request: SubtitleRequest,
    @Res() reply: SubtitleReply,
  ) {
    rejectSubtitleRouteQuery(query, 'media-library');
    const user = await this.currentUser(request);
    const content = await this.subtitles.content(
      user.id, readSubtitleRouteId(rawAssetId, 'Media identifier'), readSubtitleRouteId(rawSubtitleId, 'Subtitle identifier'),
    );
    return reply.header('cache-control', 'private, no-store').header('vary', 'Cookie')
      .header('content-type', 'text/vtt; charset=utf-8').header('x-content-type-options', 'nosniff').send(content);
  }

  @Delete(':assetId/subtitles/:subtitleId')
  @HttpCode(HttpStatus.OK)
  async remove(
    @Param('assetId') rawAssetId: string,
    @Param('subtitleId') rawSubtitleId: string,
    @Query() query: unknown,
    @Req() request: SubtitleRequest,
  ) {
    requireSubtitleMutationOrigin(request);
    rejectSubtitleRouteQuery(query, 'media-library');
    const user = await this.currentUser(request);
    return this.subtitles.remove(
      user.id,
      readSubtitleRouteId(rawAssetId, 'Media identifier'),
      readSubtitleRouteId(rawSubtitleId, 'Subtitle identifier'),
    );
  }

  private currentUser(request: SubtitleRequest) {
    return this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
  }
}
