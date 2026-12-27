import { NextRequest } from 'next/server';
import { proxyRoomMessageReads } from '../../room-message-reads-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
type Context = { params: Promise<{ roomId: string }> };
export async function GET(request: NextRequest, { params }: Context) { return proxyRoomMessageReads(request, (await params).roomId); }
export async function POST(request: NextRequest, { params }: Context) { return proxyRoomMessageReads(request, (await params).roomId); }
