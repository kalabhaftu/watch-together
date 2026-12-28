import { invoke } from '@tauri-apps/api/core';
import { readSharedBrowserOptionsResponse } from '../../../packages/contracts/shared-browser';
import { readSharedBrowserCloudProfilesResponse } from '../../../packages/contracts/shared-browser-cloud-profiles';
import { readSharedBrowserScreenPresetsResponse } from '../../../packages/contracts/shared-browser-screen-presets';

export async function loadDesktopSharedBrowserOptions(roomId: string) {
  const result = readSharedBrowserOptionsResponse(await invoke('desktop_shared_browser_options', { roomId }));
  if (!result) throw new Error('The shared browser returned invalid duration options.');
  return result;
}

export async function loadDesktopSharedBrowserCloudProfiles(roomId: string) {
  const result = readSharedBrowserCloudProfilesResponse(await invoke('desktop_shared_browser_cloud_profiles', { roomId }));
  if (!result) throw new Error('The shared browser returned invalid cloud profiles.');
  return result.profiles;
}

export async function loadDesktopSharedBrowserScreenPresets(roomId: string) {
  const result = readSharedBrowserScreenPresetsResponse(await invoke('desktop_shared_browser_screen_presets', { roomId }));
  if (!result) throw new Error('The shared browser returned invalid display options.');
  return result.screenPresets;
}
