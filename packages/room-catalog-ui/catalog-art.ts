import type { RoomActivityKind } from '../contracts/room-activities';

const activityArt: Record<RoomActivityKind, string> = {
  chess: 'watch-chess.webp', pool: 'watch-pool.webp', 'color-cards': 'watch-color-cards.webp',
  holdem: 'watch-holdem.webp', 'table-tennis': 'watch-table-tennis.webp', 'draw-battle': 'watch-draw-battle.webp',
  word: 'watch-word.webp', 'retro-party': 'watch-retro-party.webp', 'party-cards': 'watch-party-cards.webp',
  'lawn-bowls': 'watch-lawn-bowls.webp', shuffleboard: 'watch-shuffleboard.webp', cornhole: 'watch-cornhole.webp',
  'mini-golf': 'watch-mini-golf.webp', 'cosmic-kart': 'watch-cosmic-kart.webp', 'blast-arena': 'watch-blast-arena.webp',
  piano: 'watch-piano.webp', whiteboard: 'watch-whiteboard.webp', 'web-view': 'watch-web-view.webp',
};

const serviceArt: Record<string, string> = {
  IPTV: 'iptv.svg', Netflix: 'netflix.webp', Tubi: 'tubi.webp', Max: 'max.webp', Peacock: 'peacock.webp', 'Prime Video': 'prime-video.webp',
  'Disney+': 'disney-plus.webp', Crunchyroll: 'crunchyroll.webp', Twitch: 'twitch.webp',
  'Internet Archive': 'internet-archive.svg', Spotify: 'spotify.webp', Podcasts: 'podcasts.svg',
  Hulu: 'hulu.webp', TikTok: 'tiktok.webp', 'Apple TV': 'apple-tv.webp', YouTube: 'youtube.webp',
  'Virtual browser': 'watch-browser.webp', 'Camera and screen share': 'watch-screen-share.webp',
};

export function catalogArtwork(name: string, kind?: RoomActivityKind): string | undefined {
  const file = kind ? activityArt[kind] : serviceArt[name];
  return file ? '/room-catalog/' + file : undefined;
}

export function catalogArtworkSources(name: string, kind?: RoomActivityKind): { src: string; srcSet?: string } | undefined {
  const src = catalogArtwork(name, kind);
  if (!src) return undefined;
  if (!src.startsWith('/room-catalog/watch-') || !src.endsWith('.webp')) return { src };
  const small = src.slice(0, -5) + '-small.webp';
  return { src, srcSet: small + ' 480w, ' + src + ' 1200w' };
}
