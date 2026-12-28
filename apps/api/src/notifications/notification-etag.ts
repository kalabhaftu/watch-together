import { createHash } from 'node:crypto';

function digest(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

// Include the account and query so a validator from another session or page cannot match.
export function notificationPageEtag(accountId: string, query: unknown, page: unknown): string {
  const scope = digest(`notification-account-v1:${accountId}`);
  const content = digest(JSON.stringify([scope, query, page]));
  return `"n1.${scope}.${content}"`;
}
