import { dateField, ID_PATTERN, isRecord, stringField, type ProxyValidationResult } from './room-proxy-utils';
import { isRoomInviteToken } from '../../../../../../packages/contracts/room-invite-token';

export function parseInviteBody(value: Record<string, unknown>): ProxyValidationResult<{
  expiresInMinutes?: number;
  maxUses?: number;
  allowGuests?: boolean;
}> {
  const expiresInMinutes = value.expiresInMinutes;
  const maxUses = value.maxUses;
  if (
    (expiresInMinutes !== undefined &&
      (typeof expiresInMinutes !== 'number' ||
        !Number.isSafeInteger(expiresInMinutes) ||
        expiresInMinutes < 5 ||
        expiresInMinutes > 10_080)) ||
    (value.allowGuests !== undefined && typeof value.allowGuests !== 'boolean') ||
    (maxUses !== undefined &&
      (typeof maxUses !== 'number' || !Number.isSafeInteger(maxUses) || maxUses < 1 || maxUses > 50))
  ) {
    return { ok: false, message: 'Choose valid invitation expiry and use limits.' };
  }
  return {
    ok: true,
    value: {
      ...(expiresInMinutes === undefined ? {} : { expiresInMinutes }),
      ...(maxUses === undefined ? {} : { maxUses }),
      ...(typeof value.allowGuests === 'boolean' ? { allowGuests: value.allowGuests } : {}),
    },
  };
}

function inviteUrl(value: unknown, origin: string): string | null {
  if (!isRecord(value) || !isRecord(value.invite)) return null;
  const raw = stringField(value.invite, 'inviteUrl', 2_048);
  if (!raw) return null;
  try {
    const link = new URL(raw, origin);
    if (link.protocol !== 'http:' && link.protocol !== 'https:') return null;
    if (!link.host || link.username || link.password) return null;
    if (link.pathname !== '/join' || link.search) return null;
    if (!isRoomInviteToken(link.hash.replace(/^#(?:invite=)?/, ''))) return null;
    return `${link.pathname}${link.hash}`;
  } catch {
    return null;
  }
}

export function readInviteResponse(
  value: unknown,
  origin: string,
): {
  invite: { id: string; expiresAt: string; maxUses: number | null; uses: number; inviteUrl: string };
} | null {
  if (!isRecord(value) || !isRecord(value.invite)) return null;
  const invite = value.invite;
  const id = stringField(invite, 'id', 36);
  const expiresAt = dateField(invite, 'expiresAt');
  const maxUses = invite.maxUses;
  const uses = invite.uses;
  const url = inviteUrl(value, origin);
  if (
    !id ||
    !ID_PATTERN.test(id) ||
    !expiresAt ||
    !url ||
    (maxUses !== null && (!Number.isSafeInteger(maxUses) || Number(maxUses) < 1)) ||
    typeof uses !== 'number' ||
    !Number.isSafeInteger(uses) ||
    uses < 0
  ) {
    return null;
  }
  return { invite: { id, expiresAt, maxUses: maxUses as number | null, uses, inviteUrl: url } };
}
