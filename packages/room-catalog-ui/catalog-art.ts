import type { RoomActivityKind } from '../contracts/room-activities';

const activityArt: Record<RoomActivityKind, string> = {
  chess: 'watch-chess.png', pool: 'watch-pool.png', 'color-cards': 'watch-color-cards.png',
  holdem: 'watch-holdem.png', 'table-tennis': 'watch-table-tennis.png', 'draw-battle': 'watch-draw-battle.png',
  word: 'watch-word.png', 'retro-party': 'watch-retro-party.png', 'party-cards': 'watch-party-cards.png',
  'lawn-bowls': 'watch-lawn-bowls.png', shuffleboard: 'watch-shuffleboard.png', cornhole: 'watch-cornhole.png',
  'mini-golf': 'watch-mini-golf.png', 'cosmic-kart': 'watch-cosmic-kart.png', 'blast-arena': 'watch-blast-arena.png',
  piano: 'watch-piano.png', whiteboard: 'watch-whiteboard.png', 'web-view': 'watch-web-view.png',
};

const serviceArt: Record<string, string> = {
  IPTV: 'iptv.svg', Netflix: 'netflix.webp', Tubi: 'tubi.webp', Max: 'max.webp', Peacock: 'peacock.webp', 'Prime Video': 'prime-video.webp',
  'Disney+': 'disney-plus.webp', Crunchyroll: 'crunchyroll.webp', Twitch: 'twitch.webp',
  'Internet Archive': 'internet-archive.svg', Spotify: 'spotify.webp', Podcasts: 'podcasts.svg',
  Hulu: 'hulu.webp', TikTok: 'tiktok.webp', 'Apple TV': 'apple-tv.webp', YouTube: 'youtube.webp',
  'Virtual browser': 'watch-browser.png', 'Camera and screen share': 'watch-screen-share.png',
};

export function catalogArtwork(name: string, kind?: RoomActivityKind): string | undefined {
  const file = kind ? activityArt[kind] : serviceArt[name];
  return file ? '/room-catalog/' + file : undefined;
}
