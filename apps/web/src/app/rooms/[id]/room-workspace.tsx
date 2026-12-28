'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  BrowserIcon,
  Call02Icon,
  GameController01Icon,
  Message01Icon,
  MoreHorizontalIcon,
  Maximize01Icon,
  Minimize01Icon,
  PlayIcon,
  UserGroupIcon,
  Video01Icon,
} from '@hugeicons/core-free-icons';
import type { RoomMember } from '../../room-contracts';
import { SectionSwitcher } from '../../ui/section-switcher';
import { ChatPanel } from './chat-panel';
import { PlaybackPanel } from './playback-panel';
import { SharedBrowserPanel } from './shared-browser-panel';
import { RoomCommunicationPanel } from './communication/room-communication-panel';
import { RoomCallPanel } from './communication/room-call-panel';
import { RoomCallStage } from './communication/room-call-stage';
import { RoomCallProvider, useConnectedCall, useRoomCall } from './communication/room-call-context';
import { RoomPeoplePanel } from './room-people-panel';
import { RoomPlayActivityPanel } from './room-play-activity-panel';
import { RoomActivityPicker } from './room-activity-picker';
import { RoomStreamingGuide, type RoomStreamingService } from './room-streaming-guide';
import { useRoomActivityAvailability } from './use-room-activity-availability';
import type { RoomActivityKind } from '../../../../../../packages/contracts/room-activities';

type PresenceState = 'loading' | 'ready' | 'unavailable';

type RoomWorkspaceProps = {
  roomId: string;
  role: string;
  ownerId: string;
  isOwner: boolean;
  members: RoomMember[];
  memberPresence: Record<string, 'online' | 'offline'>;
  memberStatusText: Record<string, string>;
  hiddenPresenceMembers: Set<string>;
  liveRoomMemberIds: Set<string>;
  presenceState: PresenceState;
  onMemberRemoved(memberId: string): void;
  onRefreshMembers(): void;
  onOpenTools(): void;
  onInvite?: () => void;
};

const MIN_SIDE_WIDTH = 260;
const MAX_SIDE_WIDTH = 640;

export function RoomWorkspace(props: RoomWorkspaceProps) {
  return (
    <RoomCallProvider key={`call:${props.roomId}`} roomId={props.roomId} isOwner={props.isOwner}>
      <RoomWorkspaceLayout {...props} />
    </RoomCallProvider>
  );
}

function clampSideWidth(width: number): number {
  const viewportMax = typeof window === 'undefined' ? MAX_SIDE_WIDTH : Math.max(MIN_SIDE_WIDTH, window.innerWidth - 360);
  const max = Math.max(MIN_SIDE_WIDTH, Math.min(MAX_SIDE_WIDTH, viewportMax));
  return Math.round(Math.max(MIN_SIDE_WIDTH, Math.min(width, max)));
}

function RoomWorkspaceLayout({
  roomId,
  role,
  ownerId,
  isOwner,
  members,
  memberPresence,
  memberStatusText,
  hiddenPresenceMembers,
  liveRoomMemberIds,
  presenceState,
  onMemberRemoved,
  onRefreshMembers,
  onOpenTools,
  onInvite,
}: RoomWorkspaceProps) {
  const workspaceRef = useRef<HTMLDivElement>(null);
  const sideRef = useRef<HTMLElement>(null);
  const resizeRef = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null);
  const [stageView, setStageView] = useState<'player' | 'activity' | 'guide' | 'call' | 'browser'>('player');
  const [activitySelection, setActivitySelection] = useState<RoomActivityKind | 'current' | null>(null);
  const [activityControlsTarget, setActivityControlsTarget] = useState<HTMLDivElement | null>(null);
  const [streamingService, setStreamingService] = useState<RoomStreamingService | null>(null);
  const availableActivity = useRoomActivityAvailability(roomId, stageView === 'activity' && activitySelection !== null);
  const seenActivityId = useRef<string | null>(null);
  useEffect(() => {
    if (!availableActivity) return;
    if (seenActivityId.current === availableActivity.id) return;
    seenActivityId.current = availableActivity.id;
    setStageView('activity');
    setActivitySelection('current');
  }, [availableActivity]);
  const [sideTool, setSideTool] = useState('chat');
  const [sideWidth, setSideWidth] = useState<number | null>(null);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [theaterMode, setTheaterMode] = useState(false);
  const cinemaMode = nativeFullscreen || theaterMode;
  const [chatHidden, setChatHidden] = useState(false);
  const [chatUnread, setChatUnread] = useState(0);
  const [playbackAvailable, setPlaybackAvailable] = useState(false);
  useEffect(() => {
    const openChat = (event: Event) => {
      if (event instanceof CustomEvent && event.detail === roomId) setSideTool('chat');
    };
    window.addEventListener('watch:open-room-chat', openChat);
    return () => window.removeEventListener('watch:open-room-chat', openChat);
  }, [roomId]);
  const call = useRoomCall();
  const connected = useConnectedCall();
  const callStarted = call.isActive || call.isJoining;
  const callLabel = call.audio.participants.length > 0 ? `Call · ${call.audio.participants.length + 1}` : 'Call';
  const activeSideTool = sideTool === 'call' && !callStarted ? 'chat' : sideTool;
  const screenRequesting = connected?.screen.screenShare.phase === 'requesting';
  const localCallIdentity = call.audio.room?.localParticipant.identity;
  const callParticipantIds = useMemo(() => {
    const ids = new Set<string>();
    for (const participant of call.audio.participants) ids.add(participant.identity.toLowerCase());
    if (call.isActive && localCallIdentity) ids.add(localCallIdentity.toLowerCase());
    return ids;
  }, [call.audio.participants, call.isActive, localCallIdentity]);
  const callMediaCount =
    (connected ? connected.screen.screenShare.remoteScreenTracks.length : 0) +
    (connected?.screen.screenShare.previewTrack && connected.screen.screenShare.phase !== 'off' ? 1 : 0) +
    (connected?.camera.camera.cameraEnabled ? 1 : 0) +
    (connected?.camera.remoteCameraTracks.length ?? 0);

  useEffect(() => {
    if (!callStarted && sideTool === 'call') setSideTool('chat');
  }, [callStarted, sideTool]);

  useEffect(() => {
    if (!screenRequesting) return;
    setSideTool('call');
    setStageView('call');
  }, [screenRequesting]);

  const selectStage = useCallback((next: 'player' | 'activity' | 'guide' | 'call' | 'browser') => {
    setStageView(next);
  }, []);
  const openActivity = useCallback((kind?: RoomActivityKind) => {
    setActivitySelection(kind ?? 'current');
    setStageView('activity');
  }, []);
  const openService = useCallback((service: RoomStreamingService) => {
    setStreamingService(service);
    setStageView('guide');
  }, []);

  useEffect(() => {
    const workspace = workspaceRef.current;
    if (!workspace) return;
    const webkitDocument = document as Document & { webkitFullscreenElement?: Element | null };
    const sync = () => {
      const fullscreenElement = document.fullscreenElement ?? webkitDocument.webkitFullscreenElement ?? null;
      const active = fullscreenElement === workspace;
      setNativeFullscreen(active);
      if (active) setTheaterMode(false);
      else setChatHidden(false);
    };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    sync();
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, []);

  useEffect(() => {
    if (!theaterMode) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      setTheaterMode(false);
      setChatHidden(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [theaterMode]);

  const toggleWorkspaceFullscreen = useCallback(async () => {
    const workspace = workspaceRef.current;
    if (!workspace) return;
    const webkitDocument = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const fullscreenElement = document.fullscreenElement ?? webkitDocument.webkitFullscreenElement ?? null;
    if (fullscreenElement === workspace) {
      const exit = typeof document.exitFullscreen === 'function'
        ? document.exitFullscreen.bind(document)
        : webkitDocument.webkitExitFullscreen?.bind(document);
      await exit?.();
      return;
    }
    if (theaterMode) {
      setTheaterMode(false);
      setChatHidden(false);
      return;
    }
    setChatHidden(true);
    try {
      if (typeof workspace.requestFullscreen === 'function') {
        await workspace.requestFullscreen();
      } else {
        const webkitWorkspace = workspace as HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void };
        if (webkitWorkspace.webkitRequestFullscreen) await webkitWorkspace.webkitRequestFullscreen();
        else throw new Error('Fullscreen is unavailable.');
      }
      if ((document.fullscreenElement ?? webkitDocument.webkitFullscreenElement) !== workspace) {
        setTheaterMode(true);
      }
    } catch {
      setTheaterMode(true);
    }
  }, [theaterMode]);

  useEffect(() => {
    function handleGlobalKeyDown(event: KeyboardEvent) {
      if (
        event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
        event.key.toLowerCase() !== 'f'
      ) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest('input, textarea, select, [role="textbox"], [contenteditable="true"]'))
      ) return;
      if (document.querySelector('dialog[open], [role="menu"]')) return;
      const fullscreenElement = document.fullscreenElement;
      const workspace = workspaceRef.current;
      if (stageView === 'activity' && workspace?.querySelector('[data-piano-keyboard]')) return;
      if (fullscreenElement && workspace && fullscreenElement !== workspace) return;
      event.preventDefault();
      void toggleWorkspaceFullscreen();
    }
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [toggleWorkspaceFullscreen, stageView]);

  const handleResizePointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0) return;
    const side = sideRef.current;
    if (!side) return;
    event.preventDefault();
    resizeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: side.getBoundingClientRect().width,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }, []);

  const handleResizePointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const state = resizeRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    setSideWidth(clampSideWidth(state.startWidth + (state.startX - event.clientX)));
  }, []);

  const handleResizeEnd = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const state = resizeRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    resizeRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }, []);

  const handleResizeKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const current = sideWidth ?? sideRef.current?.getBoundingClientRect().width ?? 360;
      let next = current;
      if (event.key === 'ArrowLeft') next = current + 24;
      else if (event.key === 'ArrowRight') next = current - 24;
      else if (event.key === 'Home') next = MIN_SIDE_WIDTH;
      else if (event.key === 'End') next = MAX_SIDE_WIDTH;
      setSideWidth(clampSideWidth(next));
    },
    [sideWidth],
  );

  const workspaceStyle =
    sideWidth !== null ? ({ '--room-side-width': `${sideWidth}px` } as CSSProperties) : undefined;

  return (
    <div className={`room-workspace${theaterMode ? ' is-theater' : ''}${cinemaMode && chatHidden ? ' is-chat-hidden' : ''}`} ref={workspaceRef} style={workspaceStyle}>
      <div className="room-screen">
        <div className="room-toolbar">
          <div className="room-toolbar-main">
            <RoomCommunicationPanel />
            <div className="room-stage-switch" role="group" aria-label="Stage view">
              <button type="button" aria-label="Player" title="Player" aria-pressed={stageView === 'player'}
                onClick={() => selectStage('player')}>
                <HugeiconsIcon icon={PlayIcon} size={16} aria-hidden />
                <span className="stage-control-label">Player</span>
              </button>
              <button type="button" aria-label="Activities" title="Activities" aria-pressed={stageView === 'activity'}
                onClick={() => {
                  setActivitySelection(stageView === 'activity' ? null : availableActivity ? 'current' : null);
                  selectStage('activity');
                }}>
                <HugeiconsIcon icon={GameController01Icon} size={16} aria-hidden />
                <span className="stage-control-label">Activities{availableActivity && <span> · Live</span>}</span>
                {availableActivity && <span className="stage-compact-indicator" aria-hidden />}
              </button>
              {streamingService && (
                <button type="button" aria-label="Sharing guide" title="Sharing guide"
                  aria-pressed={stageView === 'guide'} onClick={() => selectStage('guide')}>
                  <HugeiconsIcon icon={Video01Icon} size={16} aria-hidden />
                  <span className="stage-control-label stage-label-full">Sharing guide</span>
                  <span className="stage-control-label stage-label-short">Guide</span>
                </button>
              )}
              <button type="button" aria-label={`Call media (${callMediaCount})`} title="Call media"
                aria-pressed={stageView === 'call'} onClick={() => selectStage('call')}>
                <HugeiconsIcon icon={Video01Icon} size={16} aria-hidden />
                <span className="stage-control-label stage-label-full">Call media{callMediaCount > 0 ? ` · ${callMediaCount}` : ''}</span>
                <span className="stage-control-label stage-label-short">Call{callMediaCount > 0 ? ` · ${callMediaCount}` : ''}</span>
                {callMediaCount > 0 && <span className="stage-compact-count" aria-hidden>{callMediaCount}</span>}
              </button>
              <button type="button" aria-label="Virtual browser" title="Virtual browser"
                aria-pressed={stageView === 'browser'} onClick={() => selectStage('browser')}>
                <HugeiconsIcon icon={BrowserIcon} size={16} aria-hidden />
                <span className="stage-control-label stage-label-full">Virtual browser</span>
                <span className="stage-control-label stage-label-short">Browser</span>
              </button>
            </div>
          </div>
          <div className="room-toolbar-actions">

            {cinemaMode && <button
              className="room-fullscreen-toggle"
              type="button"
              aria-label={chatHidden ? 'Show chat and room tools' : 'Hide chat and room tools'}
              title={chatHidden ? 'Show chat' : 'Hide chat'}
              aria-controls="room-conversation"
              aria-pressed={!chatHidden}
              onClick={() => setChatHidden(hidden => !hidden)}
            >
              <HugeiconsIcon icon={Message01Icon} size={18} aria-hidden />
            </button>}
            <button
              className={`room-fullscreen-toggle${cinemaMode ? ' has-label' : ''}`}
              type="button"
              aria-label={cinemaMode ? 'Exit fullscreen' : 'Enter fullscreen'}
              title={cinemaMode ? 'Exit fullscreen' : 'Enter fullscreen'}
              aria-pressed={cinemaMode}
              onClick={() => void toggleWorkspaceFullscreen()}
            >
              <HugeiconsIcon icon={cinemaMode ? Minimize01Icon : Maximize01Icon} size={18} aria-hidden />
              {cinemaMode && <span>Exit fullscreen</span>}
            </button>
            {stageView === 'activity' && <div className="room-toolbar-activity" ref={setActivityControlsTarget} />}
          </div>
        </div>
        <div className="room-stage">
          <div className="room-stage-view" hidden={stageView !== 'player'}>
            <PlaybackPanel
              roomId={roomId}
              role={role}
              ownerId={ownerId}
              pictureInPictureActive={stageView === 'player'}
              onOpenCallMedia={() => selectStage('call')}
              onInvite={onInvite}
              onOpenBrowser={() => selectStage('browser')}
              onOpenActivity={openActivity}
              onOpenService={openService}
              workspaceRef={workspaceRef}
              onToggleWorkspaceFullscreen={toggleWorkspaceFullscreen}
              onPlaybackAvailable={setPlaybackAvailable}
            />
          </div>
            <div className="room-stage-view" hidden={stageView !== 'activity'}>
              {activitySelection ? (
              <RoomPlayActivityPanel
                key={activitySelection}
                roomId={roomId}
                initialSession={availableActivity}
                onSessionOpened={id => { seenActivityId.current = id; }}
                initialKind={activitySelection === 'current' ? undefined : activitySelection}
                visible={stageView === 'activity'}
                onClose={() => { setActivitySelection(null); selectStage('player'); }}
                controlsTarget={activityControlsTarget}
                roomOwner={isOwner}
              />
              ) : <RoomActivityPicker session={availableActivity} onOpen={openActivity} />}
            </div>
          {streamingService && (
            <div className="room-stage-view" hidden={stageView !== 'guide'}>
              <RoomStreamingGuide key={streamingService[1]} service={streamingService}
                visible={stageView === 'guide'}
                onBack={() => selectStage('player')} onShare={() => selectStage('call')} />
            </div>
          )}
          <div className="room-stage-view" hidden={stageView !== 'call'}>
            {stageView === 'call' ? (
              <RoomCallStage ownerId={ownerId} onShowPlayer={() => selectStage('player')} />
            ) : null}
          </div>
          <div className="room-stage-view" hidden={stageView !== 'browser'}>
            <SharedBrowserPanel
              roomId={roomId}
              ownerId={ownerId}
              isOwner={isOwner}
              members={members}
            />
          </div>
        </div>
      </div>
      <div
        className="room-resize-handle"
        role="separator"
        aria-label="Resize chat panel"
        aria-orientation="vertical"
        aria-valuemin={MIN_SIDE_WIDTH}
        aria-valuemax={MAX_SIDE_WIDTH}
        aria-valuenow={sideWidth ?? undefined}
        aria-valuetext={sideWidth ? `${Math.round(sideWidth)} pixels` : 'Default chat width'}
        tabIndex={0}
        title="Drag to resize chat"
        onPointerDown={handleResizePointerDown}
        onPointerMove={handleResizePointerMove}
        onPointerUp={handleResizeEnd}
        onPointerCancel={handleResizeEnd}
        onLostPointerCapture={handleResizeEnd}
        onKeyDown={handleResizeKeyDown}
      />
      <aside
        id="room-conversation"
        className="room-side"
        aria-label="Room tools"
        tabIndex={-1}
        ref={sideRef}
      >
        <button
          className="room-more"
          type="button"
          aria-haspopup="dialog"
          aria-label="Room options"
          onClick={onOpenTools}
        >
          <HugeiconsIcon icon={MoreHorizontalIcon} size={22} aria-hidden />
        </button>
        <SectionSwitcher
          label="Room tools"
          selected={activeSideTool}
          onSelect={next => {
            setSideTool(next);
            if (next === 'people' || next === 'chat') onRefreshMembers();
          }}
          sections={[
            {
              id: 'chat',
              label: 'Chat',
              icon: Message01Icon,
              badge: chatUnread,
              content: <ChatPanel key={`chat:${roomId}`} roomId={roomId} role={role} playbackAvailable={playbackAvailable} mentionMembers={members}
                viewingChat={activeSideTool === 'chat' && !(cinemaMode && chatHidden)} onUnreadCountChange={setChatUnread} />,
            },
            {
              id: 'people',
              label: 'People',
              icon: UserGroupIcon,
              content: (
                <RoomPeoplePanel
                  roomId={roomId}
                  ownerId={ownerId}
                  members={members}
                  memberPresence={memberPresence}
                  memberStatusText={memberStatusText}
                  hiddenPresenceMembers={hiddenPresenceMembers}
                  liveRoomMemberIds={liveRoomMemberIds}
                  callParticipantIds={callParticipantIds}
                  presenceState={presenceState}
                  canRemoveMembers={isOwner}
                  onMemberRemoved={onMemberRemoved}
                />
              ),
            },
            ...(callStarted
              ? [
                  {
                    id: 'call',
                    label: callLabel,
                    icon: Call02Icon,
                    content: <RoomCallPanel key={`call-panel:${roomId}`} />,
                  },
                ]
              : []),
          ]}
        />
      </aside>
    </div>
  );
}
