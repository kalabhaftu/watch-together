export type PublicUser = {
  id: string;
  email: string;
  emailVerifiedAt: string | null;
  isGuest: boolean;
  profile: { username: string; displayName: string; bio: string | null };
};

export function readPublicUser(value: unknown): PublicUser | null {
  if (!value || typeof value !== 'object' || !('user' in value)) return null;
  const user = value.user;
  if (!user || typeof user !== 'object' || !('profile' in user)) return null;
  const profile = user.profile;
  if (
    !profile || typeof profile !== 'object' ||
    !('id' in user) || typeof user.id !== 'string' ||
    !('email' in user) || typeof user.email !== 'string' ||
    !('emailVerifiedAt' in user) ||
    (typeof user.emailVerifiedAt !== 'string' && user.emailVerifiedAt !== null) ||
    !('isGuest' in user) || typeof user.isGuest !== 'boolean' ||
    !('username' in profile) || typeof profile.username !== 'string' ||
    !('displayName' in profile) || typeof profile.displayName !== 'string' ||
    !('bio' in profile) || (typeof profile.bio !== 'string' && profile.bio !== null)
  ) return null;

  const isGuest = user.isGuest;
  if (isGuest && (user.email !== '' || user.emailVerifiedAt !== null)) return null;
  if (!isGuest && user.email === '') return null;
  return {
    id: user.id,
    email: user.email,
    emailVerifiedAt: user.emailVerifiedAt,
    isGuest,
    profile: { username: profile.username, displayName: profile.displayName, bio: profile.bio },
  };
}
