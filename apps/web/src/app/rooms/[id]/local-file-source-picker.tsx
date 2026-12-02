'use client';

import { useState } from 'react';
import type { PlaybackSource } from '../../playback-contracts';

type LocalFileSourcePickerProps = {
  isOwner: boolean;
  busy: boolean;
  currentSource: PlaybackSource | null;
  selectedSource: PlaybackSource | null;
  fileName: string;
  fingerprinting: boolean;
  error: string;
  isMatchingFile: boolean;
  onFileSelected(file: File | null): void;
  onClear(): void;
  onShare(source: PlaybackSource, title: string): void;
};

export function LocalFileSourcePicker({
  isOwner,
  busy,
  currentSource,
  selectedSource,
  fileName,
  fingerprinting,
  error,
  isMatchingFile,
  onFileSelected,
  onClear,
  onShare,
}: LocalFileSourcePickerProps) {
  const [title, setTitle] = useState('Local video');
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
              ? 'Fingerprint ready. The file name, path, and video bytes stay on this device.'
              : 'Select a local video to share synchronized playback without uploading it.';

  return (
    <div className="local-file-source-picker" aria-label="Local video file">
      <div className="local-file-source-copy">
        <strong>{isLocalFileRoomSource ? 'Match this room’s local video' : 'Share a local video file'}</strong>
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
              onFileSelected(event.currentTarget.files?.[0] ?? null);
              event.currentTarget.value = '';
            }}
          />
        </label>
        {fileName ? <button className="text-button" type="button" onClick={onClear} disabled={busy || fingerprinting}>Clear file</button> : null}
        {isOwner && selectedSource?.kind === 'local-file' ? (
          <button
            className="button-primary"
            type="button"
            disabled={busy || fingerprinting}
            onClick={() => {
              onShare(selectedSource, title.trim() || 'Local video');
            }}
          >
            Share fingerprint with room
          </button>
        ) : null}
      </div>
      {isOwner ? (
        <label className="local-file-title-label" htmlFor="local-playback-title">
          Room title
          <input id="local-playback-title" type="text" maxLength={120} value={title} onChange={(event) => setTitle(event.currentTarget.value)} disabled={busy} />
        </label>
      ) : null}
      <p className="field-hint">The room receives a sampled fingerprint and playback controls. Video bytes are never uploaded; matching is a convenience check, not proof of identical content.</p>
    </div>
  );
}
