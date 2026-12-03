export type AccountDeletionRequest = {
  currentPassword: string;
  confirmation: 'DELETE';
};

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
