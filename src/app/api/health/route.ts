import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    status: 'healthy',
    api: true,
    redis: false,
    database: false,
    workers: 1,
    timestamp: new Date().toISOString(),
  });
}
