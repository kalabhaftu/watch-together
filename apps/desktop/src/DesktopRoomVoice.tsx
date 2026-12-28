import { DesktopRoomRemoteAudio } from './DesktopRoomRemoteAudio';
import { DesktopRoomMediaPanel } from './DesktopRoomMediaPanel';
import { DesktopRoomNetworkQualityStatus } from './DesktopRoomNetworkQualityStatus';
import type { useDesktopRoomAudio } from './useDesktopRoomAudio';
import { DesktopProfileAvatar } from './DesktopProfileAvatar';
import { DesktopPushToTalkControl } from './DesktopPushToTalkControl';
import { useDesktopPushToTalk } from './useDesktopPushToTalk';
import { DesktopMicrophoneLevelControl } from './DesktopMicrophoneLevelControl';
import { useDesktopMicrophoneLevel } from './useDesktopMicrophoneLevel';
import type { DataSaverMode } from '../../../packages/contracts/account-settings';
import { CallEnd01Icon, Mic01Icon, MicOff01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';

function stateLabel(state: ReturnType<typeof useDesktopRoomAudio>['state']): string {
  if (state === 'joining') return 'Connecting to room voice…';
  if (state === 'connected') return 'Connected to room voice';
  if (state === 'reconnecting') return 'Reconnecting to room voice…';
  if (state === 'disconnected') return 'Voice connection ended';
  if (state === 'error') return 'Voice could not connect';
  return 'Not connected';
}

export function DesktopRoomVoice({ voice, accountId, accountQualityMode, accountQualityLoading }: {
  voice: ReturnType<typeof useDesktopRoomAudio>;
  accountId: string;
  accountQualityMode: DataSaverMode;
  accountQualityLoading: boolean;
}) {
  const pushToTalk = useDesktopPushToTalk(voice);
  const microphoneLevel = useDesktopMicrophoneLevel(voice.room, voice.runMicrophoneOperation, !pushToTalk.enabled);
  const canControlMicrophone = voice.state === 'connected' || voice.state === 'reconnecting';
  const canJoin = voice.state === 'idle' || voice.state === 'disconnected' || voice.state === 'error';
  const localIdentity = voice.room?.localParticipant.identity;
  const localIsSpeaking = !voice.muted && localIdentity !== undefined && voice.activeSpeakerIdentities.has(localIdentity);

  return (
    <section className="desktop-room-voice" aria-labelledby="desktop-room-voice-title" aria-busy={voice.state === 'joining'}>
      <header className="desktop-room-voice-heading">
        <div>
          <h2 id="desktop-room-voice-title">Room voice</h2>
        </div>
        <span className={`desktop-room-voice-state is-${voice.state}`} role="status" aria-live="polite">
          {stateLabel(voice.state)}
        </span>
      </header>

      <DesktopRoomNetworkQualityStatus />

      <div className="desktop-room-voice-actions">
        {canJoin ? (
          <button className="primary-button" type="button" onClick={() => void voice.join(pushToTalk.enabled)}>
            <HugeiconsIcon icon={Mic01Icon} size={18} aria-hidden /> Join voice
          </button>
        ) : null}
        {canControlMicrophone ? (
          <>
            {!pushToTalk.enabled && <button className="secondary-button" type="button" onClick={voice.toggleMute}>
              <HugeiconsIcon icon={voice.muted ? MicOff01Icon : Mic01Icon} size={18} aria-hidden />
              {voice.muted ? 'Unmute' : 'Mute'}
            </button>}
            <button className="quiet-danger-button" type="button" onClick={voice.leave}>
              <HugeiconsIcon icon={CallEnd01Icon} size={18} aria-hidden /> Leave call
            </button>
          </>
        ) : null}
        {voice.audioPlaybackBlocked ? (
          <button className="secondary-button" type="button" onClick={() => void voice.startAudio()}>
            Enable room audio
          </button>
        ) : null}
      </div>

      <DesktopPushToTalkControl control={pushToTalk} connected={voice.state === 'connected'}
        busy={voice.state === 'joining' || voice.state === 'reconnecting'} />

      {canControlMicrophone && (
        <DesktopMicrophoneLevelControl control={microphoneLevel} pushToTalkEnabled={pushToTalk.enabled} />
      )}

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
