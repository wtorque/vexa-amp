import { NextResponse } from 'next/server';
import { createCustomPreset, listPresets, type ServerPreset } from '@/lib/server/presets';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(listPresets());
}

export async function POST(request: Request) {
  let body: (Partial<ServerPreset> & { name?: string }) | null = null;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }

  if (!body || !body.name) {
    return NextResponse.json({ error: 'name required' }, { status: 400 });
  }

  const preset = createCustomPreset({ ...body, name: body.name });
  return NextResponse.json(preset, { status: 201 });
}
