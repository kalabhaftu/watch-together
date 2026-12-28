import { useRef, useState, type DragEvent } from 'react';
import libraryStyles from './media-library.module.css';
import styles from './media-upload-drop-zone.module.css';

function containsFiles(transfer: DataTransfer): boolean {
  return Array.from(transfer.types).includes('Files');
}

export function MediaUploadDropZone({ disabled, onChoose, onFile }: {
  disabled: boolean;
  onChoose(): void;
  onFile(file: File): void;
}) {
  const depth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');

  function enter(event: DragEvent<HTMLDivElement>) {
    if (!containsFiles(event.dataTransfer)) return;
    event.preventDefault();
    depth.current += 1;
    if (!disabled) setDragging(true);
  }

  function leave(event: DragEvent<HTMLDivElement>) {
    if (!containsFiles(event.dataTransfer)) return;
    depth.current = Math.max(0, depth.current - 1);
    if (depth.current === 0) setDragging(false);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    if (!containsFiles(event.dataTransfer)) return;
    event.preventDefault();
    depth.current = 0;
    setDragging(false);
    setError('');
    if (disabled) return;
    const files = Array.from(event.dataTransfer.files);
    if (files.length !== 1 || files[0]!.size === 0) {
      setError('Drop one video file at a time. Folders and empty files are not supported.');
      return;
    }
    onFile(files[0]!);
  }

  return (
    <div
      className={`${styles.zone} ${dragging ? styles.dragging : ''}`}
      onDragEnter={enter}
      onDragLeave={leave}
      onDragOver={(event) => {
        if (!containsFiles(event.dataTransfer)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
      }}
      onDrop={drop}
    >
      <span>Drop a video here to upload it to your private library.</span>
      <button className={libraryStyles.secondaryButton} type="button" disabled={disabled} onClick={onChoose}>
        Choose a video
      </button>
      {error ? <p className={libraryStyles.error} role="alert">{error}</p> : null}
    </div>
  );
}
