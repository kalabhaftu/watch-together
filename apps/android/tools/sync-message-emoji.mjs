import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const source = new URL('../../../packages/contracts/message-emoji.ts', import.meta.url);
const target = new URL('../app/src/main/java/com/watch/app/feature/chat/MessageEmojiCatalog.kt', import.meta.url);
const contract = await readFile(source, 'utf8');
const entries = [...contract.matchAll(/\{ emoji: '([^']+)', keywords: \[([^\]]*)\] \}/gu)].map((match) => {
  const keywords = [...match[2].matchAll(/'([^']+)'/gu)].map((word) => word[1]);
  if (!keywords.length) throw new Error('An emoji has no keywords.');
  return `    MessageEmoji(${JSON.stringify(match[1])}, listOf(${keywords.map((word) => JSON.stringify(word)).join(', ')})),`;
});
if (!entries.length) throw new Error('No message emoji found.');
const output = `package com.watch.app.feature.chat\n\n// Generated from packages/contracts/message-emoji.ts by tools/sync-message-emoji.mjs.\ndata class MessageEmoji(val emoji: String, val keywords: List<String>)\n\nval messageEmojiCatalog = listOf(\n${entries.join('\n')}\n)\n\nfun searchMessageEmoji(query: String): List<MessageEmoji> {\n    val terms = query.trim().lowercase().split(Regex("\\\\s+")).filter { it.isNotEmpty() }\n    return messageEmojiCatalog.filter { item ->\n        terms.all { term -> item.emoji.contains(term) || item.keywords.any { it.contains(term) } }\n    }\n}\n`;
if (process.argv.includes('--check')) {
  if ((await readFile(target, 'utf8')).replace(/\r\n/gu, '\n') !== output) {
    throw new Error(`Outdated catalog: ${fileURLToPath(target)}`);
  }
} else {
  await writeFile(target, output, 'utf8');
}
