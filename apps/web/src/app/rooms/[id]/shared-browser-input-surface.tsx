'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { SharedBrowserNekoHandle } from './shared-browser-neko-adapter';
import styles from './shared-browser-input-surface.module.css';

type SharedBrowserInputSurfaceProps = {
  handle: SharedBrowserNekoHandle | null;
  controllerAuthorized: boolean;
  connectionStatus: 'disconnected' | 'connecting' | 'connected';
  describedBy?: string;
};

const KEY_SYM: Readonly<Record<string, number>> = {
  Enter: 0xff0d,
  Backspace: 0xff08,
  Tab: 0xff09,
  Space: 0x20,
  ArrowLeft: 0xff51,
  ArrowUp: 0xff52,
  ArrowRight: 0xff53,
  ArrowDown: 0xff54,
  Home: 0xff50,
  End: 0xff57,
  PageUp: 0xff55,
  PageDown: 0xff56,
  Insert: 0xff63,
  Delete: 0xffff,
  ShiftLeft: 0xffe1,
  ShiftRight: 0xffe2,
  ControlLeft: 0xffe3,
  ControlRight: 0xffe4,
  AltLeft: 0xffe9,
  AltRight: 0xffea,
  Backquote: 0x60,
  Minus: 0x2d,
  Equal: 0x3d,
  BracketLeft: 0x5b,
  BracketRight: 0x5d,
  Backslash: 0x5c,
  Semicolon: 0x3b,
  Quote: 0x27,
  Comma: 0x2c,
  Period: 0x2e,
  Slash: 0x2f,
  NumpadAdd: 0x2b,
  NumpadSubtract: 0x2d,
  NumpadMultiply: 0x2a,
  NumpadDivide: 0x2f,
  NumpadDecimal: 0x2e,
  NumpadEnter: 0xff0d,
};

function keySymForCode(code: string): number | null {
  if (/^Key[A-Z]$/.test(code)) return code.charCodeAt(3) + 0x20;
  if (/^Digit[0-9]$/.test(code)) return code.charCodeAt(5);
  if (/^Numpad[0-9]$/.test(code)) return 0xffb0 + Number(code.slice(6));
  return KEY_SYM[code] ?? null;
}

function toInputButton(button: number): 1 | 2 | 3 | null {
  if (button === 0) return 1;
  if (button === 1) return 2;
  if (button === 2) return 3;
  return null;
}

export function SharedBrowserInputSurface({
  handle,
  controllerAuthorized,
  connectionStatus,
  describedBy,
}: SharedBrowserInputSurfaceProps) {
  const pointerButtonsRef = useRef(new Map<number, 1 | 2 | 3>());
  const pressedKeysRef = useRef(new Set<number>());
  const elementRef = useRef<HTMLDivElement>(null);
  const enabled = controllerAuthorized && connectionStatus === 'connected' && Boolean(handle?.input);

  const releaseAll = useCallback(() => {
    const input = handle?.input;
    if (input) {
      for (const [pointerId, button] of pointerButtonsRef.current) {
        input.button(button, false);
        if (elementRef.current?.hasPointerCapture(pointerId)) elementRef.current.releasePointerCapture(pointerId);
      }
      for (const keysym of pressedKeysRef.current) input.key(keysym, false);
    }
    pointerButtonsRef.current.clear();
    pressedKeysRef.current.clear();
  }, [handle]);

  useEffect(() => releaseAll, [releaseAll]);
  useEffect(() => {
    if (!enabled) releaseAll();
  }, [enabled, releaseAll]);

  const blockTransferOrNavigation = (event: { preventDefault(): void; stopPropagation(): void }) => {
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div
      ref={elementRef}
      aria-describedby={describedBy}
      aria-label="Shared browser controller input"
      role="group"
      tabIndex={enabled ? 0 : -1}
      className={styles.surface}
      data-readonly={!enabled}
      onContextMenu={blockTransferOrNavigation}
      onPaste={blockTransferOrNavigation}
      onDrop={blockTransferOrNavigation}
      onDragOver={blockTransferOrNavigation}
      onPointerDown={(event) => {
        if (!enabled) {
          event.preventDefault();
          return;
        }
        const button = toInputButton(event.button);
        const point = handle?.mapPointer(event.clientX, event.clientY);
        if (!point || !handle?.input) return;
        event.preventDefault();
        event.currentTarget.focus();
        event.currentTarget.setPointerCapture(event.pointerId);
        handle.input.move(point.x, point.y);
        if (button) {
          pointerButtonsRef.current.set(event.pointerId, button);
          handle.input.button(button, true);
        }
      }}
      onPointerMove={(event) => {
        if (!enabled) return;
        const point = handle?.mapPointer(event.clientX, event.clientY);
        if (point && handle?.input) handle.input.move(point.x, point.y);
      }}
      onPointerUp={(event) => {
        const button = pointerButtonsRef.current.get(event.pointerId);
        pointerButtonsRef.current.delete(event.pointerId);
        if (button) handle?.input?.button(button, false);
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      }}
      onPointerCancel={(event) => {
        const button = pointerButtonsRef.current.get(event.pointerId);
        pointerButtonsRef.current.delete(event.pointerId);
        if (button) handle?.input?.button(button, false);
      }}
      onWheel={(event) => {
        event.preventDefault();
        if (enabled && handle?.input) handle.input.scroll(event.deltaX, event.deltaY, event.ctrlKey);
      }}
      onKeyDown={(event) => {
        if (!enabled) {
          event.preventDefault();
          return;
        }
        const code = event.code;
        const localBrowserShortcut = event.ctrlKey && (
          ['KeyB', 'KeyC', 'KeyD', 'KeyE', 'KeyF', 'KeyG', 'KeyH', 'KeyI', 'KeyJ', 'KeyK', 'KeyL', 'KeyM', 'KeyN', 'KeyO', 'KeyP', 'KeyQ', 'KeyR', 'KeyS', 'KeyT', 'KeyU', 'KeyV', 'KeyW', 'KeyX', 'KeyY'].includes(code) ||
          code === 'Tab' || code === 'PageUp' || code === 'PageDown' || /^Digit[0-9]$/.test(code) ||
          ['Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract'].includes(code) || (event.shiftKey && code === 'Delete')
        );
        const blocked = event.metaKey || /^F(?:[1-9]|1[0-2])$/.test(code) || localBrowserShortcut ||
          (event.altKey && (code === 'Tab' || code === 'F4' || code === 'ArrowLeft' || code === 'ArrowRight')) ||
          code === 'Escape' || code === 'MetaLeft' || code === 'MetaRight';
        const keysym = blocked ? null : keySymForCode(code);
        if (!keysym || !handle?.input) {
          if (blocked) event.preventDefault();
          return;
        }
        event.preventDefault();
        if (!event.repeat && !pressedKeysRef.current.has(keysym)) {
          pressedKeysRef.current.add(keysym);
          handle.input.key(keysym, true);
        }
      }}
      onKeyUp={(event) => {
        if (event.code === 'MetaLeft' || event.code === 'MetaRight') {
          event.preventDefault();
          return;
        }
        const keysym = keySymForCode(event.code);
        if (!keysym || !pressedKeysRef.current.has(keysym)) return;
        event.preventDefault();
        pressedKeysRef.current.delete(keysym);
        handle?.input?.key(keysym, false);
      }}
      onBlur={releaseAll}
    />
  );
}
