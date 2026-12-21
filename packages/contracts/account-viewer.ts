export type PublicUser = {
  id: string;
  email: string;
  emailVerifiedAt: string | null;
  isAnonymous: boolean;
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
    ('isAnonymous' in user && typeof user.isAnonymous !== 'boolean') ||
    !('username' in profile) || typeof profile.username !== 'string' ||
    !('displayName' in profile) || typeof profile.displayName !== 'string' ||
    !('bio' in profile) || (typeof profile.bio !== 'string' && profile.bio !== null)
  ) return null;

  const isAnonymous = 'isAnonymous' in user && user.isAnonymous === true;
  if (isAnonymous && (user.email !== '' || user.emailVerifiedAt !== null)) return null;
  return {
    id: user.id,
    email: user.email,
    emailVerifiedAt: user.emailVerifiedAt,
    isAnonymous,
    profile: { username: profile.username, displayName: profile.displayName, bio: profile.bio },
  };
}
