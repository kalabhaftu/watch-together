import { invoke } from '@tauri-apps/api/core';
import { readDiscoveryPrivacy, type DiscoveryPrivacy } from '../../../packages/contracts/discovery-privacy';

function readPrivacy(value: unknown): DiscoveryPrivacy {
  const privacy = readDiscoveryPrivacy(value);
  if (!privacy) throw new Error('The account service returned unexpected discovery privacy settings.');
  return privacy;
}

export async function getDesktopDiscoveryPrivacy(): Promise<DiscoveryPrivacy> {
  return readPrivacy(await invoke<unknown>('desktop_get_discovery_privacy'));
}

export async function updateDesktopDiscoveryPrivacy(findableByUsername: boolean): Promise<DiscoveryPrivacy> {
  return readPrivacy(await invoke<unknown>('desktop_update_discovery_privacy', { findableByUsername }));
}
