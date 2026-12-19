import {
  isWatchHistoryItem,
  readWatchHistoryList,
  WATCH_HISTORY_MAX_ITEMS,
  WATCH_HISTORY_MAX_TIME_MS,
  type RecordWatchHistoryInput,
  type WatchHistoryItem,
  type WatchHistoryValidationOptions,
} from '../../../packages/contracts/watch-history';

export type DesktopWatchHistoryItem = WatchHistoryItem;
export type { RecordWatchHistoryInput };

const validationOptions: WatchHistoryValidationOptions = {
  allowInsecureLocalhost: import.meta.env.DEV,
  trimUrl: true,
};

export function isDesktopWatchHistoryItem(value: unknown): value is DesktopWatchHistoryItem {
  return isWatchHistoryItem(value, validationOptions);
}

export function isDesktopWatchHistoryResponse(value: unknown): value is { items: DesktopWatchHistoryItem[] } {
  return readWatchHistoryList(value, validationOptions) !== null;
}

export const DESKTOP_WATCH_HISTORY_LIMIT = WATCH_HISTORY_MAX_ITEMS;
export const DESKTOP_WATCH_HISTORY_MAX_TIME_MS = WATCH_HISTORY_MAX_TIME_MS;
