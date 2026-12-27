import { ACCOUNT_EXPORT_MAX_BYTES } from '../../../../../packages/contracts/account-export';
import { readAccountExportV9 } from '../../../../../packages/contracts/account-export-security-notifications';

/** Read a complete, bounded export before offering it as a download. */
export async function readValidatedAccountExportFile(response: Response): Promise<Blob> {
  const length = response.headers.get('content-length');
  if (length && Number(length) > ACCOUNT_EXPORT_MAX_BYTES) {
    await response.body?.cancel();
    throw new Error('Export exceeds the size limit.');
  }
  if (!response.body) throw new Error('Export body is missing.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const chunks: string[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > ACCOUNT_EXPORT_MAX_BYTES) {
        await reader.cancel();
        throw new Error('Export exceeds the size limit.');
      }
      chunks.push(decoder.decode(value, { stream: true }));
    }
    chunks.push(decoder.decode());
  } finally {
    reader.releaseLock();
  }
  const json = chunks.join('');
  if (!readAccountExportV9(JSON.parse(json) as unknown)) throw new Error('Invalid account export.');
  return new Blob([json], { type: 'application/json;charset=utf-8' });
}
