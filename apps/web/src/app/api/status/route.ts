import { NextResponse } from 'next/server';
import { buildApiUrl } from '../proxy-http';

export const dynamic = 'force-dynamic';

type HealthSnapshot = {
  api: 'online' | 'offline';
  database: 'ready' | 'unavailable' | 'unknown';
  checkedAt: string;
};

function response(snapshot: HealthSnapshot) {
  return NextResponse.json(snapshot, { headers: { 'Cache-Control': 'no-store' } });
}

async function checkHealth(path: '/health/live' | '/health/ready') {
  try {
    const endpoint = buildApiUrl(path);
    if (!endpoint) return false;
    const result = await fetch(endpoint, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5_000),
    });
    if (!result.ok) return false;

    const body: unknown = await result.json();
    return typeof body === 'object' && body !== null && 'status' in body && body.status === 'ok';
  } catch {
    // Keep internal hostnames and fetch errors on the server.
    return false;
  }
}

export async function GET() {
  const checkedAt = new Date().toISOString();
  try {
    const apiIsOnline = await checkHealth('/health/live');
    if (!apiIsOnline) {
      return response({ api: 'offline', database: 'unknown', checkedAt });
    }

    const databaseIsReady = await checkHealth('/health/ready');
    return response({
      api: 'online',
      database: databaseIsReady ? 'ready' : 'unavailable',
      checkedAt,
    });
  } catch {
    return response({ api: 'offline', database: 'unknown', checkedAt });
  }
}
