import type { WatchHistoryItem } from './watch-history-contract';

export function formatWatchHistoryDate(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
    : 'Recently';
}

export function formatWatchHistorySourceHost(value: string): string {
  try { return new URL(value).hostname; }
  catch { return 'Media source'; }
}

export function formatWatchHistoryTime(valueMs: number): string {
  const totalSeconds = Math.floor(valueMs / 1_000);
  const hours = Math.floor(totalSeconds / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function formatWatchHistoryProgress(item: WatchHistoryItem): string {
  if (item.durationMs === 0) {
    return item.positionMs > 0 ? `At ${formatWatchHistoryTime(item.positionMs)}` : 'Position not available';
  }
  return `${formatWatchHistoryTime(item.positionMs)} of ${formatWatchHistoryTime(item.durationMs)}`;
}
