import { type NextRequest, NextResponse } from 'next/server';
import { searchTracks } from '@/lib/server/yt';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get('q')?.trim();
  if (!q) {
    return NextResponse.json({ error: 'query required' }, { status: 400 });
  }

  try {
    const results = await searchTracks(q);
    return NextResponse.json({ results });
  } catch (err) {
    console.error('[Vexa API] search failed:', err);
    return NextResponse.json({ error: 'Search failed' }, { status: 500 });
  }
}
