'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { DataSaverMode } from '../../../../../packages/contracts/account-settings';
import type { NetworkQualitySnapshot } from '../../../../../packages/contracts/network-quality';
import type { WebHlsQualitySelection } from './use-hls-media-source';

const SLOW_CONNECTION_MS = 15_000;
const RECOVERY_MS = 30_000;

function connectionState(snapshot: NetworkQualitySnapshot): 'slow' | 'recovered' | 'unknown' {
  if (snapshot.state !== 'available' || !snapshot.online || snapshot.estimateSource === 'app-round-trip') return 'unknown';
  const type = snapshot.effectiveType?.toLowerCase();
  if (type === 'slow-2g' || type === '2g' || (snapshot.downlinkMbps !== null && snapshot.downlinkMbps <= 0.5)) return 'slow';
  if (type === '3g' || type === '4g' || (snapshot.downlinkMbps !== null && snapshot.downlinkMbps > 0.5)) return 'recovered';
  return 'unknown';
}

/** Opt-in switching for first-party playlists with a separate authorized audio stream. */
export function useAutomaticAudioFallback({ sourceUrl, available, accountMode, qualityMode, network, select }: {
  sourceUrl: string | null;
  available: boolean;
  accountMode: DataSaverMode;
  qualityMode: WebHlsQualitySelection;
  network: NetworkQualitySnapshot;
  select(mode: WebHlsQualitySelection): void;
}) {
  const [enabled, setEnabled] = useState(false);
  const active = useRef(false);
  const connection = connectionState(network);

  useEffect(() => { active.current = false; }, [sourceUrl]);

  useEffect(() => {
    if (accountMode === 'audio-only' && active.current) {
      active.current = false;
      setEnabled(false);
      select('account');
      return;
    }
    if (!enabled || !available || accountMode === 'audio-only') return;
    if (active.current && qualityMode === 'account') {
      // The audio switch failed and the player recovered to video.
      active.current = false;
      setEnabled(false);
      return;
    }
    if (!active.current && qualityMode === 'account' && connection === 'slow') {
      const timer = window.setTimeout(() => {
        active.current = true;
        select('audio-only');
      }, SLOW_CONNECTION_MS);
      return () => window.clearTimeout(timer);
    }
    if (active.current && qualityMode === 'audio-only' && connection === 'recovered') {
      const timer = window.setTimeout(() => {
        active.current = false;
        select('account');
      }, RECOVERY_MS);
      return () => window.clearTimeout(timer);
    }
  }, [enabled, available, accountMode, qualityMode, connection, select]);

  const changeEnabled = useCallback((next: boolean) => {
    if (next && qualityMode !== 'account' && !active.current) select('account');
    if (!next && active.current) {
      active.current = false;
      select('account');
    }
    setEnabled(next);
  }, [qualityMode, select]);

  const cancelForManualSelection = useCallback(() => {
    active.current = false;
    setEnabled(false);
  }, []);

  return { enabled, changeEnabled, cancelForManualSelection };
}
