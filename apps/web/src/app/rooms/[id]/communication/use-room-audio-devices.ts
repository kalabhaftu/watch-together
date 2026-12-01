'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, supportsAudioOutputSelection } from 'livekit-client';

type AudioDeviceState = {
  inputs: MediaDeviceInfo[];
  outputs: MediaDeviceInfo[];
  activeInputId: string;
  activeOutputId: string;
  supportsOutputSelection: boolean;
  switchingInput: boolean;
  switchingOutput: boolean;
  error: string;
};

const initialState: AudioDeviceState = {
  inputs: [],
  outputs: [],
  activeInputId: '',
  activeOutputId: '',
  supportsOutputSelection: false,
  switchingInput: false,
  switchingOutput: false,
  error: '',
};

function activeDeviceId(room: Room, kind: 'audioinput' | 'audiooutput', devices: MediaDeviceInfo[]) {
  const activeId = room.getActiveDevice(kind);
  if (activeId && devices.some((device) => device.deviceId === activeId)) return activeId;
  if (!activeId && devices.some((device) => device.deviceId === 'default')) return 'default';
  return '';
}

export function useRoomAudioDevices(room: Room) {
  const [state, setState] = useState<AudioDeviceState>(initialState);
  const mountedRef = useRef(false);
  const refreshSequenceRef = useRef(0);

  const refreshDevices = useCallback(async () => {
    const sequence = ++refreshSequenceRef.current;
    const [inputsResult, outputsResult] = await Promise.allSettled([
      Room.getLocalDevices('audioinput', false),
      Room.getLocalDevices('audiooutput', false),
    ]);

    if (!mountedRef.current || sequence !== refreshSequenceRef.current) return;

    const inputs = inputsResult.status === 'fulfilled' ? inputsResult.value : [];
    const outputs = outputsResult.status === 'fulfilled' ? outputsResult.value : [];
    const outputSelectionSupported = supportsAudioOutputSelection();
    const loadFailed = inputsResult.status === 'rejected'
      || (outputSelectionSupported && outputsResult.status === 'rejected');

    setState((current) => ({
      ...current,
      inputs,
      outputs,
      activeInputId: activeDeviceId(room, 'audioinput', inputs),
      activeOutputId: activeDeviceId(room, 'audiooutput', outputs),
      supportsOutputSelection: outputSelectionSupported,
      error: loadFailed ? 'Could not load audio devices. Refresh the page and try again.' : '',
    }));
  }, [room]);

  useEffect(() => {
    mountedRef.current = true;

    const onActiveDeviceChanged = (kind: MediaDeviceKind, deviceId: string) => {
      if (!mountedRef.current) return;
      if (kind === 'audioinput') setState((current) => ({ ...current, activeInputId: deviceId }));
      if (kind === 'audiooutput') setState((current) => ({ ...current, activeOutputId: deviceId }));
    };

    room.on(RoomEvent.ActiveDeviceChanged, onActiveDeviceChanged);
    room.on(RoomEvent.MediaDevicesChanged, refreshDevices);
    navigator.mediaDevices?.addEventListener('devicechange', refreshDevices);
    void refreshDevices();

    return () => {
      mountedRef.current = false;
      refreshSequenceRef.current += 1;
      room.off(RoomEvent.ActiveDeviceChanged, onActiveDeviceChanged);
      room.off(RoomEvent.MediaDevicesChanged, refreshDevices);
      navigator.mediaDevices?.removeEventListener('devicechange', refreshDevices);
    };
  }, [refreshDevices, room]);

  const switchDevice = useCallback(async (kind: 'audioinput' | 'audiooutput', deviceId: string) => {
    setState((current) => ({
      ...current,
      error: '',
      switchingInput: kind === 'audioinput' || current.switchingInput,
      switchingOutput: kind === 'audiooutput' || current.switchingOutput,
    }));

    try {
      const switched = await room.switchActiveDevice(kind, deviceId, true);
      if (!mountedRef.current) return;
      if (!switched) {
        setState((current) => ({
          ...current,
          activeInputId: activeDeviceId(room, 'audioinput', current.inputs),
          activeOutputId: activeDeviceId(room, 'audiooutput', current.outputs),
          error: kind === 'audioinput'
            ? 'Could not switch microphone. Check its connection and try again.'
            : 'Could not switch speaker. Check its connection and try again.',
        }));
        return;
      }

      const activeId = room.getActiveDevice(kind) ?? deviceId;
      setState((current) => kind === 'audioinput'
        ? { ...current, activeInputId: activeId }
        : { ...current, activeOutputId: activeId });
    } catch {
      if (!mountedRef.current) return;
      setState((current) => ({
        ...current,
        activeInputId: activeDeviceId(room, 'audioinput', current.inputs),
        activeOutputId: activeDeviceId(room, 'audiooutput', current.outputs),
        error: kind === 'audioinput'
          ? 'Could not switch microphone. Check its connection and try again.'
          : 'Could not switch speaker. Check its connection and try again.',
      }));
    } finally {
      if (mountedRef.current) {
        setState((current) => ({
          ...current,
          switchingInput: kind === 'audioinput' ? false : current.switchingInput,
          switchingOutput: kind === 'audiooutput' ? false : current.switchingOutput,
        }));
      }
    }
  }, [room]);

  return {
    inputDevices: state.inputs,
    outputDevices: state.outputs,
    activeInputDeviceId: state.activeInputId,
    activeOutputDeviceId: state.activeOutputId,
    supportsOutputSelection: state.supportsOutputSelection,
    switchingInput: state.switchingInput,
    switchingOutput: state.switchingOutput,
    error: state.error,
    refreshDevices,
    selectInput: (deviceId: string) => switchDevice('audioinput', deviceId),
    selectOutput: (deviceId: string) => switchDevice('audiooutput', deviceId),
  };
}
