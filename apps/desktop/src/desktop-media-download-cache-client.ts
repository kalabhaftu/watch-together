import { invoke } from '@tauri-apps/api/core';

export async function clearDesktopMediaDownloadCache(accountId: string, assetId?: string): Promise<void> {
  await invoke('desktop_clear_media_download_cache', { expectedAccountId: accountId, assetId: assetId ?? null });
}
