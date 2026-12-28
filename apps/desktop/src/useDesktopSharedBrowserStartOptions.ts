import { useEffect, useState } from 'react';
import type { SharedBrowserOptionsResponse, SharedBrowserScreenPreset } from '../../../packages/contracts/shared-browser';
import type { SharedBrowserCloudProfile } from '../../../packages/contracts/shared-browser-cloud-profiles';
import type { DesktopSharedBrowserStartSelection } from './desktop-shared-browser-client';
import {
  loadDesktopSharedBrowserCloudProfiles, loadDesktopSharedBrowserOptions, loadDesktopSharedBrowserScreenPresets,
} from './desktop-shared-browser-options-client';

type Options = {
  roomId: string;
  duration: SharedBrowserOptionsResponse | null;
  profiles: SharedBrowserCloudProfile[];
  screens: SharedBrowserScreenPreset[];
  unavailable: boolean;
};

export function useDesktopSharedBrowserStartOptions(roomId: string, enabled: boolean) {
  const [options, setOptions] = useState<Options | null>(null);
  const [selected, setSelected] = useState<{ roomId: string; value: DesktopSharedBrowserStartSelection }>({ roomId, value: {} });

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    setOptions({ roomId, duration: null, profiles: [], screens: [], unavailable: false });
    const update = (patch: Partial<Omit<Options, 'roomId'>>) => {
      if (current) setOptions((previous) => previous?.roomId === roomId ? { ...previous, ...patch } : previous);
    };
    void loadDesktopSharedBrowserOptions(roomId).then((duration) => update({ duration }), () => update({ unavailable: true }));
    void loadDesktopSharedBrowserCloudProfiles(roomId).then((profiles) => update({ profiles }), () => update({ unavailable: true }));
    void loadDesktopSharedBrowserScreenPresets(roomId).then((screens) => update({ screens }), () => update({ unavailable: true }));
    return () => { current = false; };
  }, [roomId, enabled]);

  const available = options?.roomId === roomId ? options : null;
  const draft = selected.roomId === roomId ? selected.value : {};
  const value: DesktopSharedBrowserStartSelection = {
    ...(draft.screen && available?.screens.includes(draft.screen) ? { screen: draft.screen } : {}),
    ...(draft.durationSeconds !== undefined && available?.duration?.minimumDurationSeconds !== null &&
      available?.duration && draft.durationSeconds >= 60 && draft.durationSeconds <= available.duration.maximumDurationSeconds
      ? { durationSeconds: draft.durationSeconds } : {}),
    ...(draft.cloudProfileId && available?.profiles.some(({ id }) => id === draft.cloudProfileId)
      ? { cloudProfileId: draft.cloudProfileId } : {}),
  };
  const select = (patch: DesktopSharedBrowserStartSelection) =>
    setSelected((previous) => ({ roomId, value: { ...(previous.roomId === roomId ? previous.value : {}), ...patch } }));
  return { options: available, value, select };
}
