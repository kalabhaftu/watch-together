import type { ConnectionOptions } from 'node:tls';
import { requestRemoteNeko } from './remote-neko-transport.js';

const DEFAULT_TIMEOUT_MS = 5_000;
const MIN_TIMEOUT_MS = 100;
const MAX_TIMEOUT_MS = 30_000;
const MAX_REQUEST_BYTES = 16 * 1024;
const MAX_RESPONSE_BYTES = 32 * 1024;
const MAX_COOKIE_HEADER_BYTES = 4 * 1024;
const MAX_COOKIE_VALUE_LENGTH = 128;
const DEFAULT_COOKIE_NAME = 'NEKO_SESSION';
const SAFE_MEMBER_ID = /^[A-Za-z0-9._-]{1,64}$/u;
const SAFE_COOKIE_NAME = /^[A-Za-z0-9_-]{1,64}$/u;
const SAFE_COOKIE_VALUE = /^[A-Za-z0-9_-]{32,128}$/u;
const SAFE_BEARER_TOKEN = /^[A-Za-z0-9_-]{32,512}$/u;
const REDIRECT_STATUS_MIN = 300;
const REDIRECT_STATUS_MAX = 399;
const MEMBER_CONFLICT_STATUS = 422;
const MEMBER_CONFLICT_MESSAGE = 'member already exists';
const UNAVAILABLE_MESSAGE = 'Shared browser service is unavailable.';

export type NekoMemberProfile = Readonly<{
  name: string;
  avatar: string;
  is_admin: false;
  can_login: true;
  can_connect: true;
  can_watch: true;
  can_host: boolean;
  can_share_media: false;
  can_access_clipboard: false;
  sends_inactive_cursor: false;
  can_see_inactive_cursors: false;
  plugins: Readonly<Record<string, never>>;
}>;

export type NekoMemberData = {
  id: string;
  profile: NekoMemberProfile;
};

export type NekoSessionState = {
  is_connected: boolean;
  is_watching: boolean;
  connected_since?: string;
  not_connected_since?: string;
  watching_since?: string;
  not_watching_since?: string;
};

export type NekoSessionData = {
  id: string;
  profile: NekoMemberProfile;
  state: NekoSessionState;
};

export type NekoLoginResult = NekoSessionData & {
  cookie: string;
};

export type NekoAdminClientOptions = {
  /** A fixed private worker origin, for example http://neko-worker:8080. */
  origin: URL;
  /** The worker's private Neko API token. It is never returned by this client. */
  adminToken: string;
  timeoutMs?: number;
  cookieName?: string;
  remoteTls?: ConnectionOptions;
};

type AuthMode = 'admin' | 'member' | 'none';

type InternalResponse = {
  status: number;
  body: Buffer;
  contentType: string | null;
  setCookies: string[];
};

function unavailable(): Error {
  return new Error(UNAVAILABLE_MESSAGE);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPrivateIpv4(hostname: string): boolean {
  const parts = hostname.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  return parts[0] === 10 ||
    parts[0] === 127 ||
    (parts[0] === 172 && parts[1]! >= 16 && parts[1]! <= 31) ||
    (parts[0] === 192 && parts[1] === 168);
}

function isPrivateWorkerHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/gu, '').replace(/\.$/u, '');
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/u.test(normalized)) return isPrivateIpv4(normalized);
  if (normalized === 'localhost' || normalized === '::1') return true;
  if (/^(?:fc|fd)[0-9a-f]{2}:/u.test(normalized)) return true;
  return !normalized.includes('.') ||
    ['.internal', '.local', '.svc', '.private', '.home.arpa'].some((suffix) => normalized.endsWith(suffix));
}

function validateOptions(options: NekoAdminClientOptions): {
  origin: URL;
  adminToken: string;
  timeoutMs: number;
  cookieName: string;
} {
  let origin: URL;
  try {
    origin = new URL(options.origin.href);
  } catch {
    throw unavailable();
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const cookieName = options.cookieName ?? DEFAULT_COOKIE_NAME;
  if (
    (origin.protocol !== 'http:' && origin.protocol !== 'https:') ||
    !origin.hostname ||
    origin.username ||
    origin.password ||
    (origin.pathname !== '/' && origin.pathname !== '') ||
    origin.search ||
    origin.hash ||
    !isPrivateWorkerHostname(origin.hostname) ||
    typeof options.adminToken !== 'string' ||
    !SAFE_BEARER_TOKEN.test(options.adminToken) ||
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < MIN_TIMEOUT_MS ||
    timeoutMs > MAX_TIMEOUT_MS ||
    !SAFE_COOKIE_NAME.test(cookieName)
  ) {
    throw unavailable();
  }

  return { origin, adminToken: options.adminToken, timeoutMs, cookieName };
}

function memberEndpoint(origin: URL, memberId: string, suffix = ''): URL {
  if (!SAFE_MEMBER_ID.test(memberId) || memberId.startsWith('.') || memberId.startsWith('-') ||
      memberId.endsWith('.') || memberId.endsWith('-')) {
    throw unavailable();
  }
  return new URL(`/api/members/${encodeURIComponent(memberId)}${suffix}`, origin);
}

function sessionEndpoint(origin: URL, sessionId: string): URL {
  if (!SAFE_MEMBER_ID.test(sessionId) || sessionId.startsWith('.') || sessionId.startsWith('-') ||
      sessionId.endsWith('.') || sessionId.endsWith('-')) {
    throw unavailable();
  }
  return new URL(`/api/sessions/${encodeURIComponent(sessionId)}`, origin);
}

function isJsonContentType(value: string | null): boolean {
  return value !== null && /^application\/json(?:\s*;|$)/iu.test(value);
}

function readContentLength(response: Response): number | null {
  const header = response.headers.get('content-length');
  if (header === null) return null;
  if (!/^\d+$/u.test(header)) throw unavailable();
  const length = Number(header);
  if (!Number.isSafeInteger(length) || length > MAX_RESPONSE_BYTES) throw unavailable();
  return length;
}

async function readBoundedBody(response: Response): Promise<Buffer> {
  try {
    readContentLength(response);
  } catch {
    await response.body?.cancel().catch(() => undefined);
    throw unavailable();
  }
  if (!response.body) return Buffer.alloc(0);

  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_RESPONSE_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw unavailable();
      }
      chunks.push(Buffer.from(value));
    }
  } catch {
    await reader.cancel().catch(() => undefined);
    throw unavailable();
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, totalBytes);
}

function parseJson(body: Buffer): unknown {
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body)) as unknown;
  } catch {
    throw unavailable();
  }
}

function parseProfile(value: unknown): NekoMemberProfile | null {
  if (!isRecord(value)) return null;
  const requiredKeys = [
    'name', 'avatar', 'is_admin', 'can_login', 'can_connect', 'can_watch', 'can_host',
    'can_share_media', 'can_access_clipboard', 'sends_inactive_cursor', 'can_see_inactive_cursors', 'plugins',
  ];
  if (Object.keys(value).length !== requiredKeys.length || requiredKeys.some((key) => !Object.hasOwn(value, key))) return null;
  if (
    typeof value.name !== 'string' ||
    typeof value.avatar !== 'string' ||
    value.is_admin !== false ||
    value.can_login !== true ||
    value.can_connect !== true ||
    value.can_watch !== true ||
    typeof value.can_host !== 'boolean' ||
    value.can_share_media !== false ||
    value.can_access_clipboard !== false ||
    value.sends_inactive_cursor !== false ||
    value.can_see_inactive_cursors !== false ||
    !isRecord(value.plugins) || Object.keys(value.plugins).length !== 0
  ) return null;
  return value as unknown as NekoMemberProfile;
}

function profilesMatch(actual: NekoMemberProfile, expected: NekoMemberProfile): boolean {
  return actual.name === expected.name &&
    actual.avatar === expected.avatar &&
    actual.is_admin === expected.is_admin &&
    actual.can_login === expected.can_login &&
    actual.can_connect === expected.can_connect &&
    actual.can_watch === expected.can_watch &&
    actual.can_host === expected.can_host &&
    actual.can_share_media === expected.can_share_media &&
    actual.can_access_clipboard === expected.can_access_clipboard &&
    actual.sends_inactive_cursor === expected.sends_inactive_cursor &&
    actual.can_see_inactive_cursors === expected.can_see_inactive_cursors &&
    Object.keys(actual.plugins).length === 0;
}

function parseMemberData(value: unknown, expectedId: string): NekoMemberData {
  if (!isRecord(value) || value.id !== expectedId) throw unavailable();
  const profile = parseProfile(value.profile);
  if (!profile) throw unavailable();
  return { id: expectedId, profile };
}

function parseSessionData(value: unknown, expectedId?: string): NekoSessionData {
  if (!isRecord(value) || typeof value.id !== 'string' || (expectedId !== undefined && value.id !== expectedId)) {
    throw unavailable();
  }
  // Cookie mode never returns a bearer token in the response body.
  if (Object.hasOwn(value, 'token')) throw unavailable();
  const profile = parseProfile(value.profile);
  if (!profile || !isRecord(value.state) ||
      typeof value.state.is_connected !== 'boolean' || typeof value.state.is_watching !== 'boolean') {
    throw unavailable();
  }
  for (const key of ['connected_since', 'not_connected_since', 'watching_since', 'not_watching_since']) {
    if (Object.hasOwn(value.state, key) && typeof value.state[key] !== 'string') throw unavailable();
  }
  return {
    id: value.id,
    profile,
    state: {
      is_connected: value.state.is_connected,
      is_watching: value.state.is_watching,
      ...(typeof value.state.connected_since === 'string' ? { connected_since: value.state.connected_since } : {}),
      ...(typeof value.state.not_connected_since === 'string' ? { not_connected_since: value.state.not_connected_since } : {}),
      ...(typeof value.state.watching_since === 'string' ? { watching_since: value.state.watching_since } : {}),
      ...(typeof value.state.not_watching_since === 'string' ? { not_watching_since: value.state.not_watching_since } : {}),
    },
  };
}

function parseConflict(body: Buffer, contentType: string | null): boolean {
  if (!isJsonContentType(contentType)) return false;
  let value: unknown;
  try {
    value = parseJson(body);
  } catch {
    return false;
  }
  return isRecord(value) && value.message === MEMBER_CONFLICT_MESSAGE;
}

function isMissingSession(body: Buffer, contentType: string | null): boolean {
  if (!isJsonContentType(contentType)) return false;
  try {
    const value = parseJson(body);
    return isRecord(value) && value.code === 400 && value.message === 'session not found';
  } catch {
    return false;
  }
}

function parseCookieValue(setCookie: string, cookieName: string): string {
  if (Buffer.byteLength(setCookie, 'utf8') > MAX_COOKIE_HEADER_BYTES || /[\r\n\0]/u.test(setCookie)) {
    throw unavailable();
  }
  const segments = setCookie.split(';');
  const pair = segments.shift()?.trim() ?? '';
  const separator = pair.indexOf('=');
  if (separator < 1 || pair.slice(0, separator) !== cookieName) throw unavailable();
  const value = pair.slice(separator + 1);
  if (value.length > MAX_COOKIE_VALUE_LENGTH || !SAFE_COOKIE_VALUE.test(value)) throw unavailable();

  const attributes = new Map<string, string | true>();
  for (const segment of segments) {
    const attribute = segment.trim();
    if (!attribute) continue;
    const equals = attribute.indexOf('=');
    const name = (equals < 0 ? attribute : attribute.slice(0, equals)).trim().toLowerCase();
    const attributeValue = equals < 0 ? true : attribute.slice(equals + 1).trim();
    if (!name || attributes.has(name)) throw unavailable();
    attributes.set(name, attributeValue);
  }

  const sameSite = attributes.get('samesite');
  if (
    attributes.get('secure') !== true ||
    attributes.get('httponly') !== true ||
    (sameSite !== undefined &&
      (typeof sameSite !== 'string' || !['lax', 'none', 'strict'].includes(sameSite.toLowerCase()))) ||
    attributes.has('domain') ||
    attributes.get('path') !== '/'
  ) throw unavailable();

  return `${cookieName}=${value}`;
}

function parseStoredCookie(cookie: string, cookieName: string): string {
  if (Buffer.byteLength(cookie, 'utf8') > MAX_COOKIE_HEADER_BYTES || /[;\r\n\0]/u.test(cookie)) {
    throw unavailable();
  }
  const separator = cookie.indexOf('=');
  if (separator < 1 || cookie.slice(0, separator) !== cookieName) throw unavailable();
  const value = cookie.slice(separator + 1);
  if (value.length > MAX_COOKIE_VALUE_LENGTH || !SAFE_COOKIE_VALUE.test(value)) throw unavailable();
  return `${cookieName}=${value}`;
}

function getSetCookies(response: Response): string[] {
  const headers = response.headers as Headers & { getSetCookie?: () => string[] };
  if (typeof headers.getSetCookie !== 'function') throw unavailable();
  return headers.getSetCookie();
}

export function createNekoMemberProfile(name: string, canHost: boolean): NekoMemberProfile {
  if (typeof name !== 'string' || name.length < 1 || name.length > 64 || /[\u0000-\u001f\u007f]/u.test(name)) {
    throw unavailable();
  }
  return {
    name,
    avatar: '',
    is_admin: false,
    can_login: true,
    can_connect: true,
    can_watch: true,
    can_host: canHost,
    can_share_media: false,
    can_access_clipboard: false,
    sends_inactive_cursor: false,
    can_see_inactive_cursors: false,
    plugins: {},
  };
}

/**
 * Provides only fixed Neko API operations. The origin and API token are fixed at
 * construction, and response bodies/cookies are consumed internally rather than
 * forwarded to the browser.
 */
export class NekoAdminClient {
  private readonly origin: URL;
  private readonly adminToken: string;
  private readonly timeoutMs: number;
  private readonly cookieName: string;
  private readonly remoteTls?: ConnectionOptions;

  constructor(options: NekoAdminClientOptions) {
    const validated = validateOptions(options);
    this.origin = validated.origin;
    this.adminToken = validated.adminToken;
    this.timeoutMs = validated.timeoutMs;
    this.cookieName = validated.cookieName;
    this.remoteTls = options.remoteTls;
  }

  async ensureMember(input: {
    username: string;
    password: string;
    profile: NekoMemberProfile;
  }): Promise<NekoMemberData> {
    this.assertCredentials(input.username, input.password);
    const profile = this.assertProfile(input.profile);
    const response = await this.request('POST', new URL('/api/members', this.origin), 'admin', {
      username: input.username,
      password: input.password,
      profile,
    });

    if (response.status === 200) {
      if (!isJsonContentType(response.contentType)) throw unavailable();
      return this.assertMemberProfile(parseMemberData(parseJson(response.body), input.username), profile);
    }

    if (response.status !== MEMBER_CONFLICT_STATUS || !parseConflict(response.body, response.contentType)) {
      throw unavailable();
    }
    await this.updateProfile(input.username, profile);
    return { id: input.username, profile };
  }

  async login(input: { username: string; password: string }): Promise<NekoLoginResult> {
    this.assertCredentials(input.username, input.password);
    const response = await this.request('POST', new URL('/api/login', this.origin), 'none', {
      username: input.username,
      password: input.password,
    });
    if (response.status !== 200 || !isJsonContentType(response.contentType)) throw unavailable();
    const session = parseSessionData(parseJson(response.body), input.username);
    const cookies = response.setCookies;
    if (cookies.length !== 1) throw unavailable();
    const cookie = parseCookieValue(cookies[0]!, this.cookieName);
    return { ...session, cookie };
  }

  async updateProfile(memberId: string, profile: NekoMemberProfile): Promise<void> {
    const validatedProfile = this.assertProfile(profile);
    const response = await this.request('POST', memberEndpoint(this.origin, memberId), 'admin', validatedProfile);
    if (response.status !== 204 || response.body.byteLength !== 0) throw unavailable();
  }

  async deleteSession(sessionId: string): Promise<void> {
    const response = await this.request('DELETE', sessionEndpoint(this.origin, sessionId), 'admin');
    if (response.status === 404) return;
    // Neko v3.2.0 reports a missing session as a structured HTTP 400.
    if (response.status === 400 && isMissingSession(response.body, response.contentType)) return;
    if (response.status !== 204 || response.body.byteLength !== 0) throw unavailable();
  }

  async deleteMember(memberId: string): Promise<void> {
    const response = await this.request('DELETE', memberEndpoint(this.origin, memberId), 'admin');
    if (response.status === 404) return;
    if (response.status !== 204 || response.body.byteLength !== 0) throw unavailable();
  }

  async whoami(cookie: string, expectedMemberId?: string): Promise<NekoSessionData> {
    const safeCookie = parseStoredCookie(cookie, this.cookieName);
    if (expectedMemberId !== undefined && !SAFE_MEMBER_ID.test(expectedMemberId)) throw unavailable();
    const response = await this.request(
      'GET',
      new URL('/api/whoami', this.origin),
      'member',
      undefined,
      safeCookie,
    );
    if (response.status !== 200 || !isJsonContentType(response.contentType)) throw unavailable();
    return parseSessionData(parseJson(response.body), expectedMemberId);
  }

  private assertCredentials(username: string, password: string): void {
    if (
      typeof username !== 'string' || !SAFE_MEMBER_ID.test(username) ||
      username.startsWith('.') || username.startsWith('-') || username.endsWith('.') || username.endsWith('-') ||
      typeof password !== 'string' || password.length < 1 || password.length > 512 ||
      /[\u0000-\u001f\u007f]/u.test(password)
    ) throw unavailable();
  }

  private assertProfile(profile: NekoMemberProfile): NekoMemberProfile {
    const parsed = parseProfile(profile);
    if (!parsed || parsed !== profile) throw unavailable();
    return parsed;
  }

  private assertMemberProfile(member: NekoMemberData, expectedProfile: NekoMemberProfile): NekoMemberData {
    if (!profilesMatch(member.profile, expectedProfile)) throw unavailable();
    return member;
  }

  private async request(
    method: 'GET' | 'POST' | 'DELETE',
    endpoint: URL,
    auth: AuthMode,
    payload?: unknown,
    cookie?: string,
  ): Promise<InternalResponse> {
    let body: string | undefined;
    if (payload !== undefined) {
      try {
        body = JSON.stringify(payload);
      } catch {
        throw unavailable();
      }
      if (Buffer.byteLength(body, 'utf8') > MAX_REQUEST_BYTES) throw unavailable();
    }

    const headers = new Headers({
      accept: 'application/json',
      'accept-encoding': 'identity',
    });
    if (body !== undefined) headers.set('content-type', 'application/json');
    if (auth === 'admin') headers.set('authorization', `Bearer ${this.adminToken}`);
    if (auth === 'member') {
      if (!cookie) throw unavailable();
      headers.set('cookie', cookie);
    }

    let response: Response;
    try {
      response = this.remoteTls ? await requestRemoteNeko(endpoint, method, headers, body,
        AbortSignal.timeout(this.timeoutMs), this.remoteTls) : await fetch(endpoint, {
        method,
        headers,
        body,
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'manual',
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw unavailable();
    }

    if (response.status >= REDIRECT_STATUS_MIN && response.status <= REDIRECT_STATUS_MAX) {
      await response.body?.cancel().catch(() => undefined);
      throw unavailable();
    }

    const responseBody = await readBoundedBody(response);
    return {
      status: response.status,
      body: responseBody,
      contentType: response.headers.get('content-type'),
      setCookies: getSetCookies(response),
    };
  }
}
