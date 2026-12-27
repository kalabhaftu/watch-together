import { useEffect, useRef, useState } from 'react';
import { readRoomPresence, type RoomDetails } from '../../room-contracts';
import { roomRequest, RoomRequestError } from '../../room-request';
import type { RoomDetailState } from './use-room-details';

type PresenceState = 'loading' | 'ready' | 'unavailable';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function useRoomPresence(
  roomId: string,
  roomState: RoomDetailState,
  details: RoomDetails | null,
  refreshMembers: () => Promise<void>,
) {
  const [memberPresence, setMemberPresence] = useState<Record<string, 'online' | 'offline'>>({});
  const [memberStatusText, setMemberStatusText] = useState<Record<string, string>>({});
  const [hiddenPresenceMembers, setHiddenPresenceMembers] = useState<Set<string>>(new Set());
  const [liveRoomMemberIds, setLiveRoomMemberIds] = useState<Set<string>>(new Set());
  const [presenceState, setPresenceState] = useState<PresenceState>('loading');
  const detailsRef = useRef(details);
  detailsRef.current = details;
  const hasDetails = details !== null;

  useEffect(() => {
    if (roomState !== 'ready' || !hasDetails || !UUID_PATTERN.test(roomId)) return;
    let disposed = false;
    let inFlight = false;
    let refreshPending = false;
    const refresh = async () => {
      if (disposed || inFlight || document.visibilityState !== 'visible') return;
      inFlight = true;
      try {
        const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/presence`, 'GET');
        const members = readRoomPresence(result);
        if (!members) throw new RoomRequestError('Presence returned an unexpected response.', 502);
        if (!disposed) {
          // Presence includes the authorized room roster, even for members who are away.
          // Refresh room details when membership changes so People and mentions stay aligned.
          const roomMembers = detailsRef.current?.members;
          if (roomMembers) {
            const ids = new Set(roomMembers.map(member => member.userId.toLowerCase()));
            if (ids.size !== members.length || members.some(member => !ids.has(member.id.toLowerCase()))) {
              void refreshMembers();
            }
          }
          setMemberPresence(Object.fromEntries(members.map((member) => [member.id, member.presence.status])));
          setMemberStatusText(Object.fromEntries(members.filter((member) => member.statusText).map((member) => [member.id, member.statusText!] as const)));
          setLiveRoomMemberIds(new Set(members.filter((member) => member.inRoom).map((member) => member.id.toLowerCase())));
          setHiddenPresenceMembers(new Set(members.filter((member) => member.presenceHidden).map((member) => member.id.toLowerCase())));
          setPresenceState('ready');
        }
      } catch {
        if (!disposed) {
          setPresenceState('unavailable');
          setLiveRoomMemberIds(new Set());
          setMemberPresence({});
          setMemberStatusText({});
          setHiddenPresenceMembers(new Set());
        }
      } finally {
        inFlight = false;
        if (refreshPending && !disposed) {
          refreshPending = false;
          void refresh();
        }
      }
    };
    const onVisibility = () => { if (document.visibilityState === 'visible') void refresh(); };
    const onHeartbeat = (event: Event) => {
      if (!(event instanceof CustomEvent) || event.detail !== roomId) return;
      if (inFlight) refreshPending = true;
      else void refresh();
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 15_000);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('watch:room-presence-updated', onHeartbeat);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('watch:room-presence-updated', onHeartbeat);
    };
  }, [hasDetails, roomId, roomState, refreshMembers]);

  return { memberPresence, memberStatusText, hiddenPresenceMembers, liveRoomMemberIds, presenceState };
}
