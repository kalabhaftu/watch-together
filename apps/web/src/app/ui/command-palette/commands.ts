export type WebCommandRoute =
  | '/home'
  | '/discover'
  | '/join'
  | '/rooms'
  | '/screenings'
  | '/queue-suggestions'
  | '/create'
  | '/friends'
  | '/messages'
  | '/notifications'
  | '/watchlist'
  | '/media-library'
  | '/watch-history'
  | '/account'
  | '/login'
  | '/register'
  | '/reset-password';

export type NavigationCommand = {
  id: string;
  label: string;
  href: WebCommandRoute;
  keywords: string;
};

export const WEB_NAVIGATION_COMMANDS: readonly NavigationCommand[] = [
  { id: 'home', label: 'Open home', href: '/home', keywords: 'dashboard rooms start' },
  { id: 'discover', label: 'Discover movies and shows', href: '/discover', keywords: 'search trending catalog tmdb' },
  { id: 'rooms', label: 'Browse watch rooms', href: '/rooms', keywords: 'watch party create join' },
  { id: 'screenings', label: 'Open room screenings', href: '/screenings', keywords: 'schedule calendar upcoming rsvp' },
  { id: 'queue-suggestions', label: 'Open queue suggestions', href: '/queue-suggestions', keywords: 'room media requests suggest approve' },
  { id: 'create-link', label: 'Create a room from a link', href: '/create', keywords: 'new room video url watch party' },
  { id: 'join', label: 'Join a room', href: '/join', keywords: 'paste invite invitation link' },
  { id: 'friends', label: 'Open friends', href: '/friends', keywords: 'people requests presence social' },
  { id: 'messages', label: 'Open messages', href: '/messages', keywords: 'direct chat inbox conversations' },
  {
    id: 'notifications',
    label: 'Open notifications',
    href: '/notifications',
    keywords: 'alerts invitations activity unread',
  },
  { id: 'watchlist', label: 'Open my watchlist', href: '/watchlist', keywords: 'saved media movies shows' },
  {
    id: 'media-library',
    label: 'Open media library',
    href: '/media-library',
    keywords: 'uploads private videos files storage',
  },
  { id: 'history', label: 'Open watch history', href: '/watch-history', keywords: 'recent resume progress played' },
  {
    id: 'account',
    label: 'Open account settings',
    href: '/account',
    keywords: 'profile preferences password data saver',
  },
  { id: 'login', label: 'Sign in', href: '/login', keywords: 'log in session' },
  { id: 'register', label: 'Create account', href: '/register', keywords: 'join signup new user' },
  {
    id: 'reset-password',
    label: 'Reset password',
    href: '/reset-password',
    keywords: 'recover forgotten login credentials',
  },
];
