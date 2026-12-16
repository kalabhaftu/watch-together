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
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { MediaProcessingService } from './media-processing.service.js';

type ProcessingRequest = SessionRequest & {
  headers: SessionRequest['headers'] & { 'content-type'?: string; 'content-length'?: string };
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readAssetId(value: string): string {
  if (!UUID_PATTERN.test(value)) throw new BadRequestException('Media identifier is invalid.');
  return value.toLowerCase();
}

function rejectQuery(value: unknown): void {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || Object.keys(value).length !== 0) {
    throw new BadRequestException('This media-processing route does not accept query parameters.');
  }
}

function rejectBody(request: ProcessingRequest, body: unknown): void {
  if (body !== undefined && body !== null) throw new BadRequestException('This route does not accept a body.');
  if (request.headers['content-type'] !== undefined ||
    (request.headers['content-length'] !== undefined && request.headers['content-length'] !== '0')) {
    throw new BadRequestException('This route does not accept a body.');
  }
}

@Controller('media-library')
export class MediaProcessingController {
  constructor(
    private readonly auth: AuthService,
    private readonly processing: MediaProcessingService,
  ) {}

  @Get(':assetId/processing')
  async get(@Param('assetId') rawAssetId: string, @Query() query: unknown, @Req() request: ProcessingRequest) {
    rejectQuery(query);
    const user = await this.currentUser(request);
    return this.processing.get(user.id, readAssetId(rawAssetId));
  }

  @Post(':assetId/processing/retry')
  @HttpCode(HttpStatus.OK)
  async retry(
    @Param('assetId') rawAssetId: string,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: ProcessingRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    rejectQuery(query);
    rejectBody(request, body);
    const user = await this.currentUser(request);
    return this.processing.retry(user.id, readAssetId(rawAssetId));
  }

  @Delete(':assetId/processing')
  @HttpCode(HttpStatus.OK)
  async cancel(
    @Param('assetId') rawAssetId: string,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: ProcessingRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    rejectQuery(query);
    rejectBody(request, body);
    const user = await this.currentUser(request);
    return this.processing.cancel(user.id, readAssetId(rawAssetId));
  }

  private async currentUser(request: ProcessingRequest) {
    return this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
  }
}
