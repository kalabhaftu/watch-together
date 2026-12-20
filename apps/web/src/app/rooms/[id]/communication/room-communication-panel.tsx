'use client';

import styles from './room-communication.module.css';
import { RoomAudioDeviceControls } from './room-audio-device-controls';
import { RoomCameraControls } from './room-camera-controls';
import { RoomScreenShareControls } from './room-screen-share-controls';
import { useRoomAudio } from './use-room-audio';
import { useRoomParticipantVolumes } from './use-room-participant-volumes';
import { RoomParticipantVolumeControls } from './room-participant-volume-controls';
import { RoomRemoteAudio } from './room-remote-audio';
import { RoomNetworkQualityStatus } from './room-network-quality-status';
import { RoomMicrophoneControls } from './room-microphone-controls';
import { useAccountDataSaverPreference } from '../../../media-playback/use-account-data-saver-preference';
import { ProfileAvatar } from '../../../profile-photos/profile-avatar';

export function RoomCommunicationPanel({ roomId }: { roomId: string }) {
  const audio = useRoomAudio(roomId);
  const participantVolumes = useRoomParticipantVolumes(roomId);
  const isActive = audio.state === 'connected' || audio.state === 'reconnecting';
  const isReconnecting = audio.state === 'reconnecting';
  const isJoining = audio.state === 'joining';
  const accountQuality = useAccountDataSaverPreference(isActive);
  const localIdentity = audio.room?.localParticipant.identity;
  const localIsSpeaking =
    !audio.muted && localIdentity !== undefined && audio.activeSpeakerIdentities.has(localIdentity);
  const statusText =
    audio.state === 'joining'
      ? 'Connecting to voice…'
      : audio.state === 'connected'
        ? audio.muted
          ? 'Connected · microphone muted'
          : 'Connected · microphone on'
        : audio.state === 'reconnecting'
          ? 'Reconnecting to voice…'
          : audio.state === 'disconnected'
            ? 'Voice disconnected'
            : 'Not connected';

  return (
    <section className={styles.panel} aria-labelledby="room-voice-title">
      <div className={styles.heading}>
        <div>
          <h3 id="room-voice-title">Room voice</h3>
          <p>Join to talk, turn on your camera or share your screen.</p>
        </div>
        <span
          className={`${styles.state} ${isActive && !isReconnecting ? styles.stateActive : ''} ${isReconnecting ? styles.stateReconnecting : ''}`}
          role="status"
          aria-live="polite"
        >
          <span className={styles.stateDot} aria-hidden="true" />
          {statusText}
        </span>
      </div>

      <details>
        <summary>Network quality</summary>
        <RoomNetworkQualityStatus />
      </details>

      {audio.error ? (
        <p className={styles.error} role="alert">
          {audio.error}
        </p>
      ) : null}

      <div className={styles.controls}>
        {!isActive ? (
          <button className="button-primary" type="button" onClick={() => void audio.join()} disabled={isJoining}>
            {isJoining
              ? 'Joining voice…'
              : audio.state === 'disconnected' || audio.state === 'error'
                ? 'Try voice again'
                : 'Join voice'}
          </button>
        ) : (
          <>
            <RoomMicrophoneControls
              muted={audio.muted}
              disabled={audio.state !== 'connected'}
              onSetMuted={audio.setMicrophoneMuted}
              onToggleMute={audio.toggleMute}
            />
            <button className={styles.leaveButton} type="button" onClick={audio.leave}>
              Leave voice
            </button>
          </>
        )}
      </div>

      {isActive && audio.audioPlaybackBlocked ? (
        <button className="button-secondary" type="button" onClick={() => void audio.startAudio()}>
          Enable voice audio
        </button>
      ) : null}

      {isActive && audio.room ? <RoomAudioDeviceControls room={audio.room} /> : null}
      {isActive && audio.room ? (
        <RoomCameraControls
          key={roomId}
          room={audio.room}
          accountQualityMode={accountQuality.mode}
          accountQualityReady={accountQuality.ready}
        />
      ) : null}
      {isActive && audio.room ? (
        <RoomScreenShareControls
          room={audio.room}
          accountQualityMode={accountQuality.mode}
          accountQualityReady={accountQuality.ready}
        />
      ) : null}

      {isJoining ? (
        <p className={styles.permissionNote} role="status">
          After connecting, your browser will ask for microphone access. Allow it to speak; you can mute or leave at any
          time.
        </p>
      ) : null}

      {isActive || audio.state === 'disconnected' ? (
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

      {isActive ? (
        <RoomParticipantVolumeControls
          participants={audio.participants}
          volumes={participantVolumes.volumes}
          onVolumeChange={participantVolumes.setParticipantVolume}
        />
      ) : null}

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
