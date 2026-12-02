'use client';

import { useCallback, useState } from 'react';

type ParticipantVolumes = Record<string, number>;

function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 1;
  return Math.min(1, Math.max(0, volume));
}

export function useRoomParticipantVolumes(roomId: string) {
  const [state, setState] = useState<{ roomId: string; volumes: ParticipantVolumes }>(() => ({
    roomId,
    volumes: {},
  }));
  const volumes = state.roomId === roomId ? state.volumes : {};

  const setParticipantVolume = useCallback((participantId: string, volume: number) => {
    const normalizedVolume = clampVolume(volume);
    setState((current) => ({
      roomId,
      volumes: {
        ...(current.roomId === roomId ? current.volumes : {}),
        [participantId]: normalizedVolume,
      },
    }));
  }, [roomId]);

  return { volumes, setParticipantVolume };
}
