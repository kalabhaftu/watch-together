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
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Readable } from 'node:stream';
import { MAX_PROFILE_PHOTO_BYTES, PROFILE_PHOTO_CONTENT_TYPE } from '../../../../packages/contracts/profile-photos.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { ProfilePhotoPngError } from './profile-photo-png.js';
import { ProfilePhotoTooLargeError } from './profile-photo-storage.service.js';
import { ProfilePhotosService } from './profile-photos.service.js';

type ProfilePhotoRequest = SessionRequest & {
  headers: SessionRequest['headers'] & {
    'content-type'?: string | string[];
    'content-length'?: string | string[];
  };
};

type ProfilePhotoReply = {
  header(name: string, value: string | number): ProfilePhotoReply;
  send(body?: unknown): unknown;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readUserId(value: string): string {
  if (!UUID_PATTERN.test(value)) throw new BadRequestException('User identifier is invalid.');
  return value.toLowerCase();
}

function rejectQuery(value: unknown): void {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || Object.keys(value).length !== 0) {
    throw new BadRequestException('This profile-photo route does not accept query parameters.');
  }
}

function uploadContentLength(request: ProfilePhotoRequest): void {
  const value = request.headers['content-length'];
  if (value === undefined) return;
  if (typeof value !== 'string' || !/^\d{1,9}$/.test(value)) {
    throw new BadRequestException('Upload content length is invalid.');
  }
  if (Number(value) > MAX_PROFILE_PHOTO_BYTES) throw new PayloadTooLargeException('Profile photos must be 512 KiB or smaller.');
}

function rejectBody(request: ProfilePhotoRequest, body: unknown): void {
  if (body !== undefined && body !== null) throw new BadRequestException('This route does not accept a body.');
  if (request.headers['content-type'] !== undefined) throw new BadRequestException('This route does not accept a body.');
  const length = request.headers['content-length'];
  if (length !== undefined && length !== '0') throw new BadRequestException('This route does not accept a body.');
}

function readableBody(value: unknown): Readable {
  if (typeof value !== 'object' || value === null || !('pipe' in value) || typeof value.pipe !== 'function') {
    throw new BadRequestException('A streamed PNG upload is required.');
  }
  return value as Readable;
}

@Controller('profile-photos')
export class ProfilePhotosController {
  constructor(
    private readonly auth: AuthService,
    private readonly photos: ProfilePhotosService,
  ) {}

  @Put('me')
  @HttpCode(HttpStatus.OK)
  async save(
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: ProfilePhotoRequest,
  ): Promise<{ saved: true }> {
    assertAllowedBrowserOrigin(request);
    rejectQuery(query);
    if (request.headers['content-type'] !== 'application/octet-stream') {
      throw new BadRequestException('Profile photos must use application/octet-stream.');
    }
    uploadContentLength(request);
    const user = await this.currentUser(request);
    try {
      return await this.photos.save(user.id, readableBody(body));
    } catch (error) {
      if (error instanceof ProfilePhotoTooLargeError) {
        throw new PayloadTooLargeException('Profile photos must be 512 KiB or smaller.');
      }
      if (error instanceof ProfilePhotoPngError) {
        throw new BadRequestException('A valid static PNG no larger than 512 by 512 pixels is required.');
      }
      throw error;
    }
  }

  @Delete('me')
  @HttpCode(HttpStatus.OK)
  async remove(
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: ProfilePhotoRequest,
  ): Promise<{ removed: true }> {
    assertAllowedBrowserOrigin(request);
    rejectQuery(query);
    rejectBody(request, body);
    const user = await this.currentUser(request);
    return this.photos.remove(user.id);
  }

  @Get(':userId/availability')
  async availability(
    @Param('userId') rawUserId: string,
    @Query() query: unknown,
    @Req() request: ProfilePhotoRequest,
  ): Promise<{ available: boolean }> {
    rejectQuery(query);
    const viewer = await this.currentUser(request);
    return this.photos.availabilityForViewer(viewer.id, readUserId(rawUserId));
  }

  @Get(':userId')
  async get(
    @Param('userId') rawUserId: string,
    @Query() query: unknown,
    @Req() request: ProfilePhotoRequest,
    @Res() response: ProfilePhotoReply,
  ) {
    rejectQuery(query);
    const viewer = await this.currentUser(request);
    const photo = await this.photos.openForViewer(viewer.id, readUserId(rawUserId));
    response
      .header('cache-control', 'private, no-store')
      .header('content-type', PROFILE_PHOTO_CONTENT_TYPE)
      .header('content-length', photo.sizeBytes)
      .header('etag', `"${photo.sha256}"`)
      .header('x-content-type-options', 'nosniff');
    return response.send(photo.body);
  }

  private async currentUser(request: ProfilePhotoRequest) {
    return this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
  }
}
