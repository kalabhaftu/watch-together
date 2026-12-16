'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { MediaAsset, MediaUploadSession } from './media-library-contract';
import { waitForMediaUpload } from './media-library-client';

type MutableRef<T> = { current: T };
type ActiveUpload = {
  id: string | null;
  accountId: string;
  controller: AbortController;
  phase: 'uploading' | 'processing';
} | null;

type CompletionPollingOptions = {
  uploads: MediaUploadSession[];
  mountedRef: MutableRef<boolean>;
  activeUploadRef: MutableRef<ActiveUpload>;
  accountIdRef: MutableRef<string | null>;
  onCompleted(uploadId: string, item: MediaAsset): void;
  onFailure(cause: unknown, ownerId: string): void;
};

export function useMediaUploadCompletionPolling({
  uploads,
  mountedRef,
  activeUploadRef,
  accountIdRef,
  onCompleted,
  onFailure,
}: CompletionPollingOptions) {
  const controllersRef = useRef(new Map<string, AbortController>());

  const abort = useCallback((uploadId: string) => {
    const controller = controllersRef.current.get(uploadId);
    if (!controller) return;
    controller.abort();
    controllersRef.current.delete(uploadId);
  }, []);

  const abortAll = useCallback(() => {
    for (const controller of controllersRef.current.values()) controller.abort();
    controllersRef.current.clear();
  }, []);

  useEffect(() => {
    const processingIds = new Set(uploads
      .filter((upload) => upload.completionState === 'processing')
      .map((upload) => upload.id));

    for (const uploadId of controllersRef.current.keys()) {
      if (!processingIds.has(uploadId)) abort(uploadId);
    }

    const uploadOwnerId = accountIdRef.current;
    if (!uploadOwnerId) return;
    for (const upload of uploads) {
      if (upload.completionState !== 'processing' || activeUploadRef.current?.id === upload.id ||
        controllersRef.current.has(upload.id)) continue;
      const controller = new AbortController();
      controllersRef.current.set(upload.id, controller);
      void waitForMediaUpload(upload.id, controller.signal)
        .then((item) => {
          if (!mountedRef.current || controller.signal.aborted || accountIdRef.current !== uploadOwnerId) return;
          onCompleted(upload.id, item);
        })
        .catch((cause) => {
          if (!mountedRef.current || controller.signal.aborted || accountIdRef.current !== uploadOwnerId) return;
          onFailure(cause, uploadOwnerId);
        })
        .finally(() => {
          if (controllersRef.current.get(upload.id) === controller) controllersRef.current.delete(upload.id);
        });
    }
  }, [abort, accountIdRef, activeUploadRef, mountedRef, onCompleted, onFailure, uploads]);

  useEffect(() => abortAll, [abortAll]);

  return useMemo(() => ({ abort, abortAll }), [abort, abortAll]);
}
