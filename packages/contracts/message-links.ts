export type MessageTextPart = string | { url: string; label: string };

/** Recognize explicit HTTPS links without loading remote content. */
export function splitMessageLinks(content: string): MessageTextPart[] {
  const parts: MessageTextPart[] = [];
  const pattern = /https:\/\/[^\s<>"'`]+/giu;
  let end = 0;
  for (const match of content.matchAll(pattern)) {
    const start = match.index;
    if (start > 0 && /[\p{L}\p{N}_]/u.test(content[start - 1]!)) continue;
    let label = match[0].replace(/[.,!?;:]+$/u, '');
    while (label.endsWith(')') && (label.match(/\)/gu)?.length ?? 0) > (label.match(/\(/gu)?.length ?? 0)) {
      label = label.slice(0, -1);
    }
    if (label.length > 2048 || /[\\\u0000-\u001f\u007f]/u.test(label)) continue;
    try {
      const url = new URL(label);
      if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) continue;
      if (start > end) parts.push(content.slice(end, start));
      parts.push({ url: url.toString(), label });
      end = start + label.length;
    } catch {
      // Leave malformed URLs as plain text.
    }
  }
  if (end < content.length) parts.push(content.slice(end));
  return parts;
}
