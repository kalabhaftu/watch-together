import type { RoomSummary } from '../../../packages/contracts/room-summary';

export type AuthMode = 'login' | 'register';
export type ApiStatus = 'unconfigured' | 'checking' | 'ready' | 'unavailable';
export type DesktopMainView = 'home' | 'rooms' | 'friends' | 'notifications' | 'messages' | 'discover' | 'watchlist' | 'history' | 'media-library' | 'account';

export type DesktopUser = {
  id: string;
  email: string;
  emailVerifiedAt: string | null;
  isGuest: boolean;
  profile: {
    username: string;
    displayName: string;
    bio: string | null;
  };
};

export type { RoomSummary };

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
  | 'ban-room-member'
  | 'lock-room'
  | 'update-room-capacity'
  | 'update-room-password'
  | 'transfer-room-ownership'
  | null;
