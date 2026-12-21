'use client';

import styles from './room-communication.module.css';
import { useConnectedCall, useRoomCall } from './room-call-context';
import { RoomAudioDeviceControls } from './room-audio-device-controls';
import { CameraFeeds, CameraSettings } from './room-camera-controls';
import { ScreenFeeds, ScreenSettings } from './room-screen-share-controls';
import { RoomParticipantVolumeControls } from './room-participant-volume-controls';
import { PushToTalkStatus } from './room-microphone-controls';
import { ProfileAvatar } from '../../../profile-photos/profile-avatar';

export function RoomCallPanel() {
  const { audio, participantVolumes, isActive, isJoining } = useRoomCall();
  const connected = useConnectedCall();
  const localIdentity = audio.room?.localParticipant.identity;
  const localIsSpeaking =
    !audio.muted && localIdentity !== undefined && audio.activeSpeakerIdentities.has(localIdentity);
  const reconnecting = audio.state === 'reconnecting';

  if (!isActive) {
    return (
      <section className={styles.callPanel} aria-label="Call details">
        {audio.error ? (
          <p className={styles.error} role="alert">
            {audio.error}
          </p>
        ) : null}
        <p className={styles.callStatus} role="status">
          {isJoining ? 'Joining call…' : 'Not in the call.'}
        </p>
      </section>
    );
  }

  return (
    <section className={styles.callPanel} aria-label="Call details">
      {audio.error ? (
        <p className={styles.error} role="alert">
          {audio.error}
        </p>
      ) : null}
      <p className={styles.callStatus} role="status">
        {reconnecting ? 'Reconnecting…' : audio.muted ? 'Connected · Mic muted' : 'Connected · Mic on'}
        {connected && !connected.accountQualityReady ? ' · Loading video settings…' : ''}
      </p>
      {audio.muted && audio.microphoneError ? (
        <p className={styles.microphonePrompt} role="alert">
          <span>{audio.microphoneError}</span>
          <button
            className={styles.promptButton}
            type="button"
            onClick={() => void audio.setMicrophoneMuted(false)}
          >
            Try microphone again
          </button>
        </p>
      ) : null}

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

      {audio.participants.length > 0 ? (
        <details className={styles.settings}>
          <summary>Participant volume</summary>
          <RoomParticipantVolumeControls
            participants={audio.participants}
            volumes={participantVolumes.volumes}
            onVolumeChange={participantVolumes.setParticipantVolume}
          />
        </details>
      ) : null}

      {connected && audio.room ? (
        <>
          <PushToTalkStatus pushToTalk={connected.pushToTalk} muted={audio.muted} />
          <ScreenFeeds controls={connected.screen} reconnecting={reconnecting} />
          <CameraFeeds controls={connected.camera} />
          <details className={styles.settings}>
            <summary>Microphone and speakers</summary>
            <label className={styles.toggle}>
              <input
                type="checkbox"
                checked={connected.pushToTalk.enabled}
                disabled={reconnecting || connected.pushToTalk.changingMode}
                onChange={() => void connected.pushToTalk.toggleMode()}
              />{' '}
              Push to talk
            </label>
            <RoomAudioDeviceControls room={audio.room} />
          </details>
          <details className={styles.settings}>
            <summary>Camera settings</summary>
            <CameraSettings controls={connected.camera} />
          </details>
          <details className={styles.settings}>
            <summary>Screen quality and audio</summary>
            <ScreenSettings controls={connected.screen} />
          </details>
        </>
      ) : null}
    </section>
  );
}
