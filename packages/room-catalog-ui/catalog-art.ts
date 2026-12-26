import type { RoomActivityKind } from '../contracts/room-activities';

const activityArt: Partial<Record<RoomActivityKind, string>> = {
  chess: 'chess.svg',
  'color-cards': 'color-cards.svg',
  holdem: 'play-cards.svg',
  'table-tennis': 'table-tennis.svg',
  'draw-battle': 'draw-battle.webp',
  word: 'word-game.webp',
  'retro-party': 'retro-party.svg',
  'mini-golf': 'mini-golf.svg',
  'cosmic-kart': 'cosmic-kart.webp',
  'blast-arena': 'blast-arena.svg',
  whiteboard: 'whiteboard.webp',
};

const serviceArt: Record<string, string> = {
  Netflix: 'netflix.webp', Tubi: 'tubi.webp', Max: 'max.webp', Peacock: 'peacock.webp', 'Prime Video': 'prime-video.webp',
  'Disney+': 'disney-plus.webp', Crunchyroll: 'crunchyroll.webp', Twitch: 'twitch.webp',
  'Internet Archive': 'internet-archive.svg', Spotify: 'spotify.webp', Podcasts: 'podcasts.svg',
  Hulu: 'hulu.webp', TikTok: 'tiktok.webp', 'Apple TV': 'apple-tv.webp', YouTube: 'youtube.webp',
};

export function catalogArtwork(name: string, kind?: RoomActivityKind): string | undefined {
  const file = kind ? activityArt[kind] : serviceArt[name];
  return file ? '/room-catalog/' + file : undefined;
}
