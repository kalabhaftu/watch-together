import type { NextRequest } from 'next/server';
import {
  isMessageAttachmentId,
  isSafeMessageAttachmentFileName,
  MAX_MESSAGE_ATTACHMENT_BYTES,
  MAX_MESSAGE_ATTACHMENT_FILE_NAME_LENGTH,
  readMessageAttachmentUploadResponse,
} from '../../../../../../../packages/contracts/message-attachments';
import { buildApiUrl, isSameOriginWrite, proxyJson, readSessionCookie } from '../../proxy-http';

const MAX_UPLOAD_RESPONSE_BYTES = 16 * 1024;
const SAFE_ATTACHMENT_MEDIA_TYPES = new Set([
  'application/octet-stream',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
]);

type RouteContext = { params: Promise<{ segments?: string[] }> };
type AttachmentRoute =
  | { kind: 'upload-room'; path: string }
  | { kind: 'upload-conversation'; path: string }
  | { kind: 'download'; path: string }
  | { kind: 'discard'; path: string };

export async function proxyMessageAttachmentRequest(request: NextRequest, context: RouteContext): Promise<Response> {
  if (request.nextUrl.searchParams.size > 0) {
    return errorResponse(400, 'Message attachment routes do not accept query parameters.');
  }
  const { segments: providedSegments } = await context.params;
  const route = matchRoute(request.method, providedSegments ?? []);
  if (!route) return errorResponse(404, 'Message attachment route not found.');

  if (route.kind !== 'download' && !isSameOriginWrite(request)) return errorResponse(403);
  if ((route.kind === 'download' || route.kind === 'discard') && hasRequestBody(request)) {
    return errorResponse(415, 'This message attachment route does not accept a body.');
  }

  const endpoint = buildApiUrl(route.path);
  if (!endpoint) return errorResponse(503);
  const headers = new Headers({ accept: route.kind === 'download' ? 'application/octet-stream' : 'application/json' });
  const sessionCookie = readSessionCookie(request);
  if (sessionCookie) headers.set('cookie', sessionCookie);
  const origin = request.headers.get('origin');
  if (origin) headers.set('origin', origin);

  const upload = route.kind === 'upload-room' || route.kind === 'upload-conversation';
  if (upload) {
    const uploadHeaders = readUploadHeaders(request);
    if (!uploadHeaders.ok) return errorResponse(uploadHeaders.status, uploadHeaders.message);
    headers.set('content-type', 'application/octet-stream');
    headers.set('content-length', String(uploadHeaders.sizeBytes));
    headers.set('x-file-name', uploadHeaders.encodedFileName);
  }

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, route.kind === 'download'
      ? {
          method: 'GET',
          headers,
          cache: 'no-store',
          redirect: 'manual',
          signal: request.signal,
        }
      : route.kind === 'discard'
      ? {
          method: 'DELETE',
          headers,
          cache: 'no-store',
          redirect: 'manual',
          signal: request.signal,
        }
      : {
          method: 'POST',
          headers,
          body: request.body,
          cache: 'no-store',
          redirect: 'manual',
          signal: request.signal,
          duplex: 'half',
        } as RequestInit & { duplex: 'half' });
  } catch {
    return errorResponse(503);
  }

  if (!upstream.ok) {
    const retryAfter = upstream.headers.get('retry-after');
    await upstream.body?.cancel().catch(() => undefined);
    return errorResponse(upstream.status, errorMessage(upstream.status), retryAfter);
  }

  if (route.kind === 'download') return binaryResponse(upstream);
  if (route.kind === 'discard') {
    await upstream.body?.cancel().catch(() => undefined);
    return upstream.status === 204
      ? new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } })
      : errorResponse(502);
  }
  const payload = await readBoundedJson(upstream, MAX_UPLOAD_RESPONSE_BYTES);
  const normalized = readMessageAttachmentUploadResponse(payload);
  return normalized ? proxyJson(normalized, upstream.status) : errorResponse(502);
}

export function rejectMessageAttachmentMethod(_request: NextRequest): Response {
  return errorResponse(405, 'Method not allowed.');
}

function matchRoute(method: string, segments: string[]): AttachmentRoute | null {
  if (method === 'POST' && segments.length === 2 && segments[0] === 'rooms' && isMessageAttachmentId(segments[1])) {
    return { kind: 'upload-room', path: `/message-attachments/rooms/${segments[1]!.toLowerCase()}` };
  }
  if (method === 'POST' && segments.length === 2 && segments[0] === 'conversations' && isMessageAttachmentId(segments[1])) {
    return { kind: 'upload-conversation', path: `/message-attachments/conversations/${segments[1]!.toLowerCase()}` };
  }
  if (method === 'GET' && segments.length === 1 && isMessageAttachmentId(segments[0])) {
    return { kind: 'download', path: `/message-attachments/${segments[0]!.toLowerCase()}` };
  }
  if (method === 'DELETE' && segments.length === 1 && isMessageAttachmentId(segments[0])) {
    return { kind: 'discard', path: `/message-attachments/${segments[0]!.toLowerCase()}` };
  }
  return null;
}

function readUploadHeaders(request: NextRequest):
  | { ok: true; sizeBytes: number; encodedFileName: string }
  | { ok: false; status: number; message: string } {
  if (request.headers.get('content-type') !== 'application/octet-stream' || !request.body) {
    return { ok: false, status: 415, message: 'Send one message attachment as an octet-stream body.' };
  }
  const rawSize = request.headers.get('content-length');
  if (rawSize === null) return { ok: false, status: 411, message: 'The attachment size is required.' };
  if (!/^[1-9]\d*$/.test(rawSize)) return { ok: false, status: 400, message: 'The attachment size is invalid.' };
  const sizeBytes = Number(rawSize);
  if (!Number.isSafeInteger(sizeBytes)) return { ok: false, status: 400, message: 'The attachment size is invalid.' };
  if (sizeBytes > MAX_MESSAGE_ATTACHMENT_BYTES) {
    return { ok: false, status: 413, message: 'Message attachments must be 4 MiB or smaller.' };
  }

  const encodedFileName = request.headers.get('x-file-name');
  if (!encodedFileName || encodedFileName.length > MAX_MESSAGE_ATTACHMENT_FILE_NAME_LENGTH * 12 || /[^\x20-\x7e]/.test(encodedFileName)) {
    return { ok: false, status: 400, message: 'The attachment filename is invalid.' };
  }
  let fileName: string;
  try {
    fileName = decodeURIComponent(encodedFileName);
  } catch {
    return { ok: false, status: 400, message: 'The attachment filename is invalid.' };
  }
  if (!isSafeMessageAttachmentFileName(fileName) ||
    encodeURIComponent(fileName).toLowerCase() !== encodedFileName.toLowerCase()) {
    return { ok: false, status: 400, message: 'The attachment filename is invalid.' };
  }
  return { ok: true, sizeBytes, encodedFileName };
}

function hasRequestBody(request: NextRequest): boolean {
  const length = request.headers.get('content-length');
  return request.body !== null || (length !== null && length !== '0') || request.headers.has('content-type');
}

async function readBoundedJson(response: Response, maxBytes: number): Promise<unknown> {
  if (!response.body || response.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() !== 'application/json') {
    await response.body?.cancel().catch(() => undefined);
    return null;
  }
  const length = response.headers.get('content-length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > maxBytes)) {
    await response.body.cancel().catch(() => undefined);
    return null;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
  } catch {
    return null;
  }
}

function binaryResponse(upstream: Response): Response {
  const mediaType = upstream.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
  const rawSize = upstream.headers.get('content-length');
  const contentDisposition = upstream.headers.get('content-disposition');
  if (upstream.status !== 200 || !upstream.body || !mediaType || !SAFE_ATTACHMENT_MEDIA_TYPES.has(mediaType) ||
    rawSize === null || !/^[1-9]\d*$/.test(rawSize) || Number(rawSize) > MAX_MESSAGE_ATTACHMENT_BYTES ||
    !isSafeContentDisposition(contentDisposition)) {
    void upstream.body?.cancel().catch(() => undefined);
    return errorResponse(502);
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      'Cache-Control': 'private, no-store',
      'Content-Disposition': contentDisposition,
      'Content-Length': rawSize,
      'Content-Type': mediaType,
      'Vary': 'Cookie',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function isSafeContentDisposition(value: string | null): value is string {
  if (!value || value.length > 1_024 || /[\r\n]/.test(value)) return false;
  return value === 'inline' || /^attachment; filename\*=UTF-8''(?:[A-Za-z0-9._~+-]|%[0-9A-Fa-f]{2})+$/.test(value);
}

function errorMessage(status: number): string {
  if (status === 401) return 'Sign in to use message attachments.';
  if (status === 403) return 'You are not allowed to access that message attachment.';
  if (status === 404) return 'Message attachment not found or no longer available.';
  if (status === 409) return 'The message attachment could not be used.';
  if (status === 413) return 'Message attachments must be 4 MiB or smaller.';
  if (status === 429) return 'Too many attachment requests. Try again shortly.';
  if (status === 400 || status === 411 || status === 415 || status === 422) return 'Check the attachment and try again.';
  return 'The message attachment service is temporarily unavailable.';
}

function errorResponse(status: number, message = errorMessage(status), retryAfter?: string | null): Response {
  const safeStatus = status >= 400 && status < 500 ? status : 503;
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Cookie' });
  if (status === 429 && retryAfter && /^\d{1,4}$/.test(retryAfter) && Number(retryAfter) <= 3600) {
    headers.set('Retry-After', retryAfter);
  }
  return proxyJson({ message }, safeStatus, headers);
}
