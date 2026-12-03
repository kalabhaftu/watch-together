import { PayloadTooLargeException } from '@nestjs/common';
import {
  ACCOUNT_EXPORT_MAX_RECORDS_PER_COLLECTION,
  ACCOUNT_EXPORT_PAGE_SIZE,
} from '../../../../packages/contracts/account-export.js';
import type { ApplicationDatabase } from '../database/database.service.js';

export type AccountExportPageReader<T> = (offset: number, limit: number) => Promise<T[]>;
export type AccountExportQueryExecutor = Parameters<Parameters<ApplicationDatabase['transaction']>[0]>[0];

/** Reads a complete collection in bounded queries and fails instead of truncating. */
export async function collectAccountExportRows<T>(
  readPage: AccountExportPageReader<T>,
  collection: string,
): Promise<T[]> {
  const records: T[] = [];
  let offset = 0;

  while (true) {
    const remaining = ACCOUNT_EXPORT_MAX_RECORDS_PER_COLLECTION - records.length;
    const limit = Math.min(ACCOUNT_EXPORT_PAGE_SIZE, remaining + 1);
    const rows = await readPage(offset, limit);
    if (records.length + rows.length > ACCOUNT_EXPORT_MAX_RECORDS_PER_COLLECTION) {
      throw new PayloadTooLargeException(`The ${collection} collection is too large to export in one file.`);
    }
    records.push(...rows);
    if (rows.length < limit) return records;
    offset += rows.length;
  }
}
