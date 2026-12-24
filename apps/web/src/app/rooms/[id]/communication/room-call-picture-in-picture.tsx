'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Cancel01Icon,
  Maximize01Icon,
  MoveIcon,
  Refresh01Icon,
  Resize01Icon,
} from '@hugeicons/core-free-icons';
import type { LocalVideoTrack, RemoteVideoTrack } from 'livekit-client';
import { RoomVideoTrack } from './room-video-track';
import { useConnectedCall, useRoomCall } from './room-call-context';
import styles from './room-call-stage.module.css';

type PictureInPictureTile = {
  key: string;
  kind: 'camera' | 'screen';
  track: LocalVideoTrack | RemoteVideoTrack;
  label: string;
  fit: 'contain' | 'cover';
};

type PictureInPicturePlacement = {
  left: number;
  top: number;
  width: number;
  height: number;
};

type PictureInPictureContainer = { width: number; height: number };

type PictureInPictureSession = {
  pointerId: number;
  startX: number;
  startY: number;
  origin: PictureInPicturePlacement;
};

type PictureInPictureSessionRef = { current: PictureInPictureSession | null };

const PIP_INSET = 8;
const PIP_MIN_WIDTH = 200;
const PIP_MIN_HEIGHT = 160;
const PIP_KEYBOARD_STEP = 10;
const PIP_KEYBOARD_SHIFT_STEP = 40;

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function clampPlacement(
  placement: PictureInPicturePlacement,
  container: PictureInPictureContainer,
): PictureInPicturePlacement {
  const availableWidth = Math.max(0, container.width - PIP_INSET * 2);
  const availableHeight = Math.max(0, container.height - PIP_INSET * 2);
  const minWidth = Math.min(PIP_MIN_WIDTH, availableWidth);
  const minHeight = Math.min(PIP_MIN_HEIGHT, availableHeight);
  const width = clampNumber(placement.width, minWidth, Math.max(minWidth, availableWidth));
  const height = clampNumber(placement.height, minHeight, Math.max(minHeight, availableHeight));
  const maxLeft = Math.max(PIP_INSET, container.width - PIP_INSET - width);
  const maxTop = Math.max(PIP_INSET, container.height - PIP_INSET - height);
  return {
    left: clampNumber(placement.left, PIP_INSET, maxLeft),
    top: clampNumber(placement.top, PIP_INSET, maxTop),
    width,
    height,
  };
}

export function RoomCallPictureInPicture({
  ownerId,
  active,
  onOpenCallMedia,
}: {
  ownerId: string;
  active: boolean;
  onOpenCallMedia(): void;
}) {
  const call = useRoomCall();
  const connected = useConnectedCall();
  const selectedKey = call.pictureInPictureKey;
  const closePictureInPicture = call.closePictureInPicture;
  const [placement, setPlacement] = useState<PictureInPicturePlacement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const dragSessionRef = useRef<PictureInPictureSession | null>(null);
  const resizeSessionRef = useRef<PictureInPictureSession | null>(null);

  const readMeasuredPlacement = useCallback((): {
    placement: PictureInPicturePlacement;
    container: PictureInPictureContainer;
  } | null => {
    const section = sectionRef.current;
    const container = section?.parentElement;
    if (!section || !container) return null;
    const containerRect = container.getBoundingClientRect();
    const sectionRect = section.getBoundingClientRect();
    const containerSize = { width: container.clientWidth, height: container.clientHeight };
    return {
      placement: clampPlacement(
        {
          left: sectionRect.left - containerRect.left - container.clientLeft,
          top: sectionRect.top - containerRect.top - container.clientTop,
          width: sectionRect.width,
          height: sectionRect.height,
        },
        containerSize,
      ),
      container: containerSize,
    };
  }, []);

  const beginSession = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>, sessionRef: PictureInPictureSessionRef) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const measured = readMeasuredPlacement();
      if (!measured) return;
      sessionRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        origin: measured.placement,
      };
      setPlacement(measured.placement);
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [readMeasuredPlacement],
  );

  const updateSession = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>, mode: 'move' | 'resize') => {
      const session = mode === 'move' ? dragSessionRef.current : resizeSessionRef.current;
      if (!session || session.pointerId !== event.pointerId) return;
      const container = sectionRef.current?.parentElement;
      if (!container) return;
      const dx = event.clientX - session.startX;
      const dy = event.clientY - session.startY;
      const draft =
        mode === 'move'
          ? { ...session.origin, left: session.origin.left + dx, top: session.origin.top + dy }
          : { ...session.origin, width: session.origin.width + dx, height: session.origin.height + dy };
      setPlacement(
        clampPlacement(draft, { width: container.clientWidth, height: container.clientHeight }),
      );
    },
    [],
  );

  const endSession = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>, sessionRef: PictureInPictureSessionRef) => {
      const session = sessionRef.current;
      if (!session || session.pointerId !== event.pointerId) return;
      sessionRef.current = null;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    },
    [],
  );

  const clearSession = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>, sessionRef: PictureInPictureSessionRef) => {
      if (sessionRef.current?.pointerId === event.pointerId) sessionRef.current = null;
    },
    [],
  );

  const handleKeyboardPlacement = useCallback(
    (event: ReactKeyboardEvent<HTMLButtonElement>, mode: 'move' | 'resize') => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const measured = readMeasuredPlacement();
      if (!measured) return;
      if (event.key === 'Home') {
        event.preventDefault();
        setPlacement(null);
        return;
      }
      const step = event.shiftKey ? PIP_KEYBOARD_SHIFT_STEP : PIP_KEYBOARD_STEP;
      let next = measured.placement;
      switch (event.key) {
        case 'ArrowLeft':
          next = mode === 'move' ? { ...next, left: next.left - step } : { ...next, width: next.width - step };
          break;
        case 'ArrowRight':
          next = mode === 'move' ? { ...next, left: next.left + step } : { ...next, width: next.width + step };
          break;
        case 'ArrowUp':
          next = mode === 'move' ? { ...next, top: next.top - step } : { ...next, height: next.height - step };
          break;
        case 'ArrowDown':
          next = mode === 'move' ? { ...next, top: next.top + step } : { ...next, height: next.height + step };
          break;
        default:
          return;
      }
      event.preventDefault();
      setPlacement(clampPlacement(next, measured.container));
    },
    [readMeasuredPlacement],
  );
  const localIdentity = call.audio.room?.localParticipant.identity ?? null;
  const tiles = useMemo(() => {
    const result: PictureInPictureTile[] = [];
    if (!connected) return result;

    const add = (
      key: string,
      kind: PictureInPictureTile['kind'],
      track: LocalVideoTrack | RemoteVideoTrack,
      label: string,
    ) => {
      result.push({ key, kind, track, label, fit: kind === 'screen' ? 'contain' : 'cover' });
    };

    const screen = connected.screen.screenShare;
    if (screen.previewTrack && screen.phase !== 'off') {
      add('local-screen', 'screen', screen.previewTrack, 'Your shared screen');
    }
    for (const entry of screen.remoteScreenTracks) {
      add(`screen:${entry.key}`, 'screen', entry.track, `${entry.participantName} · Screen`);
    }

    const camera = connected.camera.camera;
    if (camera.cameraEnabled && camera.localCameraTrack) {
      add('local-camera', 'camera', camera.localCameraTrack, 'Your camera');
    }
    for (const entry of connected.camera.remoteCameraTracks) {
      add(`camera:${entry.key}`, 'camera', entry.track, entry.participantName);
    }

    return result;
  }, [connected, localIdentity, ownerId]);
  const selectedTile = selectedKey ? tiles.find((tile) => tile.key === selectedKey) ?? null : null;
  const visible = active && selectedTile !== null;

  useEffect(() => {
    if (selectedKey && !selectedTile && connected) closePictureInPicture();
  }, [closePictureInPicture, connected, selectedKey, selectedTile]);

  useEffect(() => {
    if (!visible) return;
    const section = sectionRef.current;
    const container = section?.parentElement;
    if (!section || !container) return;
    const clampToContainer = () => {
      const containerSize = { width: container.clientWidth, height: container.clientHeight };
      setPlacement((current) => {
        if (!current) return current;
        const next = clampPlacement(current, containerSize);
        return next.left === current.left &&
          next.top === current.top &&
          next.width === current.width &&
          next.height === current.height
          ? current
          : next;
      });
    };
    clampToContainer();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(clampToContainer);
    observer.observe(container);
    return () => observer.disconnect();
  }, [visible]);

  if (!visible || !selectedTile) return null;

  return (
    <section
      ref={sectionRef}
      className={styles.pictureInPicture}
      style={
        placement
          ? { left: placement.left, top: placement.top, width: placement.width, height: placement.height }
          : undefined
      }
      data-positioned={placement ? 'true' : 'false'}
      aria-label={`Call picture in picture: ${selectedTile.label}`}
    >
      <header className={styles.pictureInPictureHeader}>
        <button
          type="button"
          className={styles.pictureInPictureDragHandle}
          aria-label="Move call picture in picture. Use arrow keys to move, Shift plus arrow keys for larger steps, and Home to reset."
          title="Drag to move · Arrow keys move · Shift for larger steps · Home resets"
          onPointerDown={(event) => beginSession(event, dragSessionRef)}
          onPointerMove={(event) => updateSession(event, 'move')}
          onPointerUp={(event) => endSession(event, dragSessionRef)}
          onPointerCancel={(event) => endSession(event, dragSessionRef)}
          onLostPointerCapture={(event) => clearSession(event, dragSessionRef)}
          onKeyDown={(event) => handleKeyboardPlacement(event, 'move')}
        >
          <HugeiconsIcon icon={MoveIcon} size={14} aria-hidden />
          <strong>{selectedTile.label}</strong>
        </button>
        <div className={styles.pictureInPictureHeaderActions}>
          {placement ? (
            <button
              type="button"
              aria-label="Reset call picture in picture position and size"
              title="Reset position and size"
              onClick={() => setPlacement(null)}
            >
              <HugeiconsIcon icon={Refresh01Icon} size={15} aria-hidden />
            </button>
          ) : null}
          <button
            type="button"
            aria-label="Open full call media"
            title="Open call media"
            onClick={onOpenCallMedia}
          >
            <HugeiconsIcon icon={Maximize01Icon} size={16} aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Close call picture in picture"
            title="Close picture in picture"
            onClick={closePictureInPicture}
          >
            <HugeiconsIcon icon={Cancel01Icon} size={17} aria-hidden />
          </button>
        </div>
      </header>
      <div className={styles.pictureInPictureGrid} data-count={1}>
        <div className={styles.pictureInPictureTile}>
          <RoomVideoTrack
            track={selectedTile.track}
            label={selectedTile.label}
            muted
            fit={selectedTile.fit}
          />
        </div>
      </div>
      <button
        type="button"
        className={styles.pictureInPictureResizeHandle}
        aria-label="Resize call picture in picture. Use arrow keys to resize, Shift plus arrow keys for larger steps, and Home to reset."
        title="Drag to resize · Arrow keys resize · Shift for larger steps"
        onPointerDown={(event) => beginSession(event, resizeSessionRef)}
        onPointerMove={(event) => updateSession(event, 'resize')}
        onPointerUp={(event) => endSession(event, resizeSessionRef)}
        onPointerCancel={(event) => endSession(event, resizeSessionRef)}
        onLostPointerCapture={(event) => clearSession(event, resizeSessionRef)}
        onKeyDown={(event) => handleKeyboardPlacement(event, 'resize')}
      >
        <HugeiconsIcon icon={Resize01Icon} size={14} aria-hidden />
      </button>
    </section>
  );
}
