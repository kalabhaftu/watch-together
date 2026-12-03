import { invoke } from '@tauri-apps/api/core';

export async function deleteDesktopAccount(currentPassword: string): Promise<void> {
  await invoke<void>('desktop_delete_account', {
    currentPassword,
    confirmation: 'DELETE',
  });
}
