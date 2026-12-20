'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { authRequest, readPublicUser, type PublicUser } from './auth-client';
import { ProfileAvatar } from './profile-photos/profile-avatar';

const Viewer = createContext<PublicUser | null | undefined>(undefined);
export const useViewer = () => useContext(Viewer);

export function ViewerProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>();
  const path = usePathname();
  useEffect(() => {
    let generation = 0;
    async function refresh() {
      const current = ++generation;
      const viewer = await authRequest('me', 'GET')
        .then(readPublicUser)
        .catch(() => null);
      if (generation === current) setUser(viewer);
    }
    void refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('watch:viewer-change', refresh);
    return () => {
      generation++;
      window.removeEventListener('focus', refresh);
      window.removeEventListener('watch:viewer-change', refresh);
    };
  }, [path]);

  return <Viewer.Provider value={user}>{children}</Viewer.Provider>;
}

export function ViewerLink() {
  const viewer = useViewer();
  const path = usePathname();
  if (viewer === undefined) return null;
  if (viewer)
    return (
      <Link className="viewer-link" href="/account" aria-label={'Account for ' + viewer.profile.displayName}>
        <ProfileAvatar
          userId={viewer.id}
          initials={viewer.profile.displayName.slice(0, 1).toUpperCase()}
          className="viewer-avatar"
        />
        <span>{viewer.profile.displayName}</span>
      </Link>
    );
  // These pages provide their own sign-in flow to retain the current destination or invitation.
  if (['/login', '/register', '/join', '/friends', '/messages'].includes(path)) return null;
  return (
    <Link className="top-action" href={path === '/' ? '/login' : '/login?next=' + encodeURIComponent(path)}>
      Sign in
    </Link>
  );
}
