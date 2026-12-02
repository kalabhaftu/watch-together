import type { DirectMessageTypingEvent } from '../../../../../packages/contracts/direct-messages';

export function DirectMessageTypingIndicator({ user }: { user: DirectMessageTypingEvent | null }) {
  if (!user) return null;
  return (
    <p className="direct-message-typing" role="status" aria-live="polite">
      {user.displayName} is typing…
    </p>
  );
}
