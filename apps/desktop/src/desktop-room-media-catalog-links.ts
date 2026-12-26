import { invoke } from '@tauri-apps/api/core';

export const DESKTOP_STREAMING_SERVICES = [
  ['IPTV', 'https://iptv-org.github.io/'],
  ['Netflix', 'https://www.netflix.com/'],
  ['Tubi', 'https://tubitv.com/'],
  ['Prime Video', 'https://www.primevideo.com/'],
  ['Disney+', 'https://www.disneyplus.com/'],
  ['Crunchyroll', 'https://www.crunchyroll.com/'],
  ['Twitch', 'https://www.twitch.tv/'],
  ['Internet Archive', 'https://archive.org/details/movies'],
  ['Spotify', 'https://open.spotify.com/'],
  ['Podcasts', 'https://podcasts.apple.com/'],
  ['Max', 'https://www.max.com/'],
  ['TikTok', 'https://www.tiktok.com/'],
  ['Peacock', 'https://www.peacocktv.com/'],
  ['Hulu', 'https://www.hulu.com/'],
  ['Apple TV', 'https://tv.apple.com/'],
] as const;

export const DESKTOP_CATALOG_WEBSITES = [
  ['The Guardian', 'https://www.theguardian.com/'],
  ['BBC News', 'https://www.bbc.com/news'],
  ['Reuters', 'https://www.reuters.com/'],
  ['CBS News', 'https://www.cbsnews.com/'],
  ['CNN', 'https://www.cnn.com/'],
  ['NBC News', 'https://www.nbcnews.com/'],
  ['Associated Press', 'https://apnews.com/'],
] as const;

export function openDesktopCatalogLink(sourceUrl: string): Promise<void> {
  const url = new URL(sourceUrl);
  if (url.protocol !== 'https:' || url.username || url.password) {
    return Promise.reject(new Error('Only HTTPS links can be opened.'));
  }
  return invoke<void>('desktop_open_message_link', { sourceUrl: url.toString() });
}
