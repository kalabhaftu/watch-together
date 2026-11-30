export type UpdateProfileInput = { username?: string; displayName?: string };
export type UpdateSettingsInput = { showPresenceToFriends?: boolean; customStatus?: string | null };
export type UserSettings = { showPresenceToFriends: boolean; customStatus: string | null };
