export type DiscoveryPrivacy = { findableByUsername: boolean };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isDiscoveryPrivacy(value: unknown): value is DiscoveryPrivacy {
  return isRecord(value) && Object.keys(value).length === 1 && typeof value.findableByUsername === 'boolean';
}

export function readDiscoveryPrivacy(value: unknown): DiscoveryPrivacy | null {
  if (!isRecord(value) || Object.keys(value).length !== 1 || !isDiscoveryPrivacy(value.discoveryPrivacy)) return null;
  return { findableByUsername: value.discoveryPrivacy.findableByUsername };
}
