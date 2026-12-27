'use client';

import { useState } from 'react';
import type { PlaybackSource } from '../../playback-contracts';

type LocalFileSourcePickerProps = {
  isOwner: boolean;
  busy: boolean;
  currentSource: PlaybackSource | null;
  currentTitle: string | null;
  selectedSource: PlaybackSource | null;
  fileName: string;
  fingerprinting: boolean;
  error: string;
  isMatchingFile: boolean;
  queueMode?: boolean;
  onFileSelected(file: File | null): void;
  onClear(): void;
  onReturnToPlayer(): void;
  onShare(source: PlaybackSource, title: string): void;
  onQueue(source: Extract<PlaybackSource, { kind: 'local-file' }>, title: string): Promise<void>;
};

export function LocalFileSourcePicker({
  isOwner,
  busy,
  currentSource,
  currentTitle,
  selectedSource,
  fileName,
  fingerprinting,
  error,
  isMatchingFile,
  queueMode = false,
  onFileSelected,
  onClear,
  onReturnToPlayer,
  onShare,
  onQueue,
}: LocalFileSourcePickerProps) {
  const [title, setTitle] = useState(() => Array.from(fileName).slice(0, 120).join(''));
  const [queueing, setQueueing] = useState(false);
  const isLocalFileRoomSource = currentSource?.kind === 'local-file';
  if (!isOwner && !isLocalFileRoomSource) return null;

  const status = fingerprinting
    ? 'Checking a small sample of the selected file…'
    : error
      ? error
      : isLocalFileRoomSource && isMatchingFile
        ? 'Matching file is ready on this device.'
        : isLocalFileRoomSource && selectedSource
          ? 'This file does not match the room source. Choose the same video file used by the host.'
          : isLocalFileRoomSource
            ? 'Choose the same video file used by the host to watch on this device.'
            : selectedSource
              ? 'Fingerprint ready. The file name and room title are shared with members. The file path and video bytes stay on this device.'
              : 'Select a local video to share synchronized playback without uploading it.';

  return (
    <div className="local-file-source-picker" aria-label="Local video file">
      <div className="local-file-source-copy">
        <strong>{isLocalFileRoomSource ? 'Match this room’s local video' : 'Share a local video file'}</strong>
        {isLocalFileRoomSource && (currentSource.fileName || currentTitle) && <span>Room video: {currentSource.fileName || currentTitle}</span>}
        <span role="status" aria-live="polite">{status}</span>
        {fileName ? <small>Selected on this device: {fileName}</small> : null}
      </div>
      <div className="local-file-source-actions">
        <label className="button-secondary local-file-select-button">
          {fingerprinting ? 'Checking file…' : 'Choose video file'}
          <input
            type="file"
            accept="video/*"
            disabled={busy || fingerprinting}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0] ?? null;
              if (file && isOwner) setTitle(Array.from(file.name).slice(0, 120).join(''));
              onFileSelected(file);
              event.currentTarget.value = '';
            }}
          />
        </label>
        {fileName ? <button className="text-button" type="button" onClick={onClear} disabled={busy || fingerprinting}>Clear file</button> : null}
        {isLocalFileRoomSource && isMatchingFile && (
          <button className="button-primary" type="button" onClick={onReturnToPlayer}>Return to player</button>
        )}
        {isOwner && selectedSource?.kind === 'local-file' ? (
          <>
            <button
              className={queueMode ? 'button-secondary' : 'button-primary'}
              type="button"
              disabled={busy || fingerprinting || queueing}
              onClick={() => {
                onShare(selectedSource, title.trim() || Array.from(fileName).slice(0, 120).join('') || 'Local video');
              }}
            >
              Play this file in room
            </button>
            <button
              className={queueMode ? 'button-primary' : 'button-secondary'}
              type="button"
              disabled={busy || fingerprinting || queueing}
              onClick={() => {
                setQueueing(true);
                void onQueue(selectedSource, title.trim() || Array.from(fileName).slice(0, 120).join('') || 'Local video').finally(() => setQueueing(false));
              }}
            >
              {queueing ? 'Adding…' : 'Add to queue'}
            </button>
          </>
        ) : null}
      </div>
      {isOwner ? (
        <label className="local-file-title-label" htmlFor="local-playback-title">
          Room title shown to members
          <input id="local-playback-title" type="text" maxLength={120} value={title} onChange={(event) => setTitle(event.currentTarget.value)} disabled={busy} />
        </label>
      ) : null}
      <p className="field-hint">
        Play this file to replace the current video, or add it to the queue for later. The file name, room title and sampled fingerprint are shared. Video bytes and the file path stay on this device.
      </p>
    </div>
  );
}
