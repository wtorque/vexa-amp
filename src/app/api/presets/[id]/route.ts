import { type NextRequest, NextResponse } from 'next/server';
import { deleteCustomPreset } from '@/lib/server/presets';

export const dynamic = 'force-dynamic';

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!deleteCustomPreset(id)) {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
