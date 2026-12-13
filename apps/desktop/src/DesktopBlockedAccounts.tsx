import type { BlockedAccount } from './desktop-social-contracts';
import { DesktopProfileAvatar } from './DesktopProfileAvatar';

type DesktopBlockedAccountsProps = {
  viewerId: string;
  accounts: BlockedAccount[];
  actionId: string | null;
  onUnblock(account: BlockedAccount): void;
};

export function DesktopBlockedAccounts({ viewerId, accounts, actionId, onUnblock }: DesktopBlockedAccountsProps) {
  return (
    <section className="desktop-blocked-section" aria-labelledby="desktop-blocked-title">
      <div className="desktop-conversation-list-heading"><h3 id="desktop-blocked-title">Blocked accounts</h3><span>{accounts.length}</span></div>
      <p className="desktop-blocked-description">Blocked accounts cannot message you or see your presence and shared-room chat. They remain in any rooms you share.</p>
      {accounts.length ? (
        <ul className="desktop-blocked-list">
          {accounts.map((account) => (
            <li key={account.userId}>
              <DesktopProfileAvatar viewerId={viewerId} targetId={account.userId} initials={Array.from(account.displayName)[0]?.toUpperCase() ?? 'W'} />
              <span className="desktop-blocked-account"><strong>{account.displayName}</strong><small>@{account.username}</small></span>
              <button className="text-button" type="button" onClick={() => onUnblock(account)} disabled={actionId !== null}>
                {actionId === account.userId ? 'Unblocking…' : 'Unblock'}
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="desktop-blocked-empty">No blocked accounts.</p>}
    </section>
  );
}
