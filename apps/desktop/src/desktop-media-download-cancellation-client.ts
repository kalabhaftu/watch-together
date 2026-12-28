import { invoke } from '@tauri-apps/api/core';

export async function cancelDesktopMediaDownload(downloadId: string, assetId: string, accountId: string): Promise<boolean> {
  const result = await invoke<unknown>('desktop_cancel_media_download', {
    downloadId, assetId, expectedAccountId: accountId,
  });
  if (typeof result !== 'boolean') throw new Error('The download cancellation could not be confirmed.');
  return result;
}
