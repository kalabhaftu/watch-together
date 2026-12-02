'use client';

import { useEffect, useState } from 'react';
import { authRequest, readAccountSettings, type DataSaverMode } from '../../auth-client';

const SETTINGS_WAIT_MS = 1_200;

export function useAccountDataSaverPreference(enabled: boolean): {
  mode: DataSaverMode;
  ready: boolean;
} {
  const [mode, setMode] = useState<DataSaverMode>('auto');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setReady(false);
      return;
    }

    let active = true;
    const timeout = window.setTimeout(() => {
      if (active) setReady(true);
    }, SETTINGS_WAIT_MS);
    void authRequest('settings', 'GET')
      .then((response) => {
        const settings = readAccountSettings(response);
        if (active && settings) setMode(settings.dataSaverMode);
      })
      .catch(() => {})
      .finally(() => {
        window.clearTimeout(timeout);
        if (active) setReady(true);
      });
    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [enabled]);

  return { mode, ready };
}
