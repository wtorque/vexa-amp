import { type NextRequest, NextResponse } from 'next/server';
import { resolveDirectUrl } from '@/lib/server/stream';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^[\w-]{1,64}$/.test(id)) {
    return NextResponse.json({ ok: false, error: 'invalid id' }, { status: 400 });
  }

  try {
    await resolveDirectUrl(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn('[Vexa API] prefetch failed:', id, message);
    return NextResponse.json({ ok: false, error: message }, { status: 503 });
  }
}
