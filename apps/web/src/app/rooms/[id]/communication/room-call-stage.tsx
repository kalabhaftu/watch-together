'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Maximize01Icon,
  MaximizeScreenIcon,
  Minimize01Icon,
  MinimizeScreenIcon,
  PictureInPictureIcon,
  VolumeHighIcon,
  VolumeMuteIcon,
} from '@hugeicons/core-free-icons';
import type { LocalVideoTrack, RemoteVideoTrack } from 'livekit-client';
import { RoomVideoTrack } from './room-video-track';
import { useConnectedCall, useRoomCall } from './room-call-context';
import styles from './room-call-stage.module.css';

type CallMediaTile = {
  key: string;
  kind: 'screen' | 'camera';
  track: LocalVideoTrack | RemoteVideoTrack;
  label: string;
  fit: 'contain' | 'cover';
  participantId: string | null;
  isLocal: boolean;
};

type WebkitFullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => void;
};

function tileRank(tile: CallMediaTile, ownerId: string): number {
  const isHost = Boolean(tile.participantId && tile.participantId.toLowerCase() === ownerId.toLowerCase());
  const person = isHost ? 0 : tile.isLocal ? 1 : 2;
  return (tile.kind === 'screen' ? 0 : 10) + person;
}

export function RoomCallStage({ ownerId, onShowPlayer }: { ownerId: string; onShowPlayer?: () => void }) {
  const call = useRoomCall();
  const connected = useConnectedCall();
  const { participantVolumes } = call;
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const previousTileKeysRef = useRef<Set<string>>(new Set());
  const localIdentity = call.audio.room?.localParticipant.identity ?? null;
  const tiles: CallMediaTile[] = [];

  if (connected) {
    const screenShare = connected.screen.screenShare;
    if (screenShare.previewTrack && screenShare.phase !== 'off') {
      tiles.push({
        key: 'local-screen',
        kind: 'screen',
        track: screenShare.previewTrack,
        label: screenShare.phase === 'previewing' ? 'Your screen preview' : 'Your shared screen',
        fit: 'contain',
        participantId: localIdentity,
        isLocal: true,
      });
    }
    for (const entry of screenShare.remoteScreenTracks) {
      tiles.push({
        key: `screen:${entry.key}`,
        kind: 'screen',
        track: entry.track,
        label: `${entry.participantName} · Screen`,
        fit: 'contain',
        participantId: entry.participantId,
        isLocal: false,
      });
    }
    const camera = connected.camera.camera;
    if (camera.cameraEnabled && camera.localCameraTrack) {
      tiles.push({
        key: 'local-camera',
        kind: 'camera',
        track: camera.localCameraTrack,
        label: 'Your camera',
        fit: 'cover',
        participantId: localIdentity,
        isLocal: true,
      });
    }
    for (const entry of connected.camera.remoteCameraTracks) {
      tiles.push({
        key: `camera:${entry.key}`,
        kind: 'camera',
        track: entry.track,
        label: entry.participantName,
        fit: 'cover',
        participantId: entry.participantId,
        isLocal: false,
      });
    }
  }

  const sortedTiles = [...tiles].sort((left, right) => tileRank(left, ownerId) - tileRank(right, ownerId));
  const focusedTile = focusedKey
    ? sortedTiles.find((tile) => tile.key === focusedKey) ?? null
    : null;

  useEffect(() => {
    if (focusedKey && !focusedTile) setFocusedKey(null);
  }, [focusedKey, focusedTile]);

  useEffect(() => {
    const currentKeys = new Set(sortedTiles.map((tile) => tile.key));
    const hasNewTile = [...currentKeys].some((key) => !previousTileKeysRef.current.has(key));
    previousTileKeysRef.current = currentKeys;
    if (hasNewTile && focusedKey) setFocusedKey(null);
  }, [focusedKey, sortedTiles]);

  const toggleFocus = useCallback((key: string) => {
    setFocusedKey((current) => (current === key ? null : key));
  }, []);

  const localScreenPreview = connected?.screen.screenShare.phase === 'previewing';
  const localScreenPublishing = connected?.screen.screenShare.phase === 'publishing';

  return (
    <section className={styles.stage} aria-label="Call media">
      <header className={styles.header}>
        <div>
          <strong>Call media</strong>
          <span>
            {!connected
              ? 'Call not joined'
              : sortedTiles.length > 0
                ? `${sortedTiles.length} media tile${sortedTiles.length === 1 ? '' : 's'}`
                : 'No camera or screen'}
          </span>
        </div>
        {focusedTile ? (
          <button type="button" className={styles.showAll} onClick={() => setFocusedKey(null)}>
            <HugeiconsIcon icon={Minimize01Icon} size={16} aria-hidden />
            Show all
          </button>
        ) : null}
      </header>
      {localScreenPreview || localScreenPublishing ? (
        <div className={styles.previewStatus} role="status" aria-live="polite">
          <span>
            {localScreenPublishing
              ? 'Starting your screen share…'
              : 'Your screen is private until you share it with the room.'}
          </span>
          <div className={styles.previewActions}>
            <button
              type="button"
              className="button-primary"
              disabled={localScreenPublishing || call.audio.state === 'reconnecting'}
              aria-busy={localScreenPublishing}
              onClick={() => void connected?.screen.screenShare.publishPreview()}
            >
              {localScreenPublishing ? 'Starting share…' : 'Share with room'}
            </button>
            <button
              type="button"
              className="button-secondary"
              disabled={localScreenPublishing}
              onClick={connected?.screen.screenShare.cancelPreview}
            >
              Cancel preview
            </button>
          </div>
        </div>
      ) : null}
      {connected?.screen.screenShare.error ? (
        <p className={styles.previewError} role="alert">
          {connected.screen.screenShare.error}
        </p>
      ) : null}
      {!connected ? (
        <div className={styles.empty}>
          <strong>No call media yet</strong>
          <span>Join the call or share a camera or screen to see it here.</span>
        </div>
      ) : sortedTiles.length === 0 ? (
        <div className={styles.empty}>
          <strong>Nothing is being shared</strong>
          <span>Cameras and shared screens from the call appear here.</span>
        </div>
      ) : (
        <div
          className={focusedTile ? styles.single : styles.grid}
          data-count={focusedTile ? 1 : sortedTiles.length}
        >
          {(focusedTile ? [focusedTile] : sortedTiles).map((tile) => {
            const remoteId = tile.isLocal ? null : tile.participantId;
            const audioMuted = remoteId ? (participantVolumes.volumes[remoteId] ?? 1) === 0 : false;
            return (
              <CallMediaTileCard
                key={tile.key}
                tile={tile}
                focused={focusedTile?.key === tile.key}
                audioMuted={audioMuted}
                pictureInPicture={call.pictureInPictureKey === tile.key}
                onTogglePictureInPicture={() => {
                  const opening = call.pictureInPictureKey !== tile.key;
                  call.togglePictureInPicture(tile.key);
                  if (opening) onShowPlayer?.();
                }}
                onToggleFocus={() => toggleFocus(tile.key)}
                onToggleMute={
                  remoteId
                    ? () => participantVolumes.setParticipantVolume(remoteId, audioMuted ? 1 : 0)
                    : undefined
                }
              />
            );
          })}
        </div>
      )}
    </section>
  );
}

function CallMediaTileCard({
  tile,
  focused,
  audioMuted,
  pictureInPicture,
  onTogglePictureInPicture,
  onToggleFocus,
  onToggleMute,
}: {
  tile: CallMediaTile;
  focused: boolean;
  audioMuted: boolean;
  pictureInPicture: boolean;
  onTogglePictureInPicture(): void;
  onToggleFocus(): void;
  onToggleMute?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    function sync() {
      setFullscreen(Boolean(containerRef.current && document.fullscreenElement === containerRef.current));
    }
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, []);

  const toggleFullscreen = useCallback(() => {
    const element = containerRef.current;
    if (!element) return;
    const webkitDocument = document as Document & { webkitFullscreenElement?: Element | null };
    if (document.fullscreenElement === element || webkitDocument.webkitFullscreenElement === element) {
      const exit =
        typeof document.exitFullscreen === 'function'
          ? document.exitFullscreen.bind(document)
          : (webkitDocument as Document & { webkitExitFullscreen?: () => Promise<void> | void }).webkitExitFullscreen?.bind(document);
      void exit?.();
      return;
    }
    const webkitElement = element as WebkitFullscreenElement;
    if (typeof element.requestFullscreen === 'function') {
      void element.requestFullscreen().catch(() => onToggleFocus());
      return;
    }
    if (typeof webkitElement.webkitRequestFullscreen === 'function') {
      webkitElement.webkitRequestFullscreen();
      return;
    }
    onToggleFocus();
  }, [onToggleFocus]);

  return (
    <figure
      ref={containerRef}
      className={styles.tile}
      data-kind={tile.kind}
      onDoubleClick={onToggleFocus}
    >
      <RoomVideoTrack track={tile.track} label={tile.label} muted fit={tile.fit} />
      <figcaption className={styles.label}>{tile.label}</figcaption>
      <div className={styles.controls}>
        {onToggleMute ? (
          <button
            type="button"
            className={styles.control}
            aria-label={`${audioMuted ? 'Unmute' : 'Mute'} ${tile.label}`}
            title={`${audioMuted ? 'Unmute' : 'Mute'} ${tile.label}`}
            aria-pressed={audioMuted}
            onClick={onToggleMute}
          >
            <HugeiconsIcon icon={audioMuted ? VolumeMuteIcon : VolumeHighIcon} size={16} aria-hidden />
          </button>
        ) : null}
        <button
          type="button"
          className={styles.control}
          aria-label={pictureInPicture ? `Close picture in picture for ${tile.label}` : `Picture in picture for ${tile.label}`}
          title={pictureInPicture ? 'Close picture in picture' : 'Picture in picture'}
          aria-pressed={pictureInPicture}
          onClick={onTogglePictureInPicture}
        >
          <HugeiconsIcon icon={PictureInPictureIcon} size={16} aria-hidden />
        </button>
        <button
          type="button"
          className={styles.control}
          aria-label={focused ? 'Show all call media' : `Enlarge ${tile.label}`}
          title={focused ? 'Show all call media' : `Enlarge ${tile.label}`}
          aria-pressed={focused}
          onClick={onToggleFocus}
        >
          <HugeiconsIcon icon={focused ? Minimize01Icon : Maximize01Icon} size={16} aria-hidden />
        </button>
        <button
          type="button"
          className={styles.control}
          aria-label={fullscreen ? `Exit fullscreen for ${tile.label}` : `Fullscreen ${tile.label}`}
          title={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          aria-pressed={fullscreen}
          onClick={toggleFullscreen}
        >
          <HugeiconsIcon
            icon={fullscreen ? MinimizeScreenIcon : MaximizeScreenIcon}
            size={16}
            aria-hidden
          />
        </button>
      </div>
    </figure>
  );
}
