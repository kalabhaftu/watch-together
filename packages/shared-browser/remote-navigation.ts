import type { SharedBrowserNekoInput } from './neko-adapter';

const CONTROL = 0xffe3;
const ALT = 0xffe9;
const SHIFT = 0xffe1;
const ENTER = 0xff0d;
const LEFT = 0xff51;
const RIGHT = 0xff53;
const SHIFTED_KEYS: Readonly<Record<string, string>> = {
  '~': '`', '!': '1', '@': '2', '#': '3', '$': '4', '%': '5', '^': '6', '&': '7',
  '*': '8', '(': '9', ')': '0', '_': '-', '+': '=', '{': '[', '}': ']', '|': '\\',
  ':': ';', '"': "'", '<': ',', '>': '.', '?': '/',
};
const ADDRESS_FOCUS_DELAY_MS = 1_500;
const KEY_HOLD_MS = 45;
const CHORD_KEY_DELAY_MS = 20;
const ADDRESS_CHARACTER_DELAY_MS = 45;
const CONTROL_READY_TIMEOUT_MS = 8_000;
const activeSequences = new WeakSet<SharedBrowserNekoInput>();

export function normalizeSharedBrowserAddress(value: string): string | null {
  const trimmed = value.trim();
  if (!/^https?:\/\//i.test(trimmed) || trimmed.length > 2048 || /[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  const authority = trimmed.match(/^https?:\/\/([^/?#]*)/i)?.[1];
  if (!authority || authority.includes('@')) return null;
  try {
    const url = new URL(trimmed);
    // The egress proxy permits only the default HTTP and HTTPS ports.
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password || url.port) return null;
    const normalized = url.href;
    return normalized.length <= 2048 && /^[\x21-\x7e]+$/.test(normalized) ? normalized : null;
  } catch {
    return null;
  }
}

function characterKeys(character: string): number[] {
  if (/^[A-Z]$/.test(character)) return [SHIFT, character.toLowerCase().charCodeAt(0)];
  const base = SHIFTED_KEYS[character];
  if (base) return [SHIFT, base.charCodeAt(0)];
  if (/^[\x20-\x7e]$/.test(character)) return [character.charCodeAt(0)];
  throw new Error('The address contains an unsupported character.');
}

async function sendChord(input: SharedBrowserNekoInput, keys: number[], isActive: () => boolean) {
  const held: number[] = [];
  let released = true;
  try {
    for (const key of keys) {
      if (!isActive() || !input.key(key, true)) throw new Error('Browser control is no longer available.');
      held.push(key);
      if (held.length < keys.length) await pause(CHORD_KEY_DELAY_MS);
    }
    await pause(KEY_HOLD_MS);
  } finally {
    for (const key of held.reverse()) {
      try {
        if (!input.key(key, false)) released = false;
      } catch {
        released = false;
      }
    }
  }
  if (!released) throw new Error('Browser control was interrupted.');
}

function pause(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

export type SharedBrowserNavigation = 'back' | 'forward' | 'refresh' | { address: string };

export const SHARED_BROWSER_TEXT_LIMIT = 128;

export function isSharedBrowserText(value: string): boolean {
  return value.length > 0 && value.length <= SHARED_BROWSER_TEXT_LIMIT && /^[\x20-\x7e]+$/.test(value);
}

async function withInputSequence(input: SharedBrowserNekoInput, isActive: () => boolean, action: () => Promise<void>) {
  if (activeSequences.has(input) || !isActive()) throw new Error('Browser control is unavailable.');
  activeSequences.add(input);
  try {
    const deadline = Date.now() + CONTROL_READY_TIMEOUT_MS;
    while (!input.isReady()) {
      if (!isActive() || Date.now() >= deadline) throw new Error('Browser control is not ready. Try again.');
      await pause(100);
    }
    if (!isActive()) throw new Error('Browser control is no longer available.');
    await action();
  } finally {
    activeSequences.delete(input);
  }
}

/** Types into the remotely focused field without accessing either device's clipboard. */
export async function sendSharedBrowserText(input: SharedBrowserNekoInput, text: string, isActive: () => boolean): Promise<void> {
  if (!isSharedBrowserText(text)) throw new Error('Use up to 128 printable ASCII characters.');
  await withInputSequence(input, isActive, async () => {
    for (const character of text) {
      await sendChord(input, characterKeys(character), isActive);
      await pause(ADDRESS_CHARACTER_DELAY_MS);
    }
  });
}

export async function sendSharedBrowserNavigation(
  input: SharedBrowserNekoInput,
  navigation: SharedBrowserNavigation,
  isActive: () => boolean,
): Promise<void> {
  const address = typeof navigation === 'object' ? normalizeSharedBrowserAddress(navigation.address) : null;
  if (typeof navigation === 'object' && !address) throw new Error('Enter an HTTP or HTTPS address without credentials or a custom port.');
  await withInputSequence(input, isActive, async () => {
    if (navigation === 'back') await sendChord(input, [ALT, LEFT], isActive);
    else if (navigation === 'forward') await sendChord(input, [ALT, RIGHT], isActive);
    else if (navigation === 'refresh') await sendChord(input, [CONTROL, 0x72], isActive);
    else if (address) {
      await sendChord(input, [CONTROL, 0x6c], isActive);
      // Chromium may still be focusing its address bar after the shortcut.
      await pause(ADDRESS_FOCUS_DELAY_MS);
      for (const character of address) {
        await sendChord(input, characterKeys(character), isActive);
        await pause(ADDRESS_CHARACTER_DELAY_MS);
      }
      await sendChord(input, [ENTER], isActive);
    }
  });
}
