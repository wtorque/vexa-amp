import { NextResponse } from 'next/server';
import { clearPresence, type PresencePayload, updatePresence } from '@/lib/server/discordPresence';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  let payload: PresencePayload = {};
  try {
    payload = (await request.json()) as PresencePayload;
  } catch {
    payload = {};
  }

  if (!payload.title && !payload.artist) {
    return NextResponse.json({ ok: true, enabled: false });
  }

  const result = await updatePresence(payload);
  return NextResponse.json({ ok: true, ...result });
}

export async function DELETE() {
  const result = await clearPresence();
  return NextResponse.json({ ok: true, ...result });
}
