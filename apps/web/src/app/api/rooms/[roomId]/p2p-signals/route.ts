import { NextRequest } from 'next/server';
import { proxyP2pSignals } from '../../room-p2p-signals-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
type Context = { params: Promise<{ roomId: string }> };
export async function GET(request: NextRequest, context: Context) {
  return proxyP2pSignals(request, (await context.params).roomId, false);
}
export async function POST(request: NextRequest, context: Context) {
  return proxyP2pSignals(request, (await context.params).roomId, true);
}
