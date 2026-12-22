'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Cancel01Icon, Maximize01Icon, PictureInPictureIcon } from '@hugeicons/core-free-icons';
import type { LocalVideoTrack, RemoteVideoTrack } from 'livekit-client';
import { RoomVideoTrack } from './room-video-track';
import { useConnectedCall, useRoomCall } from './room-call-context';
import styles from './room-call-stage.module.css';

type PictureInPictureTile = {
  key: string;
  kind: 'camera' | 'screen';
  track: LocalVideoTrack | RemoteVideoTrack;
  label: string;
  isLocal: boolean;
  isHost: boolean;
};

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
  const [open, setOpen] = useState(false);
  const previousKeysRef = useRef<string[]>([]);
  const localIdentity = call.audio.room?.localParticipant.identity ?? null;
  const tiles = useMemo(() => {
    const result: PictureInPictureTile[] = [];
    if (!connected) return result;

    const add = (
      key: string,
      kind: PictureInPictureTile['kind'],
      track: LocalVideoTrack | RemoteVideoTrack,
      label: string,
      participantId: string | null,
      isLocal: boolean,
    ) => {
      result.push({
        key,
        kind,
        track,
        label,
        isLocal,
        isHost: Boolean(participantId && participantId.toLowerCase() === ownerId.toLowerCase()),
      });
    };

    const screen = connected.screen.screenShare;
    if (screen.previewTrack && screen.phase !== 'off') {
      add('local-screen', 'screen', screen.previewTrack, 'Your shared screen', localIdentity, true);
    }
    for (const entry of screen.remoteScreenTracks) {
      add(`screen:${entry.key}`, 'screen', entry.track, `${entry.participantName} · Screen`, entry.participantId, false);
    }

    const camera = connected.camera.camera;
    if (camera.cameraEnabled && camera.localCameraTrack) {
      add('local-camera', 'camera', camera.localCameraTrack, 'Your camera', localIdentity, true);
    }
    for (const entry of connected.camera.remoteCameraTracks) {
      add(`camera:${entry.key}`, 'camera', entry.track, entry.participantName, entry.participantId, false);
    }

    return result.sort((left, right) => {
      const personRank = (tile: PictureInPictureTile) => tile.isHost ? 0 : tile.isLocal ? 1 : 2;
      return Number(left.kind === 'screen') - Number(right.kind === 'screen') || personRank(left) - personRank(right);
    });
  }, [connected, localIdentity, ownerId]);
  const tileSignature = tiles.map((tile) => tile.key).join('|');

  useEffect(() => {
    const previousKeys = previousKeysRef.current;
    const tileKeys = tileSignature ? tileSignature.split('|') : [];
    if (tileKeys.some((key) => !previousKeys.includes(key))) setOpen(true);
    previousKeysRef.current = tileKeys;
  }, [tileSignature]);

  if (!active || tiles.length === 0) return null;

  if (!open) {
    return (
      <button
        className={styles.pictureInPictureToggle}
        type="button"
        aria-label={`Show call picture in picture, ${tiles.length} media sources`}
        title="Show call media while watching"
        onClick={() => setOpen(true)}
      >
        <HugeiconsIcon icon={PictureInPictureIcon} size={17} aria-hidden />
        Call media · {tiles.length}
      </button>
    );
  }

  return (
    <section className={styles.pictureInPicture} aria-label="Call media picture in picture">
      <header className={styles.pictureInPictureHeader}>
        <strong>Call media · {tiles.length}</strong>
        <div>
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
            aria-label="Hide call picture in picture"
            title="Hide"
            onClick={() => setOpen(false)}
          >
            <HugeiconsIcon icon={Cancel01Icon} size={17} aria-hidden />
          </button>
        </div>
      </header>
      <div className={styles.pictureInPictureGrid} data-count={Math.min(tiles.length, 4)}>
        {tiles.slice(0, 4).map((tile) => (
          <div className={styles.pictureInPictureTile} key={tile.key}>
            <RoomVideoTrack
              track={tile.track}
              label={tile.label}
              muted
              fit={tile.kind === 'screen' ? 'contain' : 'cover'}
            />
            <span>{tile.label}</span>
          </div>
        ))}
      </div>
      {tiles.length > 4 ? (
        <button className={styles.pictureInPictureMore} type="button" onClick={onOpenCallMedia}>
          See all {tiles.length} in Call media
        </button>
      ) : null}
    </section>
  );
}
