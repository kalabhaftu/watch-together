import { NextRequest } from 'next/server';
import { proxyWatchHistoryCollection } from './watch-history-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  return proxyWatchHistoryCollection(request);
}

export async function POST(request: NextRequest) {
  return proxyWatchHistoryCollection(request);
}

export async function DELETE(request: NextRequest) {
  return proxyWatchHistoryCollection(request);
}
