'use client';

import { HugeiconsIcon } from '@hugeicons/react';
import { CallEnd01Icon, Mic01Icon } from '@hugeicons/core-free-icons';
import styles from './room-communication.module.css';
import { useConnectedCall, useRoomCall } from './room-call-context';
import { RoomMicrophoneControls } from './room-microphone-controls';
import { CameraButton } from './room-camera-controls';
import { ScreenButton } from './room-screen-share-controls';
import { RoomRemoteAudio } from './room-remote-audio';

export function RoomCommunicationPanel() {
  const { audio, participantVolumes, isActive, isJoining, isOwner } = useRoomCall();
  const connected = useConnectedCall();
  const reconnecting = audio.state === 'reconnecting';

  return (
    <section className={styles.panel} aria-label="Room call">
      {audio.error ? (
        <p className={styles.error} role="alert">
          {audio.error}
        </p>
      ) : null}
      <div className={styles.controls} role="group" aria-label={isActive ? 'Call controls' : 'Join the room call'}>
        {isActive && connected ? (
          <>
            <RoomMicrophoneControls
              muted={audio.muted}
              disabled={reconnecting && (connected.pushToTalk.enabled || audio.muted)}
              pushToTalk={connected.pushToTalk}
              onToggleMute={audio.toggleMute}
            />
            <CameraButton controls={connected.camera} reconnecting={reconnecting} />
            <ScreenButton controls={connected.screen} reconnecting={reconnecting} />
            <button
              className={styles.leaveButton}
              type="button"
              onClick={() => audio.leave()}
              aria-label="Leave call"
              title="Leave call"
            >
              <HugeiconsIcon icon={CallEnd01Icon} size={20} aria-hidden />
              Leave call
            </button>
          </>
        ) : isActive ? (
          <p className={styles.connectingStatus} role="status">
            {reconnecting ? 'Reconnecting call…' : 'Connecting call…'}
          </p>
        ) : (
          <>
            <button
              type="button"
              className={styles.join}
              onClick={() => void audio.join({ withMicrophone: true })}
              disabled={isJoining}
              title={
                isOwner
                  ? 'Start the call for this room with your microphone on'
                  : 'Join the call with your microphone on'
              }
            >
              <HugeiconsIcon icon={Mic01Icon} size={18} aria-hidden />
              {isJoining ? 'Joining…' : isOwner ? 'Start call' : 'Join'}
            </button>
            {isJoining ? (
              <button type="button" onClick={() => audio.leave()}>
                Cancel
              </button>
            ) : null}
          </>
        )}
        {isActive && audio.audioPlaybackBlocked ? (
          <button className="button-secondary" type="button" onClick={() => void audio.startAudio()}>
            Enable call audio
          </button>
        ) : null}
      </div>
      {isActive && audio.muted && audio.microphoneError ? (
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
      {connected?.camera.camera.error ? (
        <p className={styles.microphonePrompt} role="alert">
          <span>{connected.camera.camera.error}</span>
          <button
            className={styles.promptButton}
            type="button"
            onClick={() => void connected.camera.toggleCamera()}
          >
            Try camera again
          </button>
        </p>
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
