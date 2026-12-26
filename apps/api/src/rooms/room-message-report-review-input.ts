import { BadRequestException } from '@nestjs/common';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function reportId(value: string): string {
  if (!UUID.test(value)) throw new BadRequestException('Report identifier is invalid.');
  return value.toLowerCase();
}

export function reportReviewPageInput(value: unknown): { limit: number; cursor: string | null } {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new BadRequestException('Invalid report query.');
  const query = value as Record<string, unknown>;
  if (Object.keys(query).some((key) => key !== 'limit' && key !== 'cursor')) throw new BadRequestException('Invalid report query.');
  const limit = query.limit === undefined ? 25 : typeof query.limit === 'string' && /^\d{1,2}$/.test(query.limit) ? Number(query.limit) : 0;
  if (limit < 1 || limit > 50 || (query.cursor !== undefined && (typeof query.cursor !== 'string' || !UUID.test(query.cursor)))) {
    throw new BadRequestException('Invalid report query.');
  }
  return { limit, cursor: typeof query.cursor === 'string' ? query.cursor.toLowerCase() : null };
}
