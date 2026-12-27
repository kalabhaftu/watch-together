import type { RoomActivityKind } from '../../../../../../packages/contracts/room-activities';

export const roomActivities: { kind: RoomActivityKind; name: string; category: 'Games' | 'Activities' }[] = [
  { kind: 'chess', name: 'Chess', category: 'Games' },
  { kind: 'pool', name: 'Pool', category: 'Games' },
  { kind: 'color-cards', name: 'Color cards', category: 'Games' },
  { kind: 'holdem', name: 'Texas hold’em', category: 'Games' },
  { kind: 'table-tennis', name: 'Table tennis', category: 'Games' },
  { kind: 'draw-battle', name: 'Draw battle', category: 'Games' },
  { kind: 'word', name: 'Word game', category: 'Games' },
  { kind: 'retro-party', name: 'Retro party', category: 'Games' },
  { kind: 'party-cards', name: 'Party cards', category: 'Games' },
  { kind: 'lawn-bowls', name: 'Lawn bowls', category: 'Games' },
  { kind: 'shuffleboard', name: 'Shuffleboard', category: 'Games' },
  { kind: 'cornhole', name: 'Cornhole', category: 'Games' },
  { kind: 'mini-golf', name: 'Mini golf', category: 'Games' },
  { kind: 'cosmic-kart', name: 'Cosmic Kart', category: 'Games' },
  { kind: 'blast-arena', name: 'Blast Arena', category: 'Games' },
  { kind: 'piano', name: 'Shared piano', category: 'Activities' },
  { kind: 'whiteboard', name: 'Whiteboard', category: 'Activities' },
  { kind: 'web-view', name: 'Shared link', category: 'Activities' },
];
