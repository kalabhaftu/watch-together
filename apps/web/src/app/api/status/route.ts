import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

function statusResponse(status: 'online' | 'offline', httpStatus = 200) {
  return NextResponse.json(
    { status, checkedAt: new Date().toISOString() },
    { status: httpStatus, headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function GET() {
  const configuredBase = process.env.API_URL || 'http://127.0.0.1:3001';

  try {
    const base = new URL(configuredBase);
    if (base.protocol !== 'http:' && base.protocol !== 'https:') {
      return statusResponse('offline', 503);
    }
    const endpoint = new URL('/health/live', base);
    const response = await fetch(endpoint, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5_000),
    });

    if (!response.ok) return statusResponse('offline', 503);
    const body: unknown = await response.json();
    if (typeof body !== 'object' || body === null || !('status' in body) || body.status !== 'ok') {
      return statusResponse('offline', 503);
    }
    return statusResponse('online');
  } catch {
    // Keep internal hostnames and fetch errors on the server.
    return statusResponse('offline', 503);
  }
}
