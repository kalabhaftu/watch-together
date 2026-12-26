import {
  readExternalQueueSource,
  type ExternalQueueSource,
} from './external-queue-source';

export type CreateRoomRequest = { name: string; initialSource?: ExternalQueueSource; temporary?: boolean };

export function readCreateRoomRequest(value: unknown, allowInsecureLocalhost = false): CreateRoomRequest | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (Object.keys(body).some((key) => !['name', 'initialSource', 'temporary'].includes(key)) || typeof body.name !== 'string' ||
    (body.temporary !== undefined && typeof body.temporary !== 'boolean')) return null;
  const name = body.name.trim();
  if (!name || Array.from(name).length > 80 || new TextEncoder().encode(name).byteLength > 320 ||
    /[\u0000-\u001f\u007f-\u009f]/u.test(name)) return null;
  const lifecycle = body.temporary === true ? { temporary: true } : {};
  if (body.initialSource === undefined) return { name, ...lifecycle };
  const initialSource = readExternalQueueSource(body.initialSource, allowInsecureLocalhost);
  return initialSource ? { name, initialSource, ...lifecycle } : null;
}
