import { BadRequestException } from '@nestjs/common';
import { parseMediaSourceInput } from './media-source.js';

export type RecordWatchHistoryInput = {
  expectedAccountId: string;
  sourceUrl: string;
  title?: string;
  positionMs: number;
  durationMs: number;
};

const MAX_TIME_MS = 7 * 24 * 60 * 60 * 1_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_FIELDS = new Set(['expectedAccountId', 'sourceUrl', 'title', 'positionMs', 'durationMs']);

function asObject(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('A JSON object is required.');
  }
  return value as Record<string, unknown>;
}

function timeValue(body: Record<string, unknown>, field: 'positionMs' | 'durationMs'): number {
  const value = body[field];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > MAX_TIME_MS) {
    throw new BadRequestException(`${field} must be an integer between 0 and 7 days.`);
  }
  return value;
}

export function parseRecordWatchHistoryInput(value: unknown): RecordWatchHistoryInput {
  const body = asObject(value);
  if (
    !Object.hasOwn(body, 'expectedAccountId') ||
    !Object.hasOwn(body, 'sourceUrl') ||
    !Object.hasOwn(body, 'positionMs') ||
    !Object.hasOwn(body, 'durationMs') ||
    Object.keys(body).some((field) => !ALLOWED_FIELDS.has(field))
  ) {
    throw new BadRequestException('Provide a media URL, position, and duration; title is optional.');
  }

  if (typeof body.expectedAccountId !== 'string' || !UUID_PATTERN.test(body.expectedAccountId)) {
    throw new BadRequestException('expectedAccountId must be a valid account identifier.');
  }

  const source = parseMediaSourceInput({
    sourceUrl: body.sourceUrl,
    ...(Object.hasOwn(body, 'title') ? { title: body.title } : {}),
  });
  return {
    expectedAccountId: body.expectedAccountId.toLowerCase(),
    ...source,
    positionMs: timeValue(body, 'positionMs'),
    durationMs: timeValue(body, 'durationMs'),
  };
}
