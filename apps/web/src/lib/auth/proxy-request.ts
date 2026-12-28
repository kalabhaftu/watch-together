import { isDataSaverMode, isYouTubeControlsMode, type DataSaverMode, type YouTubeControlsMode } from '../../../../../packages/contracts/account-settings';
import type { NextRequest } from 'next/server';
import { readAccountSessionMutation } from '../../../../../packages/contracts/account-sessions';
import { readAccountDeletionRequest } from '../../../../../packages/contracts/account-deletion';

export const AUTH_SESSION_COOKIE_NAMES = new Set(['watch_session', '__Host-watch_session']);
const MAX_REQUEST_BYTES = 16 * 1024;

export class AuthProxyRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'AuthProxyRequestError';
  }
}

class RequestBodyLimitError extends Error {}
class InvalidRequestBodyError extends Error {}

export function readAuthSessionCookies(request: NextRequest): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;

  const selected = header
    .split(';')
    .map((part) => part.trim())
    .filter((part) => {
      const separator = part.indexOf('=');
      return separator > 0 && AUTH_SESSION_COOKIE_NAMES.has(part.slice(0, separator));
    });

  return selected.length > 0 ? selected.join('; ') : null;
}

export async function readAuthProxyRequestBody(
  request: NextRequest,
  action: string,
): Promise<string | undefined> {
  if (request.method !== 'POST' && request.method !== 'PATCH' && request.method !== 'DELETE') return undefined;
  if ((action === 'logout' || action === 'guest') && request.body === null) return undefined;
  if (action === 'guest' && request.method === 'POST') {
    try {
      if ((await readLimitedBody(request)).length === 0) return undefined;
    } catch (error) {
      if (error instanceof RequestBodyLimitError) {
        throw new AuthProxyRequestError('The submitted information is too large.', 413);
      }
      throw new AuthProxyRequestError('The submitted information could not be read.', 400);
    }
    throw new AuthProxyRequestError('This action does not accept a body.', 400);
  }

  const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json') {
    throw new AuthProxyRequestError('Send the account information as JSON.', 415);
  }

  let body: string;
  try {
    body = await readLimitedBody(request);
  } catch (error) {
    if (error instanceof RequestBodyLimitError) {
      throw new AuthProxyRequestError('The submitted information is too large.', 413);
    }
    if (error instanceof InvalidRequestBodyError) {
      throw new AuthProxyRequestError('Send valid UTF-8 JSON.', 400);
    }
    throw new AuthProxyRequestError('The submitted information could not be read.', 400);
  }

  if (action === 'settings') validateSettingsBody(body);
  if (action === 'discovery-privacy') {
    const values = parseSubmittedBody(body);
    if (!values || Object.keys(values).length !== 1 || typeof values.findableByUsername !== 'boolean') {
      throw new AuthProxyRequestError('Choose a valid username discovery setting.', 400);
    }
  }
  if (action === 'sessions') validateAccountSessionsMutationBody(body);
  if (action === 'account') validateAccountDeletionBody(body);
  if (action === 'guest' && request.method === 'PATCH') validateGuestUpgradeBody(body);
  if (action === 'guest' && request.method === 'DELETE') validateGuestClearBody(body);
  if (action === 'request-password-reset' || action === 'reset-password') {
    validatePasswordResetBody(body, action);
  }
  if (action === 'request-email-change' || action === 'confirm-email-change') {
    validateEmailChangeBody(body, action);
  }
  return body;
}

function validateEmailChangeBody(body: string, action: string): void {
  const values = parseSubmittedBody(body);
  if (action === 'request-email-change') {
    if (!values || Object.keys(values).length !== 2 || typeof values.email !== 'string' ||
      values.email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email) ||
      typeof values.currentPassword !== 'string' || !values.currentPassword ||
      new TextEncoder().encode(values.currentPassword).byteLength > 1024) {
      throw new AuthProxyRequestError('Enter a valid email address and your current password.', 400);
    }
  } else if (!values || Object.keys(values).length !== 1 || typeof values.token !== 'string' ||
    !/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(values.token)) {
    throw new AuthProxyRequestError('This email change link is invalid or expired.', 400);
  }
}

function parseSubmittedBody(body: string): Record<string, unknown> | null {
  let submitted: unknown;
  try {
    submitted = JSON.parse(body);
  } catch {
    return null;
  }
  return typeof submitted === 'object' && submitted !== null && !Array.isArray(submitted)
    ? submitted as Record<string, unknown>
    : null;
}

function validateGuestUpgradeBody(body: string): void {
  const values = parseSubmittedBody(body);
  const fields = values ? Object.keys(values) : [];
  if (
    !values ||
    fields.length !== 2 ||
    !Object.hasOwn(values, 'email') ||
    !Object.hasOwn(values, 'password') ||
    typeof values.email !== 'string' ||
    values.email.length === 0 ||
    values.email.length > 320 ||
    typeof values.password !== 'string' ||
    Array.from(values.password).length < 12 ||
    new TextEncoder().encode(values.password).byteLength > 1024
  ) {
    throw new AuthProxyRequestError('Choose a valid email address and a password with at least 12 characters.', 400);
  }
}

function validateGuestClearBody(body: string): void {
  const values = parseSubmittedBody(body);
  if (
    !values ||
    Object.keys(values).length !== 1 ||
    typeof values.accountId !== 'string'
  ) {
    throw new AuthProxyRequestError('Reload settings and try clearing the guest account again.', 400);
  }
}

function validateAccountDeletionBody(body: string): void {
  let submitted: unknown;
  try {
    submitted = JSON.parse(body);
  } catch {
    throw new AuthProxyRequestError('Send valid JSON.', 400);
  }
  if (!readAccountDeletionRequest(submitted)) {
    throw new AuthProxyRequestError('Enter your current password and type DELETE to confirm.', 400);
  }
}

function validateAccountSessionsMutationBody(body: string): void {
  let submitted: unknown;
  try {
    submitted = JSON.parse(body);
  } catch {
    throw new AuthProxyRequestError('Send valid JSON.', 400);
  }
  if (!readAccountSessionMutation(submitted)) {
    throw new AuthProxyRequestError('Check the session action and try again.', 400);
  }
}

async function readLimitedBody(request: NextRequest): Promise<string> {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw new RequestBodyLimitError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(body);
  } catch {
    throw new InvalidRequestBodyError();
  }
}

function validCustomStatus(value: unknown): value is string | null {
  return value === null || (
    typeof value === 'string' && value.length > 0 && value === value.trim() &&
    Array.from(value).length <= 80 && !/[\u0000-\u001f\u007f]/u.test(value)
  );
}


function validDataSaverMode(value: unknown): value is DataSaverMode {
  return isDataSaverMode(value);
}

function validYouTubeControlsMode(value: unknown): value is YouTubeControlsMode {
  return isYouTubeControlsMode(value);
}

function validateSettingsBody(body: string): void {
  let submitted: unknown;
  try {
    submitted = JSON.parse(body);
  } catch {
    throw new AuthProxyRequestError('Send valid JSON.', 400);
  }
  if (typeof submitted !== 'object' || submitted === null || Array.isArray(submitted)) {
    throw new AuthProxyRequestError('Check your account settings and try again.', 400);
  }

  const fields = Object.keys(submitted);
  const hasPresence = Object.hasOwn(submitted, 'showPresenceToFriends');
  const hasStatus = Object.hasOwn(submitted, 'customStatus');
  const hasDataSaverMode = Object.hasOwn(submitted, 'dataSaverMode');
  const hasYouTubeControlsMode = Object.hasOwn(submitted, 'youtubeControlsMode');
  const settings = submitted as Record<string, unknown>;
  if (
    fields.length === 0 || fields.length > 4 ||
    fields.some((field) =>
      field !== 'showPresenceToFriends' &&
      field !== 'customStatus' &&
      field !== 'dataSaverMode' &&
      field !== 'youtubeControlsMode',
    ) ||
    (!hasPresence && !hasStatus && !hasDataSaverMode && !hasYouTubeControlsMode) ||
    (hasPresence && typeof settings.showPresenceToFriends !== 'boolean') ||
    (hasStatus && !validCustomStatus(settings.customStatus)) ||
    (hasDataSaverMode && !validDataSaverMode(settings.dataSaverMode)) ||
    (hasYouTubeControlsMode && !validYouTubeControlsMode(settings.youtubeControlsMode))
  ) {
    throw new AuthProxyRequestError('Check your account settings and try again.', 400);
  }
}

function validatePasswordResetBody(body: string, action: string): void {
  let submitted: unknown;
  try {
    submitted = JSON.parse(body);
  } catch {
    throw new AuthProxyRequestError('Send valid JSON.', 400);
  }
  if (typeof submitted !== 'object' || submitted === null || Array.isArray(submitted)) {
    throw new AuthProxyRequestError('Check the submitted information and try again.', 400);
  }

  const values = submitted as Record<string, unknown>;
  const fields = Object.keys(values);
  if (action === 'request-password-reset') {
    if (
      fields.length !== 1 || fields[0] !== 'email' || typeof values.email !== 'string' ||
      values.email.length === 0 || values.email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)
    ) throw new AuthProxyRequestError('Enter a valid email address.', 400);
    return;
  }

  if (
    fields.length !== 2 || !Object.hasOwn(values, 'token') || !Object.hasOwn(values, 'password') ||
    typeof values.token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(values.token) ||
    typeof values.password !== 'string' || Array.from(values.password).length < 12 ||
    new TextEncoder().encode(values.password).byteLength > 1024
  ) {
    throw new AuthProxyRequestError('Choose a password with at least 12 characters and try again.', 400);
  }
}
