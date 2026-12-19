import {
  isWatchHistoryId,
  readRecordWatchHistoryInput as readSharedRecordWatchHistoryInput,
  readWatchHistoryClear as readSharedWatchHistoryClear,
  readWatchHistoryCreate as readSharedWatchHistoryCreate,
  readWatchHistoryList as readSharedWatchHistoryList,
  readWatchHistoryRemove as readSharedWatchHistoryRemove,
  type RecordWatchHistoryInput,
  type WatchHistoryItem,
  type WatchHistoryValidationOptions,
} from '../../../../../packages/contracts/watch-history';

export type { RecordWatchHistoryInput, WatchHistoryItem };
export { isWatchHistoryId };

const validationOptions: WatchHistoryValidationOptions = {
  allowInsecureLocalhost: process.env.NODE_ENV === 'development',
};

export function readRecordWatchHistoryInput(value: unknown): RecordWatchHistoryInput | null {
  return readSharedRecordWatchHistoryInput(value, validationOptions);
}

export function readWatchHistoryList(value: unknown): { items: WatchHistoryItem[] } | null {
  return readSharedWatchHistoryList(value, validationOptions);
}

export function readWatchHistoryCreate(value: unknown): { item: WatchHistoryItem } | null {
  return readSharedWatchHistoryCreate(value, validationOptions);
}

export function readWatchHistoryRemove(value: unknown): { removed: true } | null {
  return readSharedWatchHistoryRemove(value);
}

export function readWatchHistoryClear(value: unknown): { cleared: true } | null {
  return readSharedWatchHistoryClear(value);
}
