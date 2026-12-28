import { invoke } from '@tauri-apps/api/core';

export type DesktopLaunchBehavior = 'visible' | 'tray';

function readLaunchBehavior(value: unknown): DesktopLaunchBehavior {
  if (value === 'visible' || value === 'tray') return value;
  throw new Error('The desktop launch setting was invalid.');
}

export async function getDesktopLaunchBehavior(): Promise<DesktopLaunchBehavior> {
  return readLaunchBehavior(await invoke<unknown>('desktop_get_launch_behavior'));
}

export async function setDesktopLaunchBehavior(value: DesktopLaunchBehavior): Promise<DesktopLaunchBehavior> {
  const saved = readLaunchBehavior(await invoke<unknown>('desktop_set_launch_behavior', { behavior: value }));
  if (saved !== value) throw new Error('The desktop launch setting could not be confirmed.');
  return saved;
}
