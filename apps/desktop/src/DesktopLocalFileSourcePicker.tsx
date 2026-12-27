import { useState } from 'react';
import type { PlaybackSource } from './desktop-playback-contracts';
import type { DesktopLocalFileSource } from './useDesktopLocalFilePlayback';

type DesktopLocalFileSourcePickerProps = {
  isOwner: boolean;
  busy: boolean;
  currentSource: PlaybackSource | null;
  selectedSource: DesktopLocalFileSource | null;
  fileName: string;
  fingerprinting: boolean;
  error: string;
  isMatchingFile: boolean;
  onFileSelected(file: File | null): void;
  onClear(): void;
  onShare(source: DesktopLocalFileSource, title: string): void;
};

export function DesktopLocalFileSourcePicker({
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
}: DesktopLocalFileSourcePickerProps) {
  const [title, setTitle] = useState('Local video');
  const isLocalFileRoomSource = currentSource?.kind === 'local-file';
  if (!isOwner && !isLocalFileRoomSource) return null;

  const status = fingerprinting
    ? 'Checking a small sample of the selected file…'
    : error
      ? error
      : isLocalFileRoomSource && isMatchingFile
        ? 'A matching file is ready on this device.'
        : isLocalFileRoomSource && selectedSource
          ? 'This file does not match the room source. Choose the same video file used by the host.'
          : isLocalFileRoomSource
            ? 'Choose the same video file used by the host to watch on this device.'
            : selectedSource
              ? 'Fingerprint ready. The file name and room title are shared. The path and video bytes stay on this device.'
              : 'Select a local video to share synchronized playback without uploading it.';

  return (
    <section className="desktop-local-file-picker" aria-label="Local video file">
      <div className="desktop-local-file-copy">
        <strong>{isLocalFileRoomSource ? 'Match this room’s local video' : 'Share a local video file'}</strong>
        {isLocalFileRoomSource && currentSource.fileName && <span>Room file: {currentSource.fileName}</span>}
        <span role="status" aria-live="polite">{status}</span>
        {fileName ? <small>Selected on this device: {fileName}</small> : null}
      </div>
      <div className="desktop-local-file-actions">
        <label className="secondary-button desktop-local-file-select">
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
        {isOwner && selectedSource ? (
          <button
            className="primary-button"
            type="button"
            disabled={busy || fingerprinting}
            onClick={() => onShare(selectedSource, title.trim() || 'Local video')}
          >
            Share fingerprint with room
          </button>
        ) : null}
      </div>
      {isOwner ? (
        <label className="desktop-local-file-title">
          Room title
          <input type="text" maxLength={120} value={title} onChange={(event) => setTitle(event.currentTarget.value)} disabled={busy} />
        </label>
      ) : null}
      <p className="desktop-local-file-hint">The file name, room title and sampled fingerprint are shared. The video file stays on this device. A fingerprint match does not prove the entire files are identical.</p>
    </section>
  );
}
