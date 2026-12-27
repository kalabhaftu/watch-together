import { NextRequest, NextResponse } from 'next/server';
import { ACCOUNT_EXPORT_MAX_BYTES } from '../../../../../../packages/contracts/account-export';
import { readAccountExportV6 } from '../../../../../../packages/contracts/account-export-report-escalations';
import { readAccountExportV9 } from '../../../../../../packages/contracts/account-export-security-notifications';
import { readAccountExportV8 } from '../../../../../../packages/contracts/account-export-media-notifications';
import { readAccountExportV7 } from '../../../../../../packages/contracts/account-export-direct-calls';
import { readAuthSessionCookies } from '@/lib/auth/proxy-request';
import { requestOriginMatches } from '../proxy-http';

const PRIVATE_HEADERS = {
  'Cache-Control': 'private, no-store',
  Pragma: 'no-cache',
  Vary: 'Cookie',
  'X-Content-Type-Options': 'nosniff',
} satisfies Record<string, string>;

class ExportBodyTooLarge extends Error {}

export async function proxyAccountExport(request: NextRequest, version: 6 | 7 | 8 | 9 = 6): Promise<NextResponse> {
  const fetchSite = request.headers.get('sec-fetch-site');
  const origin = request.headers.get('origin');
  if (fetchSite === 'cross-site') return errorResponse('This request is not allowed.', 403);
  if (origin) {
    if (!requestOriginMatches(request, origin)) return errorResponse('This request is not allowed.', 403);
  }

  const configuredApi = process.env.API_URL || 'http://127.0.0.1:3001';
  let endpoint: URL;
  try {
    const base = new URL(configuredApi);
    if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
      throw new Error('Invalid API URL');
    }
    endpoint = new URL('/auth/export/v' + version, base);
  } catch {
    return errorResponse('The account service is temporarily unavailable.', 503);
  }

  const headers = new Headers({ accept: 'application/json' });
  const cookie = readAuthSessionCookies(request);
  if (cookie) headers.set('cookie', cookie);
  if (origin) headers.set('origin', origin);

  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
      method: 'GET',
      headers,
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    return errorResponse('The account service could not be reached.', 503);
  }

  if (!upstream.ok) {
    if (upstream.status === 401) return errorResponse('Sign in again to download your account data.', 401);
    if (upstream.status === 413) {
      return errorResponse(
        'The complete account export exceeds a record or size limit. No partial file was created.',
        413,
      );
    }
    if (upstream.status === 403) return errorResponse('This request is not allowed.', 403);
    return errorResponse(
      'The account export could not be created. Try again later.',
      upstream.status >= 500 ? 503 : 502,
    );
  }

  try {
    const bytes = await readBoundedBody(upstream);
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const payload: unknown = JSON.parse(text);
    const validated = version === 9 ? readAccountExportV9(payload) : version === 8 ? readAccountExportV8(payload) : version === 7 ? readAccountExportV7(payload) : readAccountExportV6(payload);
    if (!validated) return errorResponse('The account service returned an invalid export.', 502);
    return new NextResponse(text, {
      status: 200,
      headers: {
        ...PRIVATE_HEADERS,
        'Content-Disposition': 'attachment; filename="watch-account-export-v' + version + '.json"',
        'Content-Type': 'application/json; charset=utf-8',
      },
    });
  } catch (error) {
    if (error instanceof ExportBodyTooLarge) {
      return errorResponse('The complete account export exceeds the size limit. No partial file was created.', 413);
    }
    return errorResponse('The account service returned an invalid export.', 502);
  }
}

async function readBoundedBody(response: Response): Promise<Uint8Array> {
  const contentLength = response.headers.get('content-length');
  if (contentLength && Number.isFinite(Number(contentLength)) && Number(contentLength) > ACCOUNT_EXPORT_MAX_BYTES) {
    await response.body?.cancel();
    throw new ExportBodyTooLarge();
  }

  if (!response.body) throw new Error('Missing export body');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > ACCOUNT_EXPORT_MAX_BYTES) {
        await reader.cancel();
        throw new ExportBodyTooLarge();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function errorResponse(message: string, status: number): NextResponse {
  return NextResponse.json({ message }, { status, headers: PRIVATE_HEADERS });
}
