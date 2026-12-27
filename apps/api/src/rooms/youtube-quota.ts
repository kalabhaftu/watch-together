export type YouTubeQuotaFeature = 'search' | 'playlist' | 'eligibility';

export const YOUTUBE_QUOTAS = {
  search: { daily: 40, user: 5, windowMs: 3_600_000 },
  playlist: { daily: 1_000, user: 30, windowMs: 3_600_000 },
  eligibility: { daily: 4_000, user: 60, windowMs: 3_600_000 },
} as const;

export const MAX_YOUTUBE_QUOTA_USERS = 5_000;

const pacificOffset = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', timeZoneName: 'shortOffset',
});

// The offset changes with daylight saving time. Day numbers are used only as
// counters, and Redis checks the day against its own clock before accepting it.
export function youtubeQuotaDay(now: number): { day: number; offsetSeconds: number } {
  const name = pacificOffset.formatToParts(now).find((part) => part.type === 'timeZoneName')?.value;
  const match = /^GMT([+-])(\d{1,2})$/u.exec(name ?? '');
  if (!match) throw new Error('Pacific time offset is unavailable.');
  const offsetSeconds = (match[1] === '-' ? -1 : 1) * Number(match[2]) * 3600;
  return { day: Math.floor((Math.floor(now / 1000) + offsetSeconds) / 86400), offsetSeconds };
}
