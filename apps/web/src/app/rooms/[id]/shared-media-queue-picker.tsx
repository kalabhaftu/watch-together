'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { FolderVideoIcon, PlayIcon, PlusSignIcon, Refresh01Icon } from '@hugeicons/core-free-icons';
import { browserPlaybackMediaType } from '../../../../../../packages/contracts/media-library';
import type { QueueItem } from '../../playback-contracts';
import { MediaLibraryError, loadMediaLibrary } from '../../media-library/media-library-client';
import type { MediaAsset } from '../../media-library/media-library-contract';
import { useRoomShareProcessing } from '../../media-library/use-room-share-processing';
import { RoomRequestError } from '../../room-request';
import { queueRoomMediaAsset } from './room-media-client';
import { useAutoDismiss } from './use-auto-dismiss';
import styles from './shared-media-queue-picker.module.css';

type LoadState = 'idle' | 'loading' | 'ready' | 'error';
type QueueAction = 'play' | 'queue';
const FILE_SIZE_FORMATTER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

type Props = {
  roomId: string;
  active: boolean;
  isOwner: boolean;
  busy: boolean;
  queueMode?: boolean;
  onAdded(item: QueueItem, action: QueueAction): void;
};

function errorText(error: unknown): string {
  if (error instanceof RoomRequestError || error instanceof MediaLibraryError) return error.message;
  return 'The media library could not be loaded. Try again.';
}

function formatFileSize(bytes: number): string {
  if (bytes < 1_000) return '<1\u00a0KB';
  if (bytes < 1_000_000) return `${FILE_SIZE_FORMATTER.format(bytes / 1_000)}\u00a0KB`;
  return `${FILE_SIZE_FORMATTER.format(bytes / 1_000_000)}\u00a0MB`;
}

export function SharedMediaQueuePicker({ roomId, active, isOwner, busy, queueMode = false, onAdded }: Props) {
  const [items, setItems] = useState<MediaAsset[]>([]);
  const [state, setState] = useState<LoadState>('idle');
  const [message, setMessage] = useState('');
  useAutoDismiss(state === 'error' ? null : message, () => setMessage(''), 8_000);
  const [adding, setAdding] = useState<{ id: string; action: QueueAction } | null>(null);
  const requestInFlightRef = useRef(false);
  const processing = useRoomShareProcessing(active
    ? items.filter((item) => !browserPlaybackMediaType(item.fileName)).map((item) => item.id)
    : []);
  const refreshProcessing = processing.refresh;

  const load = useCallback(async () => {
    if (requestInFlightRef.current) return;
    requestInFlightRef.current = true;
    setState('loading');
    setMessage('');
    try {
      const assets = await loadMediaLibrary();
      setItems(assets);
      refreshProcessing();
      setState('ready');
    } catch (error) {
      setMessage(errorText(error));
      setState('error');
    } finally {
      requestInFlightRef.current = false;
    }
  }, [refreshProcessing]);

  useEffect(() => {
    if (active && state === 'idle') void load();
  }, [active, load, state]);

  const add = useCallback(async (asset: MediaAsset, action: QueueAction) => {
    if (busy || adding) return;
    setAdding({ id: asset.id, action });
    setMessage('');
    try {
      const item = await queueRoomMediaAsset(roomId, asset.id);
      onAdded(item, action);
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setAdding(null);
    }
  }, [adding, busy, onAdded, roomId]);

  if (!isOwner) return null;

  const playableItems = items.filter((item) => browserPlaybackMediaType(item.fileName) || processing.states[item.id] === 'ready');
  const checking = Object.values(processing.states).some((state) => state === 'checking' || state === 'processing');

  return (
    <section className={styles.picker} aria-labelledby={`shared-media-title-${roomId}`}>
      <div className={styles.heading}>
        <HugeiconsIcon icon={FolderVideoIcon} size={20} aria-hidden />
        <div>
          <h3 id={`shared-media-title-${roomId}`}>Media library</h3>
          <p>Play an upload now or add it to the queue.</p>
        </div>
        {state === 'ready' ? (
          <button className={styles.refresh} type="button" disabled={busy || adding !== null} onClick={() => void load()} aria-label="Refresh uploads" title="Refresh uploads">
            <HugeiconsIcon icon={Refresh01Icon} size={18} aria-hidden />
          </button>
        ) : null}
      </div>

      {state === 'idle' || state === 'loading' ? (
        <p className={styles.status} role="status">Loading uploads…</p>
      ) : null}

      {state === 'error' ? (
        <div className={styles.empty} role="status">
          <p>{message}</p>
          <button className="button-secondary" type="button" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : null}

      {state === 'ready' && checking ? (
        <p className={styles.status} role="status">Checking or preparing processed uploads…</p>
      ) : null}

      {state === 'ready' && playableItems.length === 0 && !checking ? (
        <div className={styles.empty}>
          <p>No playable uploads yet.</p>
          <Link className="button-secondary" href="/media-library">
            Open media library
          </Link>
        </div>
      ) : null}

      {state === 'ready' && playableItems.length > 0 ? (
        <ul className={styles.list}>
          {playableItems.map((item) => {
            const itemAction = adding?.id === item.id ? adding.action : null;
            return (
              <li className={styles.row} key={item.id}>
                <div className={styles.file}>
                  <strong title={item.fileName}>{item.fileName}</strong>
                  <span>{formatFileSize(item.fileSizeBytes)}</span>
                </div>
                <div className={styles.actions}>
                  <button
                    className={queueMode ? 'button-primary' : 'button-secondary'}
                    type="button"
                    disabled={busy || adding !== null}
                    aria-busy={itemAction === 'queue'}
                    onClick={() => void add(item, 'queue')}
                  >
                    <HugeiconsIcon icon={PlusSignIcon} size={16} aria-hidden />
                    {itemAction === 'queue' ? 'Adding…' : 'Add to queue'}
                  </button>
                  <button
                    className={queueMode ? 'button-secondary' : 'button-primary'}
                    type="button"
                    disabled={busy || adding !== null}
                    aria-busy={itemAction !== null}
                    onClick={() => void add(item, 'play')}
                  >
                    <HugeiconsIcon icon={PlayIcon} size={16} aria-hidden />
                    {itemAction === 'play' ? 'Starting…' : itemAction === 'queue' ? 'Adding…' : 'Play now'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      {message && state !== 'error' ? <p className={styles.error} role="alert">{message}</p> : null}
    </section>
  );
}
