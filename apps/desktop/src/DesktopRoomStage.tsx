import { lazy, Suspense } from 'react';
import type { useDesktopPlaybackSettings } from './useDesktopPlaybackSettings';
import { useDesktopRoomAudio } from './useDesktopRoomAudio';
import { DesktopSharedBrowserSession } from './DesktopSharedBrowserSession';
import type { RoomMember } from './desktop-contracts';

const DesktopPlayback = lazy(() => import('./DesktopPlayback').then(({ DesktopPlayback }) => ({ default: DesktopPlayback })));
const DesktopRoomVoice = lazy(() => import('./DesktopRoomVoice').then(({ DesktopRoomVoice }) => ({ default: DesktopRoomVoice })));

export function DesktopRoomStage({ roomId, role, accountId, ownerId, members, playbackSettings }: {
  roomId: string;
  role: string;
  accountId: string;
  ownerId: string;
  members: RoomMember[];
  playbackSettings: ReturnType<typeof useDesktopPlaybackSettings>;
}) {
  const voice = useDesktopRoomAudio(roomId);
  const localIdentity = voice.room?.localParticipant.identity;
  const remoteSpeaking = voice.state === 'connected' && localIdentity !== undefined &&
    [...voice.activeSpeakerIdentities].some((identity) => identity !== localIdentity);
  return (
    <div className="desktop-room-stage">
      <Suspense fallback={<p className="desktop-room-loading" role="status">Loading player…</p>}>
        <DesktopPlayback roomId={roomId} role={role} accountId={accountId} ownerId={ownerId} playbackSettings={playbackSettings}
          voiceConnected={voice.state === 'connected'} remoteSpeaking={remoteSpeaking} />
      </Suspense>
      <Suspense fallback={<p className="desktop-room-loading" role="status">Loading call controls…</p>}>
        <DesktopRoomVoice voice={voice} accountId={accountId} accountQualityMode={playbackSettings.dataSaverMode}
          accountQualityLoading={playbackSettings.loading} />
      </Suspense>
      <DesktopSharedBrowserSession key={`${roomId}:${accountId}`} roomId={roomId} isOwner={role === 'owner'}
        ownerId={ownerId} accountId={accountId} members={members} />
    </div>
  );
}
