import { useEffect, useRef, useState } from 'react';
import { getCurrentWebview } from '@tauri-apps/api/webview';

type DesktopMediaLibraryDropZoneProps = {
  disabled: boolean;
  preparing: boolean;
  onDropPath(path: string): void;
  onError(message: string): void;
};

export function DesktopMediaLibraryDropZone({ disabled, preparing, onDropPath, onError }: DesktopMediaLibraryDropZoneProps) {
  const [dragging, setDragging] = useState(false);
  const callbacksRef = useRef({ disabled, onDropPath, onError });
  callbacksRef.current = { disabled, onDropPath, onError };

  useEffect(() => {
    let stopped = false;
    let unlisten: (() => void) | null = null;
    try {
      void getCurrentWebview().onDragDropEvent((event) => {
        if (stopped) return;
        if (event.payload.type === 'enter') {
          setDragging(true);
          return;
        }
        if (event.payload.type === 'leave') {
          setDragging(false);
          return;
        }
        if (event.payload.type !== 'drop') return;
        setDragging(false);
        const callbacks = callbacksRef.current;
        if (callbacks.disabled) {
          callbacks.onError('Wait for the current media-library action to finish before starting another upload.');
          return;
        }
        if (event.payload.paths.length !== 1) {
          callbacks.onError('Drop one video file at a time.');
          return;
        }
        const [path] = event.payload.paths;
        if (!path) {
          callbacks.onError('The dropped file could not be read. Try dropping it again.');
          return;
        }
        callbacks.onDropPath(path);
      }).then((removeListener) => {
        if (stopped) void removeListener();
        else unlisten = removeListener;
      }).catch(() => {
        if (!stopped) callbacksRef.current.onError('File drop is available in the installed Watch desktop app.');
      });
    } catch {
      callbacksRef.current.onError('File drop is available in the installed Watch desktop app.');
    }

    return () => {
      stopped = true;
      if (unlisten) void unlisten();
    };
  }, []);

  return (
    <section className={`desktop-media-drop-zone${dragging && !disabled ? ' is-dragging' : ''}${disabled ? ' is-disabled' : ''}`} aria-label="Add a video to your private library">
      <span className="desktop-media-drop-icon" aria-hidden="true">⇩</span>
      <div>
      <strong>{preparing ? 'Preparing video…' : disabled ? 'Media-library action in progress' : 'Drop a video to upload or resume'}</strong>
      <p>{preparing ? 'Watch is checking the file and calculating its SHA-256 before upload. Large files may take a while.' : 'Drag one MP4, M4V, MOV, WebM, or MKV file into this desktop window from your file manager. Transfers use bounded native chunks.'}</p>
      </div>
      <span className="desktop-media-drop-state" role="status" aria-live="polite">
        {preparing ? 'Hashing in native code…' : dragging && !disabled ? 'Release to start the upload' : disabled ? 'Finish the current action first' : 'One file at a time · up to 2 GiB'}
      </span>
    </section>
  );
}
