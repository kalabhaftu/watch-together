const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An absent or malformed list grants no administrative access. */
export function readAdminUserIds(value: string | undefined): ReadonlySet<string> {
  if (!value || value.length > 16_384) return new Set();
  const ids = value.split(',').map((id) => id.trim());
  if (ids.some((id) => !UUID.test(id))) return new Set();
  return new Set(ids.map((id) => id.toLowerCase()));
}
