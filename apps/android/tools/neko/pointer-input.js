/** Translate touch and mouse gestures into remote pointer input. */
export function installPointerInput(frame, { canInput, canRelease, point, input }) {
  const touches = new Map();
  const mouseButtons = new Map();
  let gesture = 'idle';
  let start = null;
  let centroid = null;
  let hold = null;
  const clearHold = () => { if (hold !== null) clearTimeout(hold); hold = null; };
  const coordinates = event => ({ clientX: event.clientX, clientY: event.clientY });
  const middle = () => {
    const points = [...touches.values()];
    return {
      clientX: points.reduce((sum, p) => sum + p.clientX, 0) / points.length,
      clientY: points.reduce((sum, p) => sum + p.clientY, 0) / points.length,
    };
  };
  const click = button => { input.button(button, true); input.button(button, false); };
  const buttonFor = button => button === 0 ? 1 : button === 1 ? 2 : button === 2 ? 3 : null;
  const clamp = value => Math.max(-100, Math.min(100, Math.round(value)));

  function release() {
    clearHold();
    if (canRelease()) {
      if (gesture === 'drag') input.button(1, false);
      for (const button of mouseButtons.values()) input.button(button, false);
    }
    touches.clear(); mouseButtons.clear(); gesture = 'idle'; start = null; centroid = null;
  }

  frame.addEventListener('pointerdown', event => {
    if (!canInput()) return;
    if (event.pointerType === 'mouse') {
      const button = buttonFor(event.button);
      if (!button || !point(event)) return;
      event.preventDefault();
      frame.setPointerCapture(event.pointerId);
      mouseButtons.set(event.pointerId, button);
      input.button(button, true);
      return;
    }
    if (!point(event)) return;
    event.preventDefault();
    frame.setPointerCapture(event.pointerId);
    touches.set(event.pointerId, coordinates(event));
    if (touches.size === 1 && gesture === 'idle') {
      start = coordinates(event);
      gesture = 'tap';
      hold = setTimeout(() => {
        hold = null;
        if (gesture === 'tap' && canInput() && point(start)) {
          click(3);
          gesture = 'held';
        }
      }, 500);
    } else {
      clearHold();
      if (gesture === 'drag' && canRelease()) input.button(1, false);
      gesture = touches.size === 2 ? 'scroll' : 'blocked';
      centroid = middle();
    }
  });

  frame.addEventListener('pointermove', event => {
    if (!canInput()) return;
    if (event.pointerType === 'mouse') { point(event); return; }
    if (!touches.has(event.pointerId)) return;
    event.preventDefault();
    touches.set(event.pointerId, coordinates(event));
    if (gesture === 'scroll' && touches.size === 2) {
      const next = middle();
      if (centroid && point(next)) {
        const dx = clamp((centroid.clientX - next.clientX) * 3);
        const dy = clamp((centroid.clientY - next.clientY) * 3);
        if (dx || dy) input.scroll(dx, dy, false);
      }
      centroid = next;
    } else if (gesture === 'tap' && start &&
      Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > 8) {
      clearHold();
      if (point(start)) { input.button(1, true); gesture = 'drag'; point(event); }
      else gesture = 'blocked';
    } else if (gesture === 'drag') point(event);
  });

  function end(event, cancelled) {
    const button = mouseButtons.get(event.pointerId);
    if (button) {
      if (canRelease()) input.button(button, false);
      mouseButtons.delete(event.pointerId);
      return;
    }
    if (!touches.has(event.pointerId)) return;
    clearHold();
    if (gesture === 'tap' && !cancelled && canInput() && point(event)) click(1);
    if (gesture === 'drag' && canRelease()) input.button(1, false);
    touches.delete(event.pointerId);
    gesture = touches.size ? 'blocked' : 'idle';
    start = null; centroid = null;
  }
  frame.addEventListener('pointerup', event => end(event, false));
  frame.addEventListener('pointercancel', event => end(event, true));
  frame.addEventListener('lostpointercapture', event => end(event, true));
  return { release };
}
