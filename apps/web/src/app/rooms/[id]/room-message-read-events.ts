// Local notifications carry only a room ID. Receipt data stays in the authorized API.
const events = new EventTarget();

export function notifyRoomMessageReadsChanged(roomId: string) {
  events.dispatchEvent(new CustomEvent('changed', { detail: roomId }));
}

export function subscribeRoomMessageReads(roomId: string, listener: () => void) {
  const onChange = (event: Event) => {
    if ((event as CustomEvent<string>).detail === roomId) listener();
  };
  events.addEventListener('changed', onChange);
  return () => events.removeEventListener('changed', onChange);
}
