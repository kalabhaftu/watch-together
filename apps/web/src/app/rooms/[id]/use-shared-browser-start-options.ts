'use client';

import { useEffect, useState } from 'react';
import type { SharedBrowserOptionsResponse, SharedBrowserScreenPreset } from '../../../../../../packages/contracts/shared-browser';
import type { SharedBrowserCloudProfile } from '../../../../../../packages/contracts/shared-browser-cloud-profiles';
import { loadSharedBrowserCloudProfiles, loadSharedBrowserOptions, loadSharedBrowserScreenPresets } from './shared-browser-client';

type Options = {
  roomId: string;
  duration: SharedBrowserOptionsResponse | null;
  profiles: SharedBrowserCloudProfile[];
  screenPresets: SharedBrowserScreenPreset[] | null;
  profilesUnavailable: boolean;
};

type Selection = { roomId: string; durationSeconds?: number; cloudProfileId?: string };

export function useSharedBrowserStartOptions(roomId: string, enabled: boolean) {
  const [options, setOptions] = useState<Options | null>(null);
  const [selection, setSelection] = useState<Selection>({ roomId });

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    setOptions({ roomId, duration: null, profiles: [], screenPresets: null, profilesUnavailable: false });
    const update = (patch: Partial<Omit<Options, 'roomId'>>) => {
      if (current) setOptions((previous) => previous?.roomId === roomId ? { ...previous, ...patch } : previous);
    };
    void loadSharedBrowserOptions(roomId).then((duration) => update({ duration }), () => undefined);
    void loadSharedBrowserCloudProfiles(roomId).then(
      ({ profiles }) => update({ profiles }),
      () => update({ profilesUnavailable: true }),
    );
    void loadSharedBrowserScreenPresets(roomId).then(({ screenPresets }) => update({ screenPresets }), () => undefined);
    return () => { current = false; };
  }, [roomId, enabled]);

  const currentOptions = options?.roomId === roomId ? options : null;
  const currentSelection = selection.roomId === roomId ? selection : { roomId };
  return {
    options: currentOptions,
    durationSeconds: currentOptions?.duration && currentSelection.durationSeconds !== undefined &&
      currentSelection.durationSeconds <= currentOptions.duration.maximumDurationSeconds ? currentSelection.durationSeconds : undefined,
    cloudProfileId: currentOptions?.profiles.some(({ id }) => id === currentSelection.cloudProfileId)
      ? currentSelection.cloudProfileId : undefined,
    setDuration: (durationSeconds?: number) => setSelection({ ...currentSelection, durationSeconds }),
    setCloudProfile: (cloudProfileId?: string) => setSelection({ ...currentSelection, cloudProfileId }),
  };
}
