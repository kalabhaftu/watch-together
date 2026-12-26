import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontalIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import './styles/room-message-menu.css';

export function useDesktopRoomMessageMenu() {
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  function openAt(event: MouseEvent<HTMLElement>) {
    event.preventDefault();
    setPosition({ x: event.clientX, y: event.clientY });
  }
  function openFromButton() {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) setPosition({ x: rect.right, y: rect.bottom });
  }
  const close = useCallback(() => setPosition(null), []);
  return { position, triggerRef, openAt, openFromButton, close };
}

export function DesktopRoomMessageMenu({ menu, children }: {
  menu: ReturnType<typeof useDesktopRoomMessageMenu>;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const { position, triggerRef, close } = menu;
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel || !position) return;
    const rect = panel.getBoundingClientRect();
    panel.style.left = `${Math.max(8, Math.min(position.x, window.innerWidth - rect.width - 8))}px`;
    panel.style.top = `${Math.max(8, Math.min(position.y, window.innerHeight - rect.height - 8))}px`;
    panel.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  }, [position]);
  useEffect(() => {
    if (!position) return;
    function outside(event: PointerEvent) {
      if (!panelRef.current?.contains(event.target as Node)) close();
    }
    function keydown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        triggerRef.current?.focus();
      }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', keydown);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', keydown);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [position, close, triggerRef]);
  return (
    <>
      <button ref={triggerRef} className="desktop-room-message-menu-trigger" type="button"
        aria-label="Message actions" aria-expanded={Boolean(position)} onClick={menu.openFromButton}>
        <HugeiconsIcon icon={MoreHorizontalIcon} size={18} aria-hidden />
      </button>
      {position && createPortal(
        <div ref={panelRef} className="desktop-room-message-menu" role="group" aria-label="Message actions"
          style={{ left: position.x, top: position.y }}
          onClick={(event) => { if ((event.target as HTMLElement).closest('button')) close(); }}>
          {children}
        </div>,
        document.body,
      )}
    </>
  );
}
