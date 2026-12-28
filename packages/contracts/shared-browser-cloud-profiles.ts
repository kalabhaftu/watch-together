export type SharedBrowserCloudProfile = { id: string; label: string };
export type SharedBrowserCloudProfilesResponse = { profiles: SharedBrowserCloudProfile[] };

export function isSharedBrowserCloudProfileId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z][a-z0-9-]{0,31}$/u.test(value);
}

export function isSharedBrowserCloudProfileLabel(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 1 && value.length <= 64 &&
    value.trim() === value && !Array.from(value).some((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127;
    });
}

export function readSharedBrowserCloudProfilesResponse(value: unknown): SharedBrowserCloudProfilesResponse | null {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 1 ||
      !('profiles' in value) || !Array.isArray(value.profiles) || value.profiles.length > 8) return null;
  const profiles: SharedBrowserCloudProfile[] = [];
  const ids = new Set<string>();
  for (const item of value.profiles as unknown[]) {
    if (!item || typeof item !== 'object' || Array.isArray(item) || Object.keys(item).length !== 2 ||
        !('id' in item) || !('label' in item) || !isSharedBrowserCloudProfileId(item.id) ||
        !isSharedBrowserCloudProfileLabel(item.label) || ids.has(item.id)) return null;
    ids.add(item.id);
    profiles.push({ id: item.id, label: item.label });
  }
  return { profiles };
}
