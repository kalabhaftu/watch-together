import { BadRequestException } from '@nestjs/common';

export type RoomActivityPageInput = { limit: number; before?: string };

export function roomActivityPageInput(value: unknown): RoomActivityPageInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('Activity pagination parameters are invalid.');
  }
  const query = value as Record<string, unknown>;
  if (Object.keys(query).some((key) => key !== 'limit' && key !== 'before')) {
    throw new BadRequestException('Activity pagination parameters are invalid.');
  }

  let limit = 30;
  if (query.limit !== undefined) {
    if (typeof query.limit !== 'string' || !/^[1-9][0-9]*$/.test(query.limit)) {
      throw new BadRequestException('limit must be an integer from 1 to 50.');
    }
    limit = Number(query.limit);
    if (limit > 50) throw new BadRequestException('limit must be an integer from 1 to 50.');
  }
  if (query.before !== undefined && (typeof query.before !== 'string' || query.before.length > 256)) {
    throw new BadRequestException('Activity cursor is invalid.');
  }
  return { limit, before: query.before as string | undefined };
}
