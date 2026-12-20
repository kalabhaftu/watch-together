import { DesktopRoomRemoteAudio } from './DesktopRoomRemoteAudio';
import { DesktopRoomMediaPanel } from './DesktopRoomMediaPanel';
import { DesktopRoomNetworkQualityStatus } from './DesktopRoomNetworkQualityStatus';
import { useDesktopRoomAudio } from './useDesktopRoomAudio';
import { DesktopProfileAvatar } from './DesktopProfileAvatar';
import type { DataSaverMode } from '../../../packages/contracts/account-settings';

function stateLabel(state: ReturnType<typeof useDesktopRoomAudio>['state']): string {
  if (state === 'joining') return 'Connecting to room voice…';
  if (state === 'connected') return 'Connected to room voice';
  if (state === 'reconnecting') return 'Reconnecting to room voice…';
  if (state === 'disconnected') return 'Voice connection ended';
  if (state === 'error') return 'Voice could not connect';
  return 'Not connected';
}

export function DesktopRoomVoice({ roomId, accountId, accountQualityMode, accountQualityLoading }: {
  roomId: string;
  accountId: string;
  accountQualityMode: DataSaverMode;
  accountQualityLoading: boolean;
}) {
  const voice = useDesktopRoomAudio(roomId);
  const canControlMicrophone = voice.state === 'connected' || voice.state === 'reconnecting';
  const canJoin = voice.state === 'idle' || voice.state === 'disconnected' || voice.state === 'error';
  const localIdentity = voice.room?.localParticipant.identity;
  const localIsSpeaking = !voice.muted && localIdentity !== undefined && voice.activeSpeakerIdentities.has(localIdentity);

  return (
    <section className="desktop-room-voice" aria-labelledby="desktop-room-voice-title" aria-busy={voice.state === 'joining'}>
      <header className="desktop-room-voice-heading">
        <div>
          <p className="eyebrow">Live audio</p>
          <h2 id="desktop-room-voice-title">Room voice</h2>
          <p>Joining voice requests your microphone. It stays off until you choose Join voice.</p>
        </div>
        <span className={`desktop-room-voice-state is-${voice.state}`} role="status" aria-live="polite">
          {stateLabel(voice.state)}
        </span>
      </header>

      <DesktopRoomNetworkQualityStatus />

      <div className="desktop-room-voice-actions">
        {canJoin ? (
          <button className="primary-button" type="button" onClick={() => void voice.join()}>Join voice</button>
        ) : null}
        {canControlMicrophone ? (
          <>
            <button className="secondary-button" type="button" onClick={voice.toggleMute}>
              {voice.muted ? 'Unmute microphone' : 'Mute microphone'}
            </button>
            <button className="quiet-danger-button" type="button" onClick={voice.leave}>Leave voice</button>
          </>
        ) : null}
        {voice.audioPlaybackBlocked ? (
          <button className="secondary-button" type="button" onClick={() => void voice.startAudio()}>
            Enable room audio
          </button>
        ) : null}
      </div>

      {canControlMicrophone ? (
        <DesktopRoomMediaPanel
          room={voice.room}
          enabled={canControlMicrophone}
          canStartCapture={voice.state === 'connected' && !accountQualityLoading}
          accountQualityMode={accountQualityMode}
          accountQualityLoading={accountQualityLoading}
        />
      ) : null}

      {voice.error ? <p className="desktop-room-voice-error" role="alert">{voice.error}</p> : null}

      {canControlMicrophone ? (
        <ul className="desktop-room-voice-participants" aria-label="Voice participants">
          <li className="desktop-room-voice-participant">
            You
            {voice.muted ? <span>· microphone muted</span> : localIsSpeaking ? (
              <span className="desktop-room-voice-speaking">
                <span className="desktop-room-voice-speaking-dot" aria-hidden="true" />
                Speaking
              </span>
            ) : <span>· microphone on</span>}
          </li>
          {voice.participants.map((participant) => (
            <li key={participant.identity} className="desktop-room-voice-participant">
              <DesktopProfileAvatar
                viewerId={accountId}
                targetId={participant.identity}
                initials={Array.from(participant.displayName)[0]?.toUpperCase() ?? 'W'}
              />
              {participant.displayName}
              {voice.activeSpeakerIdentities.has(participant.identity) ? (
                <span className="desktop-room-voice-speaking">
                  <span className="desktop-room-voice-speaking-dot" aria-hidden="true" />
                  Speaking
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {voice.remoteTracks.map((entry) => (
        <DesktopRoomRemoteAudio key={entry.key} track={entry.track} participantName={entry.participantName} />
      ))}
    </section>
  );
}
