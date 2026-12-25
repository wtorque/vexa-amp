import { type NextRequest, NextResponse } from 'next/server';
import { getTrackById } from '@/lib/server/yt';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^[\w-]{1,64}$/.test(id)) {
    return NextResponse.json({ error: 'invalid id' }, { status: 400 });
  }

  try {
    const track = await getTrackById(id);
    if (!track) {
      return NextResponse.json({ error: 'Track not found' }, { status: 404 });
    }
    return NextResponse.json(track);
  } catch (err) {
    console.error('[Vexa API] track lookup failed:', err);
    return NextResponse.json({ error: 'Track lookup failed' }, { status: 500 });
  }
}
