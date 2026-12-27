'use client';

import { useDirectCallContext } from './direct-calls-provider';

export function DirectCallStartControls({ conversationId, disabled }: { conversationId: string; disabled: boolean }) {
  const calls = useDirectCallContext();
  if (!calls?.controller) return null;
  const controller = calls.controller;
  const unavailable = disabled || calls.busy || !!calls.call;
  return <>
    <button type="button" className="button-secondary" disabled={unavailable} onClick={() => void controller.start(conversationId, 'audio')}>Voice call</button>
    <button type="button" className="button-secondary" disabled={unavailable} onClick={() => void controller.start(conversationId, 'video')}>Video call</button>
  </>;
}
