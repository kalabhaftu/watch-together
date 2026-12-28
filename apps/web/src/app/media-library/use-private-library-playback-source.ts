'use client';

import { useCallback, useEffect, useState } from 'react';
import { browserPlaybackMediaType } from '../../../../../packages/contracts/media-library';
import { loadMediaLibrary, loadMediaProcessing, MediaLibraryError } from './media-library-client';

type ProcessingState = 'checking' | 'active' | 'ready' | 'failed' | 'unavailable';
type ProcessingInfo = { assetId: string; state: ProcessingState; hasRenditions: boolean };
type AssetInfo = { assetId: string; fileName: string | null };

export function usePrivateLibraryPlaybackSource(assetId: string) {
  const [asset, setAsset] = useState<AssetInfo | null>(null);
  const [processing, setProcessing] = useState<ProcessingInfo | null>(null);
  const [originalOnlyFor, setOriginalOnlyFor] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    void loadMediaLibrary().then((items) => {
      if (current) setAsset({ assetId, fileName: items.find((item) => item.id === assetId)?.fileName ?? null });
    }).catch(() => {
      if (current) setAsset({ assetId, fileName: null });
    });
    return () => { current = false; };
  }, [assetId]);

  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;

    async function refresh(): Promise<void> {
      try {
        const status = await loadMediaProcessing(assetId);
        if (disposed) return;
        failures = 0;
        const active = ['waiting_capacity', 'queued', 'probing', 'cancel_requested'].includes(status.job.state);
        setProcessing({ assetId, state: active ? 'active' : status.job.state === 'ready' ? 'ready' : 'failed',
          hasRenditions: status.job.state === 'ready' && status.renditions.length > 0 });
        if (active) timer = setTimeout(() => void refresh(), 5_000);
      } catch (error) {
        if (disposed) return;
        if ((error instanceof MediaLibraryError && error.status === 404) || ++failures > 5) {
          setProcessing({ assetId, state: 'unavailable', hasRenditions: false });
        }
        else timer = setTimeout(() => void refresh(), 15_000);
      }
    }

    void refresh();
    return () => {
      disposed = true;
      if (timer) clearTimeout(timer);
    };
  }, [assetId]);

  const disableHls = useCallback(() => setOriginalOnlyFor(assetId), [assetId]);
  const retryHls = useCallback(() => setOriginalOnlyFor(null), []);
  const currentAsset = asset?.assetId === assetId ? asset : null;
  const currentProcessing = processing?.assetId === assetId ? processing : null;
  const originalPlayable = !!currentAsset?.fileName && !!browserPlaybackMediaType(currentAsset.fileName);
  const useHls = !!currentProcessing?.hasRenditions && originalOnlyFor !== assetId;
  return { fileName: currentAsset?.fileName ?? null, metadataLoaded: currentAsset !== null,
    processingState: currentProcessing?.state ?? 'checking', originalPlayable, useHls, disableHls, retryHls,
    hlsDisabled: originalOnlyFor === assetId && !!currentProcessing?.hasRenditions };
}
