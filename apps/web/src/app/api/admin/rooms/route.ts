import type { NextRequest } from 'next/server';
import { proxyAdminRooms } from './admin-rooms-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  return proxyAdminRooms(request);
}
