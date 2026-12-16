export type AccountDeletionRequest = {
  currentPassword: string;
  confirmation: 'DELETE';
};

export type AccountDeletionConflict = {
  code: 'ROOMS_REQUIRE_TRANSFER' | 'ROOM_MEMBERSHIP_CHANGED';
  message: string;
  roomCount?: number;
};

/** Strict shared validator for conflicts returned by account deletion. */
export function readAccountDeletionConflict(value: unknown): AccountDeletionConflict | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (
    (record.code !== 'ROOMS_REQUIRE_TRANSFER' && record.code !== 'ROOM_MEMBERSHIP_CHANGED') ||
    typeof record.message !== 'string'
  ) return null;
  if (record.roomCount !== undefined && (!Number.isSafeInteger(record.roomCount) || Number(record.roomCount) < 1)) {
    return null;
  }
  return {
    code: record.code,
    message: record.message,
    ...(record.roomCount === undefined ? {} : { roomCount: Number(record.roomCount) }),
  };
}

/** Strict shared validator for the destructive account-deletion request body. */
export function readAccountDeletionRequest(value: unknown): AccountDeletionRequest | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (
    Object.keys(record).length !== 2 ||
    !Object.hasOwn(record, 'currentPassword') ||
    !Object.hasOwn(record, 'confirmation') ||
    typeof record.currentPassword !== 'string' ||
    record.currentPassword.length === 0 ||
    new TextEncoder().encode(record.currentPassword).byteLength > 1_024 ||
    record.confirmation !== 'DELETE'
  ) return null;

  return {
    currentPassword: record.currentPassword,
    confirmation: 'DELETE',
  };
}
