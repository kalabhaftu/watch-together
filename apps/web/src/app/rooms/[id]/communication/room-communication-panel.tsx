'use client';

import styles from './room-communication.module.css';
import { RoomAudioDeviceControls } from './room-audio-device-controls';
import { useRoomCameraControls, CameraButton, CameraFeeds, CameraSettings } from './room-camera-controls';
import { useRoomScreenShareControls, ScreenButton, ScreenFeeds, ScreenSettings } from './room-screen-share-controls';
import { HugeiconsIcon } from '@hugeicons/react';
import { CallEnd01Icon, Mic01Icon, MicOff01Icon, ScreenShareIcon, VideoOffIcon } from '@hugeicons/core-free-icons';
import type { Room } from 'livekit-client';
import { useRoomPushToTalk } from './use-room-push-to-talk';
import { useRoomAudio } from './use-room-audio';
import { useRoomParticipantVolumes } from './use-room-participant-volumes';
import { RoomParticipantVolumeControls } from './room-participant-volume-controls';
import { RoomRemoteAudio } from './room-remote-audio';
import { RoomNetworkQualityStatus } from './room-network-quality-status';
import { RoomMicrophoneControls, PushToTalkStatus } from './room-microphone-controls';
import { useAccountDataSaverPreference } from '../../../media-playback/use-account-data-saver-preference';
import { ProfileAvatar } from '../../../profile-photos/profile-avatar';

export function RoomCommunicationPanel({ roomId }: { roomId: string }) {
  const audio = useRoomAudio(roomId);
  const participantVolumes = useRoomParticipantVolumes(roomId);
  const isActive = audio.state === 'connected' || audio.state === 'reconnecting';
  const isJoining = audio.state === 'joining';
  const localIdentity = audio.room?.localParticipant.identity;
  const localIsSpeaking =
    !audio.muted && localIdentity !== undefined && audio.activeSpeakerIdentities.has(localIdentity);
  return (
    <section className={styles.panel} aria-label="Room call">
      {audio.error && (
        <p className={styles.error} role="alert">
          {audio.error}
        </p>
      )}

      {isActive && audio.room ? (
        <ConnectedCall key={roomId} room={audio.room} audio={audio} />
      ) : (
        <>
          <div className={styles.controls} role="group" aria-label="Join the room call">
            <button
              type="button"
              className={styles.join}
              onClick={() => void audio.join({ withMicrophone: false })}
              disabled={isJoining}
            >
              <HugeiconsIcon icon={MicOff01Icon} size={20} aria-hidden />
              Join muted
            </button>
            <button type="button" onClick={() => void audio.join({ withMicrophone: true })} disabled={isJoining}>
              <HugeiconsIcon icon={Mic01Icon} size={20} aria-hidden />
              Join with mic
            </button>
            <button type="button" disabled aria-describedby="call-join-help">
              <HugeiconsIcon icon={VideoOffIcon} size={20} aria-hidden />
              Start camera
            </button>
            <button type="button" disabled aria-describedby="call-join-help">
              <HugeiconsIcon icon={ScreenShareIcon} size={20} aria-hidden />
              Share screen
            </button>
          </div>
          <p className={styles.permissionNote} id="call-join-help" role="status">
            {isJoining ? 'Joining call…' : 'Join to use your camera or share a screen.'}
          </p>
          {isJoining && (
            <button className="text-button" type="button" onClick={audio.leave}>
              Cancel
            </button>
          )}
        </>
      )}
      {isActive ? (
        <ul className={styles.participants} aria-label="Voice participants">
          <li className={styles.participant}>
            <span className={styles.avatar} aria-hidden="true">
              •
            </span>
            <span>You</span>
            <span className={`${styles.participantState} ${localIsSpeaking ? styles.participantSpeaking : ''}`}>
              {localIsSpeaking ? <span className={styles.speakingDot} aria-hidden="true" /> : null}
              {audio.muted ? 'Muted' : localIsSpeaking ? 'Speaking' : 'Microphone on'}
            </span>
          </li>
          {audio.participants.map((participant) => (
            <li className={styles.participant} key={participant.identity}>
              <ProfileAvatar
                userId={participant.identity}
                initials={Array.from(participant.displayName)[0]?.toUpperCase() ?? 'M'}
                className={styles.avatar}
              />
              <span className={styles.participantName}>{participant.displayName}</span>
              {audio.activeSpeakerIdentities.has(participant.identity) ? (
                <span className={`${styles.participantState} ${styles.participantSpeaking}`}>
                  <span className={styles.speakingDot} aria-hidden="true" />
                  Speaking
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {isActive && audio.participants.length > 0 ? (
        <details className={styles.settings}>
          <summary>Participant volume</summary>
          <RoomParticipantVolumeControls
            participants={audio.participants}
            volumes={participantVolumes.volumes}
            onVolumeChange={participantVolumes.setParticipantVolume}
          />
        </details>
      ) : null}

      <details className={styles.settings}>
        <summary>Network quality</summary>
        <RoomNetworkQualityStatus />
      </details>
      {audio.remoteTracks.map((entry) => (
        <RoomRemoteAudio
          key={entry.key}
          track={entry.track}
          participantName={entry.participantName}
          volume={participantVolumes.volumes[entry.participantId] ?? 1}
        />
      ))}
    </section>
  );
}

function ConnectedCall({ audio, room }: { audio: ReturnType<typeof useRoomAudio>; room: Room }) {
  const reconnecting = audio.state === 'reconnecting';
  const quality = useAccountDataSaverPreference(true);
  const media = { room, accountQualityMode: quality.mode, accountQualityReady: quality.ready };
  const camera = useRoomCameraControls(media);
  const screen = useRoomScreenShareControls(media);
  const pushToTalk = useRoomPushToTalk({ disabled: reconnecting, setMicrophoneMuted: audio.setMicrophoneMuted });
  return (
    <>
      <div className={styles.controls} role="group" aria-label="Call controls">
        <RoomMicrophoneControls
          muted={audio.muted}
          disabled={reconnecting && (pushToTalk.enabled || audio.muted)}
          pushToTalk={pushToTalk}
          onToggleMute={audio.toggleMute}
        />
        <CameraButton controls={camera} reconnecting={reconnecting} />
        <ScreenButton controls={screen} reconnecting={reconnecting} />
        <button className={styles.leaveButton} type="button" onClick={audio.leave}>
          <HugeiconsIcon icon={CallEnd01Icon} size={20} aria-hidden />
          Leave call
        </button>
      </div>
      <p role="status" className={styles.permissionNote}>
        {reconnecting ? 'Reconnecting…' : audio.muted ? 'Connected · Mic muted' : 'Connected · Mic on'}
        {!quality.ready ? ' · Loading video settings…' : ''}
      </p>
      <PushToTalkStatus pushToTalk={pushToTalk} muted={audio.muted} />
      {audio.audioPlaybackBlocked && (
        <button className="button-secondary" type="button" onClick={() => void audio.startAudio()}>
          Enable call audio
        </button>
      )}
      <ScreenFeeds controls={screen} reconnecting={reconnecting} />
      <CameraFeeds controls={camera} />
      <details className={styles.settings}>
        <summary>Microphone and speakers</summary>
        <label className={styles.toggle}>
          <input
            type="checkbox"
            checked={pushToTalk.enabled}
            disabled={reconnecting || pushToTalk.changingMode}
            onChange={() => void pushToTalk.toggleMode()}
          />{' '}
          Push to talk
        </label>
        <RoomAudioDeviceControls room={room} />
      </details>
      <details className={styles.settings}>
        <summary>Camera settings</summary>
        <CameraSettings controls={camera} />
      </details>
      <details className={styles.settings}>
        <summary>Screen quality and audio</summary>
        <ScreenSettings controls={screen} />
      </details>
    </>
  );
}
