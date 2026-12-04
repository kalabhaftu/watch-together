import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { assertAllowedBrowserOrigin, type SessionRequest } from '../auth/session-http.js';

export type SubtitleRequest = SessionRequest & {
  headers: SessionRequest['headers'] & {
    'content-type'?: string | string[];
  };
};

export type SubtitleReply = {
  header(name: string, value: string | number): SubtitleReply;
  code(status: number): SubtitleReply;
  send(body?: unknown): unknown;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readSubtitleRouteId(value: string, label: string): string {
  if (!UUID_PATTERN.test(value)) throw new BadRequestException(`${label} is invalid.`);
  return value.toLowerCase();
}

export function rejectSubtitleRouteQuery(value: unknown, route: 'media-library' | 'room-media'): void {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || Object.keys(value).length !== 0) {
    throw new BadRequestException(`This ${route} subtitle route does not accept query parameters.`);
  }
}

export function requireSubtitleJson(request: SubtitleRequest): void {
  const value = request.headers['content-type'];
  if (typeof value !== 'string' || value.split(';', 1)[0]?.trim().toLowerCase() !== 'application/json') {
    throw new BadRequestException('A JSON subtitle description is required.');
  }
}

export function requireSubtitleMutationOrigin(request: SubtitleRequest): void {
  const origin = request.headers.origin;
  if (typeof origin !== 'string' || origin.trim().length === 0) {
    throw new ForbiddenException('A browser Origin is required for subtitle changes.');
  }
  assertAllowedBrowserOrigin(request);
}
