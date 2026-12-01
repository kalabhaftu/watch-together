export type AuthMode = 'login' | 'register';
export type ApiStatus = 'unconfigured' | 'checking' | 'ready' | 'unavailable';
export type DesktopMainView = 'rooms' | 'friends' | 'notifications' | 'messages' | 'watchlist' | 'history' | 'account';

export type DesktopUser = {
  id: string;
  email: string;
  emailVerifiedAt: string | null;
  profile: {
    username: string;
    displayName: string;
    bio: string | null;
  };
};

export type RoomSummary = {
  id: string;
  name: string;
  ownerId: string;
  createdAt: string;
  memberCount: number;
  maxMembers: number;
  passwordProtected: boolean;
  role: 'owner' | 'member';
};

export type RoomMember = {
  userId: string;
  username: string;
  displayName: string;
  role: 'owner' | 'member';
  joinedAt: string;
};

export type RoomDetail = RoomSummary & { description: string; locked: boolean; members: RoomMember[] };
export type Invite = { id: string; expiresAt: string; maxUses: number; uses: number; inviteUrl: string };

export type DesktopAction =
  | 'login'
  | 'register'
  | 'logout'
  | 'configure-api'
  | 'save-profile'
  | 'create-room'
  | 'invite'
  | 'leave-room'
  | 'remove-room-member'
  | 'lock-room'
  | 'update-room-capacity'
  | 'update-room-password'
  | 'transfer-room-ownership'
  | null;
