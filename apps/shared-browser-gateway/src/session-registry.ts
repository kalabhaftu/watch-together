import { createHash, createHmac } from 'node:crypto';
import {
  readSharedBrowserGrantIntrospectionResponse,
  type SharedBrowserGatewayGrant,
  type SharedBrowserGatewaySessionLease,
} from '../../../packages/contracts/shared-browser-gateway.js';
import { NekoAdminClient, createNekoMemberProfile, type NekoMemberProfile } from './neko-admin-client.js';
import type { NekoWebSocketProxyConnection } from './neko-websocket-proxy.js';
import { nekoOriginForSession } from './route-paths.js';
import { SharedBrowserSupervisorLeaseClient } from './supervisor-lease-client.js';
import type { ConnectionOptions } from 'node:tls';
import { remoteNekoTls, type RemoteNekoCredentials } from './remote-neko-transport.js';

const UNAVAILABLE_MESSAGE = 'Shared browser session is unavailable.';
const OPAQUE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/u;

export type GatewayNekoIdentity = Readonly<{
  grantToken: string;
  grant: SharedBrowserGatewayGrant;
  username: string;
  cookie: string;
  origin: URL;
  admin: NekoAdminClient;
  remoteTls?: ConnectionOptions;
}>;

export type GatewaySessionRegistryOptions = {
  identitySecret: Buffer;
  leases: SharedBrowserSupervisorLeaseClient;
  maxConnections: number;
  remote?: RemoteNekoCredentials;
};

type StoredIdentity = GatewayNekoIdentity & {
  readonly key: string;
  readonly adminToken: string;
  readonly nekoSessionId: string;
  readonly remoteFingerprint?: string;
  revoking: boolean;
  lastUsedAt: number;
};

function unavailable(): Error {
  return new Error(UNAVAILABLE_MESSAGE);
}

function isCanonicalOpaqueToken(value: unknown): value is string {
  return typeof value === 'string' && OPAQUE_TOKEN_PATTERN.test(value);
}

function identityKey(grant: SharedBrowserGatewayGrant, token: string): string {
  return `${grant.sessionId}:${grant.userId}:${createHash('sha256').update(token).digest('hex')}`;
}

function copyGrant(grant: SharedBrowserGatewayGrant): SharedBrowserGatewayGrant {
  return Object.freeze({
    roomId: grant.roomId,
    sessionId: grant.sessionId,
    userId: grant.userId,
    permission: grant.permission,
    revision: grant.revision,
    expiresAt: grant.expiresAt,
  });
}

function sameProfile(left: NekoMemberProfile, right: NekoMemberProfile): boolean {
  return left.name === right.name &&
    left.avatar === right.avatar &&
    left.is_admin === right.is_admin &&
    left.can_login === right.can_login &&
    left.can_connect === right.can_connect &&
    left.can_watch === right.can_watch &&
    left.can_host === right.can_host &&
    left.can_share_media === right.can_share_media &&
    left.can_access_clipboard === right.can_access_clipboard &&
    left.sends_inactive_cursor === right.sends_inactive_cursor &&
    left.can_see_inactive_cursors === right.can_see_inactive_cursors &&
    Object.keys(left.plugins).length === 0 && Object.keys(right.plugins).length === 0;
}

function validateGrant(token: string, value: SharedBrowserGatewayGrant): SharedBrowserGatewayGrant {
  if (!isCanonicalOpaqueToken(token)) throw unavailable();
  const parsed = readSharedBrowserGrantIntrospectionResponse({ grant: value });
  if (!parsed?.grant || Date.parse(parsed.grant.expiresAt) <= Date.now()) throw unavailable();
  return parsed.grant;
}

function validateLease(lease: SharedBrowserGatewaySessionLease, grant: SharedBrowserGatewayGrant): void {
  const leaseSessionExpiry = Date.parse(lease.expiresAt);
  const grantExpiry = Date.parse(grant.expiresAt);
  if (
    lease.sessionId !== grant.sessionId ||
    lease.roomId !== grant.roomId ||
    lease.revision !== grant.revision ||
    !Number.isFinite(leaseSessionExpiry) ||
    !Number.isFinite(grantExpiry) ||
    leaseSessionExpiry < grantExpiry ||
    Date.parse(lease.leaseExpiresAt) <= Date.now()
  ) throw unavailable();
}

function profileFor(grant: SharedBrowserGatewayGrant): NekoMemberProfile {
  return createNekoMemberProfile('Watch participant', grant.permission === 'controller');
}

export class GatewaySessionRegistry {
  private readonly secret: Buffer;
  private readonly leases: SharedBrowserSupervisorLeaseClient;
  private readonly maxConnections: number;
  private readonly remote?: RemoteNekoCredentials;
  private readonly identities = new Map<string, StoredIdentity>();
  private readonly identityKeyByGrant = new Map<string, string>();
  private readonly connectionsByGrant = new Map<string, Set<NekoWebSocketProxyConnection>>();
  private readonly locks = new Map<string, Promise<void>>();
  private pendingIdentities = 0;
  private closing = false;

  constructor(options: GatewaySessionRegistryOptions) {
    if (!Buffer.isBuffer(options.identitySecret) || options.identitySecret.byteLength !== 32) throw unavailable();
    if (!(options.leases instanceof SharedBrowserSupervisorLeaseClient)) throw unavailable();
    if (!Number.isSafeInteger(options.maxConnections) || options.maxConnections < 1 || options.maxConnections > 500) {
      throw unavailable();
    }

    this.secret = Buffer.from(options.identitySecret);
    this.leases = options.leases;
    this.maxConnections = options.maxConnections;
    this.remote = options.remote;
  }

  async ensure(token: string, value: SharedBrowserGatewayGrant, touch = true): Promise<GatewayNekoIdentity> {
    let grant: SharedBrowserGatewayGrant;
    try {
      grant = validateGrant(token, value);
    } catch {
      if (isCanonicalOpaqueToken(token)) await this.revokeGrant(token).catch(() => undefined);
      throw unavailable();
    }
    if (this.closing) throw unavailable();

    const key = identityKey(grant, token);
    return this.withIdentityLock(key, async () => {
      if (this.closing) throw unavailable();
      this.identityKeyByGrant.set(token, key);
      try {
        const lease = await this.leases.getSessionLease(grant.sessionId);
        try {
          validateLease(lease, grant);
        } catch {
          await this.destroyIdentity(this.identities.get(key));
          throw unavailable();
        }

        if (lease.remote && !this.remote) throw unavailable();
        const origin = lease.remote ? new URL(lease.remote.origin) : nekoOriginForSession(grant.sessionId);
        const remoteTls = lease.remote && this.remote ? remoteNekoTls(lease.remote, this.remote) : undefined;
        const existing = this.identities.get(key);
        if (existing && (
          existing.revoking ||
          existing.grantToken !== token ||
          existing.adminToken !== lease.nekoAdminToken ||
          existing.origin.origin !== origin.origin ||
          existing.remoteFingerprint !== lease.remote?.serverFingerprint
        )) {
          await this.destroyIdentity(existing);
        }

        const current = this.identities.get(key);
        // Reconciliation must not recreate an identity retired or revoked during inspection.
        if (!touch && !current) throw unavailable();
        if (current) {
          if (
            grant.revision < current.grant.revision ||
            (grant.revision === current.grant.revision && grant.permission !== current.grant.permission)
          ) {
            await this.destroyIdentity(current);
            throw unavailable();
          }

          if (grant.revision !== current.grant.revision || grant.permission !== current.grant.permission) {
            const profile = profileFor(grant);
            const permissionChanged = grant.permission !== current.grant.permission;
            if (permissionChanged) this.closeGrantConnections(token);
            try {
              await current.admin.updateProfile(current.username, profile);
            } catch {
              await this.destroyIdentity(current);
              throw unavailable();
            }
          }

          const updated: StoredIdentity = {
            ...current,
            grantToken: token,
            grant: copyGrant(grant),
            lastUsedAt: touch ? Date.now() : current.lastUsedAt,
          };
          this.identities.set(key, updated);
          this.identityKeyByGrant.set(token, key);
          return this.publicIdentity(updated);
        }

        // Allow a bounded overlap while a tab rotates its grant.
        if (this.identities.size + this.pendingIdentities >= this.maxConnections * 2) throw unavailable();
        this.pendingIdentities += 1;
        try {
          const username = this.deriveIdentity('username', grant, token);
          const password = this.deriveIdentity('password', grant, token);
          const profile = profileFor(grant);
          const admin = new NekoAdminClient({ origin, adminToken: lease.nekoAdminToken, remoteTls });
          let sessionId: string | undefined;
          let cookie: string | undefined;
          try {
            const member = await admin.ensureMember({ username, password, profile });
            await admin.deleteSession(member.id);
            const session = await admin.login({ username, password });
            if (session.id !== member.id || !sameProfile(session.profile, profile)) throw unavailable();
            sessionId = session.id;
            cookie = session.cookie;
          } catch {
            await admin.deleteSession(sessionId ?? username).catch(() => undefined);
            await admin.deleteMember(username).catch(() => undefined);
            throw unavailable();
          }

          const identity: StoredIdentity = {
            key,
            grantToken: token,
            grant: copyGrant(grant),
            username,
            cookie: cookie!,
            origin,
            remoteTls,
            remoteFingerprint: lease.remote?.serverFingerprint,
            admin,
            adminToken: lease.nekoAdminToken,
            nekoSessionId: sessionId!,
            revoking: false,
            lastUsedAt: Date.now(),
          };
          this.identities.set(key, identity);
          this.identityKeyByGrant.set(token, key);
          return this.publicIdentity(identity);
        } finally {
          this.pendingIdentities -= 1;
        }
      } catch {
        if (this.identityKeyByGrant.get(token) === key && this.identities.get(key)?.grantToken !== token) {
          this.identityKeyByGrant.delete(token);
        }
        throw unavailable();
      }
    });
  }

  attachConnection(token: string, connection: NekoWebSocketProxyConnection): void {
    if (this.closing || !isCanonicalOpaqueToken(token) || connection.closed) throw unavailable();
    const key = this.identityKeyByGrant.get(token);
    const identity = key ? this.identities.get(key) : undefined;
    if (!identity || identity.revoking || identity.grantToken !== token || Date.parse(identity.grant.expiresAt) <= Date.now()) {
      throw unavailable();
    }

    if (this.activeConnectionCount() >= this.maxConnections) throw unavailable();
    identity.lastUsedAt = Date.now();
    const connections = this.connectionsByGrant.get(token) ?? new Set<NekoWebSocketProxyConnection>();
    connections.add(connection);
    this.connectionsByGrant.set(token, connections);
  }

  activeGrantSnapshots(): Array<{ grantToken: string; grant: SharedBrowserGatewayGrant }> {
    const snapshots: Array<{ grantToken: string; grant: SharedBrowserGatewayGrant }> = [];
    for (const identity of this.identities.values()) {
      const token = identity.grantToken;
      const connections = this.connectionsByGrant.get(token);
      if (connections) {
        for (const connection of connections) {
          if (connection.closed) connections.delete(connection);
        }
        if (connections.size === 0) this.connectionsByGrant.delete(token);
      }
      snapshots.push({ grantToken: token, grant: copyGrant(identity.grant) });
    }
    return snapshots;
  }

  activeSessionIds(): string[] {
    const sessionIds = new Set<string>();
    for (const [token, connections] of this.connectionsByGrant) {
      for (const connection of connections) {
        if (connection.closed) connections.delete(connection);
      }
      if (connections.size === 0) {
        this.connectionsByGrant.delete(token);
        continue;
      }
      const key = this.identityKeyByGrant.get(token);
      const identity = key ? this.identities.get(key) : undefined;
      if (identity && identity.grantToken === token && !identity.revoking) {
        sessionIds.add(identity.grant.sessionId);
      }
    }
    return [...sessionIds].sort();
  }

  async revokeGrant(token: string): Promise<void> {
    this.closeGrantConnections(token);
    const key = this.identityKeyByGrant.get(token);
    if (!key) return;
    await this.withIdentityLock(key, async () => {
      const identity = this.identities.get(key);
      if (identity?.grantToken === token) await this.destroyIdentity(identity);
      else if (this.identityKeyByGrant.get(token) === key) this.identityKeyByGrant.delete(token);
    });
  }

  async retireIdleIdentities(): Promise<void> {
    const cutoff = Date.now() - 30_000;
    const candidates = [...this.identities.values()].filter((identity) => identity.lastUsedAt <= cutoff);
    // Bound concurrent Neko admin requests during cleanup.
    for (let offset = 0; offset < candidates.length; offset += 50) {
      await Promise.all(candidates.slice(offset, offset + 50).map((candidate) =>
        this.withIdentityLock(candidate.key, async () => {
          const identity = this.identities.get(candidate.key);
          if (!identity || identity.lastUsedAt > cutoff) return;
          const connections = this.connectionsByGrant.get(identity.grantToken);
          if (connections && [...connections].some((connection) => !connection.closed)) {
            identity.lastUsedAt = Date.now();
            return;
          }
          await this.destroyIdentity(identity);
        }).catch(() => undefined),
      ));
    }
  }

  async closeAll(): Promise<void> {
    this.closing = true;
    for (const token of this.connectionsByGrant.keys()) this.closeGrantConnections(token);
    const keys = [...this.identities.keys()].sort();
    for (const key of keys) {
      await this.withIdentityLock(key, async () => {
        const identity = this.identities.get(key);
        if (identity) await this.destroyIdentity(identity);
      }).catch(() => undefined);
    }
    for (const token of this.connectionsByGrant.keys()) this.closeGrantConnections(token);
  }

  private deriveIdentity(kind: 'username' | 'password', grant: SharedBrowserGatewayGrant, token: string): string {
    const message = `watch-shared-browser/v2/${kind}\0${grant.sessionId}\0${grant.userId}\0${token}`;
    const digest = createHmac('sha256', this.secret).update(message, 'utf8').digest('base64url');
    return kind === 'username' ? `wb_${digest}` : digest;
  }

  private publicIdentity(identity: StoredIdentity): GatewayNekoIdentity {
    return Object.freeze({
      grantToken: identity.grantToken,
      grant: copyGrant(identity.grant),
      username: identity.username,
      cookie: identity.cookie,
      origin: new URL(identity.origin.href),
      remoteTls: identity.remoteTls,
      admin: identity.admin,
    });
  }

  private closeGrantConnections(token: string): void {
    const connections = this.connectionsByGrant.get(token);
    if (!connections) return;
    for (const connection of connections) {
      try {
        connection.close(1008);
      } catch {
        // The connection is already closing or was torn down by its transport.
      }
    }
    connections.clear();
    this.connectionsByGrant.delete(token);
  }

  private activeConnectionCount(): number {
    let count = 0;
    for (const [token, connections] of this.connectionsByGrant) {
      for (const connection of connections) {
        if (connection.closed) connections.delete(connection);
      }
      if (connections.size === 0) this.connectionsByGrant.delete(token);
      else count += connections.size;
    }
    return count;
  }

  private async destroyIdentity(identity: StoredIdentity | undefined): Promise<void> {
    if (!identity) return;
    this.closeGrantConnections(identity.grantToken);
    identity.revoking = true;
    try {
      await identity.admin.deleteMember(identity.username);
    } catch {
      throw unavailable();
    }
    if (this.identities.get(identity.key) === identity) this.identities.delete(identity.key);
    if (this.identityKeyByGrant.get(identity.grantToken) === identity.key) {
      this.identityKeyByGrant.delete(identity.grantToken);
    }
  }

  private async withIdentityLock<T>(key: string, operation: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(key) ?? Promise.resolve();
    let release: () => void = () => undefined;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tail = previous.catch(() => undefined).then(() => current);
    this.locks.set(key, tail);
    await previous.catch(() => undefined);
    try {
      return await operation();
    } finally {
      release();
      if (this.locks.get(key) === tail) this.locks.delete(key);
    }
  }
}
