import type { SharedBrowserScreenPreset } from '../../../packages/contracts/shared-browser.js';
import type { SharedBrowserRemoteEndpoint } from '../../../packages/contracts/shared-browser-remote.js';

export type SupervisorSessionStatus = 'starting' | 'running' | 'stopping' | 'stopped' | 'failed';
export type SupervisorWorkerKind = 'local' | 'cloud';

export type SupervisorSessionRecord = {
  sessionId: string;
  roomId: string | null;
  expiresAt: string | null;
  screen: SharedBrowserScreenPreset | null;
  revision: number;
  controllerUserId: string | null;
  status: SupervisorSessionStatus;
  nekoAdminToken: string | null;
  containerId: string | null;
  remote: SharedBrowserRemoteEndpoint | null;
  workerKind: SupervisorWorkerKind;
  cloudProfileId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SupervisorWorkerStart = {
  sessionId: string;
  roomId: string;
  expiresAt: string;
  screen: SharedBrowserScreenPreset;
  nekoAdminToken: string;
  cloudProfileId?: string;
};

export type SupervisorWorkerReference = {
  containerId: string;
  remote?: SharedBrowserRemoteEndpoint;
};

export interface SupervisorWorkerRuntime {
  ensureStarted(input: SupervisorWorkerStart, previous?: SupervisorWorkerReference, kind?: SupervisorWorkerKind): Promise<SupervisorWorkerReference>;
  isRunning(input: SupervisorWorkerReference, session: SupervisorWorkerStart): Promise<boolean>;
  stop(sessionId: string, input?: SupervisorWorkerReference, kind?: SupervisorWorkerKind): Promise<void>;
}

export interface SupervisorSessionStore {
  get(sessionId: string): Promise<SupervisorSessionRecord | null>;
  list(): Promise<SupervisorSessionRecord[]>;
  put(record: SupervisorSessionRecord): Promise<void>;
  pruneTerminal(updatedBefore: number): Promise<void>;
  withSessionLock<T>(sessionId: string, operation: () => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
