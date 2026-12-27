import { MAX_YOUTUBE_QUOTA_USERS, YOUTUBE_QUOTAS, youtubeQuotaDay, type YouTubeQuotaFeature } from './youtube-quota.js';

type Counters = { day: number; daily: number; users: Map<string, number[]>; lastCleanup: number };

export class LocalYouTubeQuota {
  private readonly counters = new Map<YouTubeQuotaFeature, Counters>();

  consume(feature: YouTubeQuotaFeature, userId: string): boolean {
    const now = Date.now();
    const { day } = youtubeQuotaDay(now);
    const limit = YOUTUBE_QUOTAS[feature];
    let state = this.counters.get(feature);
    if (!state) {
      state = { day, daily: 0, users: new Map(), lastCleanup: now };
      this.counters.set(feature, state);
    }
    if (state.day !== day) {
      state.day = day;
      state.daily = 0;
      if (!limit.windowMs) state.users.clear();
    }
    if (limit.windowMs && now - state.lastCleanup >= limit.windowMs) {
      state.lastCleanup = now;
      for (const [id, times] of state.users) {
        if (times.every((time) => now - time >= limit.windowMs)) state.users.delete(id);
      }
    }
    const times = (state.users.get(userId) ?? []).filter((time) => !limit.windowMs || now - time < limit.windowMs);
    if (state.daily >= limit.daily || times.length >= limit.user ||
      (!state.users.has(userId) && state.users.size >= MAX_YOUTUBE_QUOTA_USERS)) return false;
    times.push(now);
    state.users.set(userId, times);
    state.daily++;
    return true;
  }
}
