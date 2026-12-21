'use client';

import {
  useCallback,
  useEffect,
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
  presenceState: PresenceState;
  onOpenTools(): void;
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
  presenceState,
  onOpenTools,
}: RoomWorkspaceProps) {
  const workspaceRef = useRef<HTMLDivElement>(null);
  const fullscreenToggleRef = useRef<(() => void) | null>(null);
  const theaterOverflowRef = useRef<string | null>(null);
  const sideRef = useRef<HTMLElement>(null);
  const resizeRef = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null);
  const [stageView, setStageView] = useState<'player' | 'call' | 'browser'>('player');
  const autoStageRef = useRef(false);
  const previousAutoStageRef = useRef<'player' | 'browser' | null>(null);
  const previousAutoMediaKeysRef = useRef<Set<string>>(new Set());
  const [sideTool, setSideTool] = useState('chat');
  const [sideWidth, setSideWidth] = useState<number | null>(null);
  const [cinemaMode, setCinemaMode] = useState(false);
  const call = useRoomCall();
  const connected = useConnectedCall();
  const callStarted = call.isActive || call.isJoining;
  const callLabel = call.audio.participants.length > 0 ? `Call · ${call.audio.participants.length + 1}` : 'Call';
  const activeSideTool = sideTool === 'call' && !callStarted ? 'chat' : sideTool;
  const screenActive = connected ? connected.screen.screenShare.phase !== 'off' : false;
  const screenRequesting = connected?.screen.screenShare.phase === 'requesting';
  const cameraActive = connected ? connected.camera.camera.cameraEnabled : false;
  const remoteCameraTracks = connected ? connected.camera.remoteCameraTracks : [];
  const localScreenTrackKey = connected?.screen.screenShare.previewTrack?.mediaStreamTrack.id;
  const localCameraTrackKey = connected?.camera.camera.localCameraTrack?.sid;
  const callMediaCount =
    (connected ? connected.screen.screenShare.remoteScreenTracks.length : 0) +
    (localScreenTrackKey && screenActive ? 1 : 0) +
    remoteCameraTracks.length +
    (cameraActive ? 1 : 0);
  const autoMediaKeys = new Set<string>();
  if (screenActive && localScreenTrackKey) autoMediaKeys.add(`local-screen:${localScreenTrackKey}`);
  if (cameraActive && localCameraTrackKey) autoMediaKeys.add(`local-camera:${localCameraTrackKey}`);
  if (connected) {
    for (const entry of connected.screen.screenShare.remoteScreenTracks) {
      autoMediaKeys.add(`remote-screen:${entry.key}`);
    }
    for (const entry of remoteCameraTracks) {
      autoMediaKeys.add(`remote-camera:${entry.key}`);
    }
  }

  useEffect(() => {
    if (!callStarted && sideTool === 'call') setSideTool('chat');
  }, [callStarted, sideTool]);

  useEffect(() => {
    if (!screenRequesting) return;
    setSideTool('call');
    setStageView('call');
  }, [screenRequesting]);

  useEffect(() => {
    const previousKeys = previousAutoMediaKeysRef.current;
    const hasNewMedia = [...autoMediaKeys].some((key) => !previousKeys.has(key));
    previousAutoMediaKeysRef.current = autoMediaKeys;

    if (autoMediaKeys.size === 0) {
      if (autoStageRef.current) {
        autoStageRef.current = false;
        const previousStage = previousAutoStageRef.current;
        previousAutoStageRef.current = null;
        setStageView((current) => current === 'call' ? previousStage ?? 'player' : current);
      }
      return;
    }

    if (hasNewMedia) {
      if (!autoStageRef.current) previousAutoStageRef.current = stageView === 'call' ? null : stageView;
      autoStageRef.current = true;
      setStageView('call');
      if (callStarted) setSideTool('call');
    }
  }, [autoMediaKeys, callStarted, stageView]);

  const selectStage = useCallback((next: 'player' | 'call' | 'browser') => {
    autoStageRef.current = false;
    previousAutoStageRef.current = null;
    setStageView(next);
  }, []);

  useEffect(() => {
    const workspace = workspaceRef.current;
    if (!workspace) return;
    const webkitDocument = document as Document & { webkitFullscreenElement?: Element | null };
    const sync = () => {
      const fullscreenElement = document.fullscreenElement ?? webkitDocument.webkitFullscreenElement ?? null;
      const active = fullscreenElement === workspace || workspace.classList.contains('is-theater');
      setCinemaMode(active);
      if (!active && theaterOverflowRef.current !== null) {
        document.body.style.overflow = theaterOverflowRef.current;
        theaterOverflowRef.current = null;
      }
    };
    const observer = new MutationObserver(sync);
    observer.observe(workspace, { attributes: true, attributeFilter: ['class'] });
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    sync();
    return () => {
      observer.disconnect();
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, []);

  const toggleWorkspaceFullscreen = useCallback(async () => {
    if (fullscreenToggleRef.current) {
      fullscreenToggleRef.current();
      return;
    }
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
    if (workspace.classList.contains('is-theater')) {
      workspace.classList.remove('is-theater');
      return;
    }
    try {
      if (typeof workspace.requestFullscreen === 'function') {
        await workspace.requestFullscreen();
      } else {
        const webkitWorkspace = workspace as HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void };
        if (webkitWorkspace.webkitRequestFullscreen) await webkitWorkspace.webkitRequestFullscreen();
        else throw new Error('Fullscreen is unavailable.');
      }
    } catch {
      theaterOverflowRef.current = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      workspace.classList.add('is-theater');
    }
  }, []);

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
      if (fullscreenElement && workspace && fullscreenElement !== workspace) return;
      event.preventDefault();
      void toggleWorkspaceFullscreen();
    }
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [toggleWorkspaceFullscreen]);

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
    <div className="room-workspace" ref={workspaceRef} style={workspaceStyle}>
      <div className="room-screen">
        <div className="room-toolbar">
          <RoomCommunicationPanel />
          <div className="room-stage-switch" role="group" aria-label="Stage view">
            <button
              type="button"
              aria-pressed={stageView === 'player'}
              onClick={() => selectStage('player')}
            >
              <HugeiconsIcon icon={PlayIcon} size={16} aria-hidden />
              Player
            </button>
            <button
              type="button"
              aria-pressed={stageView === 'call'}
              onClick={() => selectStage('call')}
            >
              <HugeiconsIcon icon={Video01Icon} size={16} aria-hidden />
              Call media{callMediaCount > 0 ? ` · ${callMediaCount}` : ''}
            </button>
            <button
              type="button"
              aria-pressed={stageView === 'browser'}
              onClick={() => selectStage('browser')}
            >
              <HugeiconsIcon icon={BrowserIcon} size={16} aria-hidden />
              Virtual browser
            </button>
          </div>
          <button
            className="room-fullscreen-toggle"
            type="button"
            aria-label={cinemaMode ? 'Exit fullscreen' : 'Fullscreen with chat'}
            title={cinemaMode ? 'Exit fullscreen' : 'Fullscreen with chat'}
            aria-pressed={cinemaMode}
            onClick={() => void toggleWorkspaceFullscreen()}
          >
            <HugeiconsIcon icon={cinemaMode ? Minimize01Icon : Maximize01Icon} size={18} aria-hidden />
          </button>
        </div>
        <div className="room-stage">
          <div className="room-stage-view" hidden={stageView !== 'player'}>
            <PlaybackPanel
              roomId={roomId}
              role={role}
              workspaceRef={workspaceRef}
              fullscreenToggleRef={fullscreenToggleRef}
              onFullscreenModeChange={setCinemaMode}
            />
          </div>
          <div className="room-stage-view" hidden={stageView !== 'call'}>
            <RoomCallStage ownerId={ownerId} />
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
          onSelect={setSideTool}
          sections={[
            {
              id: 'chat',
              label: 'Chat',
              icon: Message01Icon,
              content: <ChatPanel key={`chat:${roomId}`} roomId={roomId} role={role} />,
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
                  presenceState={presenceState}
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
