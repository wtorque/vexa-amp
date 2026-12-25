import { type NextRequest, NextResponse } from 'next/server';
import type { AudioSettings } from '@/store/playerStore';
import {
  buildFfmpegArgs,
  createAudioWebStream,
  invalidateDirectUrl,
  resolveDirectUrl,
  spawnStreamAndWait,
} from '@/lib/server/stream';

export const dynamic = 'force-dynamic';

function parseSettingsParam(raw: string): Partial<AudioSettings> {
  try {
    return JSON.parse(raw) as Partial<AudioSettings>;
  } catch {
    return JSON.parse(decodeURIComponent(raw)) as Partial<AudioSettings>;
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^[\w-]{1,64}$/.test(id)) {
    return NextResponse.json({ error: 'invalid id' }, { status: 400 });
  }

  let settings: Partial<AudioSettings> = {};
  const rawSettings = request.nextUrl.searchParams.get('settings');
  if (rawSettings) {
    try {
      settings = parseSettingsParam(rawSettings);
    } catch {
      return NextResponse.json({ error: 'Invalid settings parameter' }, { status: 400 });
    }
  }

  const startSeconds = Math.max(0, Number(request.nextUrl.searchParams.get('t')) || 0);
  const streamId = `${id}-${Date.now()}`;

  let source;
  try {
    source = await resolveDirectUrl(id);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[Vexa API] yt-dlp extraction failed:', id, message);
    return NextResponse.json({ error: `Could not extract audio URL: ${message}` }, { status: 503 });
  }

  let streamResult;
  try {
    const ffArgs = buildFfmpegArgs(source, settings, startSeconds);
    streamResult = await spawnStreamAndWait(ffArgs, streamId, request.signal);
  } catch (err) {
    if (request.signal.aborted) {
      return new Response(null, { status: 499 });
    }
    const message = err instanceof Error ? err.message : String(err);
    console.warn('[Vexa API] ffmpeg failed on first chunk, refreshing URL and retrying:', id, message);
    invalidateDirectUrl(id);
    try {
      source = await resolveDirectUrl(id, true);
      const ffArgs = buildFfmpegArgs(source, settings, startSeconds);
      streamResult = await spawnStreamAndWait(ffArgs, streamId, request.signal);
    } catch (retryErr) {
      if (request.signal.aborted) {
        return new Response(null, { status: 499 });
      }
      const retryMessage = retryErr instanceof Error ? retryErr.message : String(retryErr);
      console.error('[Vexa API] stream retry failed:', id, retryMessage);
      return NextResponse.json({ error: `Stream failed: ${retryMessage}` }, { status: 503 });
    }
  }

  const { ff, firstChunk } = streamResult;
  const webStream = createAudioWebStream(ff, firstChunk, streamId, request.signal);
  const contentType = settings?.quality === 'lossless' ? 'audio/flac' : 'audio/ogg';

  return new Response(webStream, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'X-Stream-Id': streamId,
      'Cache-Control': 'no-cache',
    },
  });
}
