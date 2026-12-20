export function confirmBlock(username: string) {
  return window.confirm(
    `Block @${username}? This removes your friendship or pending request and stops direct messages. You may still share rooms.`,
  );
}
