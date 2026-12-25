import { type NextRequest, NextResponse } from 'next/server';
import { getRelatedTracks } from '@/lib/server/yt';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^[\w-]{6,20}$/.test(id)) {
    return NextResponse.json({ error: 'invalid id' }, { status: 400 });
  }

  try {
    const results = await getRelatedTracks(id);
    return NextResponse.json({ results });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn('[Vexa API] related lookup failed:', id, message);
    return NextResponse.json({ error: 'Related lookup failed' }, { status: 502 });
  }
}
