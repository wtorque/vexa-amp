import { type NextRequest, NextResponse } from 'next/server';
import { getDirectStreamUrl } from '@/lib/server/stream';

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
    const url = await getDirectStreamUrl(id);
    return NextResponse.json({ url, id });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: 'URL extraction failed', detail }, { status: 500 });
  }
}
