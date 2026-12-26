export type RoomSlugResponse = { slug: string | null };
export type RoomSlugUpdate = { slug: string | null };
export type RoomSlugResolution = { roomId: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SLUG = /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;

export function normalizeRoomSlug(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const slug = value.trim();
  return slug.length >= 3 && slug.length <= 48 && SLUG.test(slug) ? slug.toLowerCase() : null;
}

export function readRoomSlugUpdate(value: unknown): RoomSlugUpdate | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).length !== 1 || !Object.hasOwn(input, 'slug')) return null;
  if (input.slug === null) return { slug: null };
  const slug = normalizeRoomSlug(input.slug);
  return slug ? { slug } : null;
}

export function readRoomSlugResponse(value: unknown): RoomSlugResponse | null {
  return readRoomSlugUpdate(value);
}

export function readRoomSlugResolution(value: unknown): RoomSlugResolution | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  return Object.keys(input).length === 1 && typeof input.roomId === 'string' && UUID.test(input.roomId)
    ? { roomId: input.roomId.toLowerCase() } : null;
}
