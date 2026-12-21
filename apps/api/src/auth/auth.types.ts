export type RegistrationInput = {
  email: string;
  password: string;
  username: string;
  displayName: string;
};

export type LoginInput = { email: string; password: string };

export type UserProfile = {
  username: string;
  displayName: string;
  bio: string | null;
};

export type PublicUser = {
  id: string;
  email: string;
  emailVerifiedAt: Date | null;
  isAnonymous: boolean;
  profile: UserProfile;
};

export type AuthResult = { user: PublicUser; sessionToken: string };
