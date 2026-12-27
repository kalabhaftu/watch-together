import { confirmAction } from '../ui/confirm-action';

export function confirmBlock(username: string) {
  return confirmAction(
    `Block @${username}? This removes your friendship or pending request and stops direct messages. You may still share rooms.`,
    'Block account',
  );
}
