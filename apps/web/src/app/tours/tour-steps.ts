import type { TourSurface } from './tour-storage';

type TourStep = { target: string; title: string; description: string };

export const tourSteps: Record<TourSurface, readonly TourStep[]> = {
  home: [
    { target: '.home-actions', title: 'Start or join a room', description: 'Create a private room, or join one with an invitation link.' },
    { target: '.home-rooms', title: 'Your rooms', description: 'Return to a room you have joined or marked as a favorite.' },
    { target: '.home-shortcuts', title: 'Find your library and friends', description: 'Browse titles, manage your media, or find friends from here.' },
  ],
  room: [
    { target: '.room-stage-switch', title: 'Choose a stage', description: 'Switch between the player, call media and the virtual browser.' },
    { target: '.media-shelf .source-tabs', title: 'Watch together', description: 'Add media, browse streaming services and start shared activities from here.' },
    { target: '.room-side .section-options', title: 'Chat and see people', description: 'Switch between room chat and the people here. Call controls appear when a call is active.' },
    { target: '.room-more', title: 'Room options', description: 'Open room options for invitations, permissions and other room settings available to you.' },
  ],
  'guest-room': [
    { target: '[data-tour-guest-stage]', title: 'Watch the room', description: 'The host selects the video. Your playback follows the room.' },
    { target: '[data-tour-guest-account]', title: 'Join the conversation', description: 'Continue with an account to use chat, calls and screen sharing.' },
  ],
};
