import { NextRequest } from 'next/server';
import { proxyRoomCover } from '../../room-cover-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
type Context = { params: Promise<{ roomId: string }> };

export async function GET(request: NextRequest, context: Context) { return proxyRoomCover(request, (await context.params).roomId, false); }
export async function PUT(request: NextRequest, context: Context) { return proxyRoomCover(request, (await context.params).roomId, false); }
export async function DELETE(request: NextRequest, context: Context) { return proxyRoomCover(request, (await context.params).roomId, false); }
