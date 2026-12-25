import { spawn, type ChildProcess } from 'child_process';
import type { AudioSettings, SpatialSettings } from '@/store/playerStore';
import { getFfmpegPath, getYtdlpPath } from './binaries';

export interface DirectSource {
  url: string;
  codec: string;
  expiresAt: number;
}

interface StreamState {
  activeStreams: Map<string, ChildProcess>;
  directUrlCache: Map<string, DirectSource>;
}

const DIRECT_URL_TTL_MS = 3 * 60 * 60 * 1000;

const g = globalThis as typeof globalThis & { __vexaStream?: StreamState };
const streamState: StreamState = (g.__vexaStream ??= {
  activeStreams: new Map(),
  directUrlCache: new Map(),
});

/** Build optional yt-dlp cookie arguments when YouTube triggers bot verification. */
export function cookieArgs(): string[] {
  if (process.env.YTDLP_COOKIES_FILE) return ['--cookies', process.env.YTDLP_COOKIES_FILE];
  if (process.env.YTDLP_COOKIES_FROM_BROWSER) return ['--cookies-from-browser', process.env.YTDLP_COOKIES_FROM_BROWSER];
  return [];
}

function runYtdlp(id: string): Promise<{ url: string; codec: string }> {
  const url = `https://www.youtube.com/watch?v=${id}`;
  return new Promise((resolve, reject) => {
    const proc = spawn(getYtdlpPath(), [
      '-f', 'bestaudio[acodec=opus]/bestaudio',
      '--print', '%(acodec)s', '--print', 'urls',
      '--no-playlist', '--no-warnings', ...cookieArgs(), url,
    ]);
    let out = '';
    let err = '';
    proc.stdout.on('data', (d) => { out += d.toString(); });
    proc.stderr.on('data', (d) => { err += d.toString(); });
    proc.on('close', (code) => {
      const [codec, directUrl] = out.trim().split('\n');
      if (code !== 0 || !directUrl) {
        return reject(new Error(err.trim().split('\n').pop() || 'URL extraction failed'));
      }
      resolve({ url: directUrl, codec: codec || '' });
    });
    proc.on('error', reject);
  });
}

/**
 * Resolve and cache the direct Google Video audio URL for a YouTube track ID.
 */
export async function resolveDirectUrl(id: string, forceRefresh = false): Promise<DirectSource> {
  if (!forceRefresh) {
    const cached = streamState.directUrlCache.get(id);
    if (cached && cached.expiresAt > Date.now()) return cached;
  }

  let resolved: { url: string; codec: string };
  try {
    resolved = await runYtdlp(id);
  } catch {
    await new Promise((r) => setTimeout(r, 1000));
    resolved = await runYtdlp(id);
  }

  const entry: DirectSource = { ...resolved, expiresAt: Date.now() + DIRECT_URL_TTL_MS };
  streamState.directUrlCache.set(id, entry);
  while (streamState.directUrlCache.size > 300) {
    const oldest = streamState.directUrlCache.keys().next().value;
    if (oldest === undefined) break;
    streamState.directUrlCache.delete(oldest);
  }
  return entry;
}

/** Invalidate a cached direct URL (e.g. after an expired 403 from ffmpeg). */
export function invalidateDirectUrl(id: string): void {
  streamState.directUrlCache.delete(id);
}

/** Extract a raw direct stream URL via yt-dlp. */
export function getDirectStreamUrl(id: string): Promise<string> {
  const url = `https://www.youtube.com/watch?v=${id}`;
  return new Promise((resolve, reject) => {
    const proc = spawn(getYtdlpPath(), [
      '-f', 'bestaudio[ext=webm]/bestaudio[ext=m4a]/bestaudio',
      '--get-url', '--no-playlist', '--no-warnings', ...cookieArgs(), url,
    ]);
    let out = '';
    let errOut = '';
    proc.stdout.on('data', (d) => { out += d.toString(); });
    proc.stderr.on('data', (d) => { errOut += d.toString(); });
    proc.on('close', (code) => {
      const streamUrl = out.trim().split('\n')[0];
      if (code !== 0 || !streamUrl) {
        return reject(new Error(errOut.slice(0, 200) || 'URL extraction failed'));
      }
      resolve(streamUrl);
    });
    proc.on('error', reject);
  });
}

function buildSpatialFilter(spatial?: Partial<SpatialSettings>): string | null {
  if (!spatial?.enabled) return null;
  if (spatial.mode === 'wtorque') {
    return 'apulsator=hz=0.6:amount=1:mode=sine,aecho=0.8:0.7:70|110:0.3|0.2';
  }
  const intensity = Math.max(0, Math.min(1, Number(spatial.intensity)));
  if (!(intensity > 0)) return null;

  const hz = (0.06 + intensity * 0.34).toFixed(3);
  const amount = (0.55 + intensity * 0.45).toFixed(2);
  const parts = [`apulsator=hz=${hz}:amount=${amount}:mode=sine`];

  if (intensity > 0.35) {
    const delayMs = Math.round(35 + intensity * 55);
    parts.push(`aecho=0.75:0.6:${delayMs}:0.22`);
  }
  return parts.join(',');
}

/** Build ffmpeg DSP filter graph and output encoder arguments. */
export function buildFfmpegArgs(
  source: DirectSource,
  settings: Partial<AudioSettings>,
  startSeconds = 0,
): string[] {
  const eq = settings?.eq || Array(10).fill(0);
  const preamp = settings?.preamp || 0;
  const bassAmount = settings?.bass?.amount || 0;
  const bassFreq = settings?.bass?.frequency || 100;
  const bassWidth = settings?.bass?.width || 1;
  const stereoWidth = settings?.stereoWidth || 100;
  const compThreshold = settings?.compressor?.threshold || -18;
  const compRatio = settings?.compressor?.ratio || 2;
  const compAttack = settings?.compressor?.attack || 10;
  const compRelease = settings?.compressor?.release || 100;
  const limiterCeil = settings?.limiter?.ceiling || -1;
  const limiterRelease = settings?.limiter?.release || 50;
  const enhanced = settings?.enhanced !== false;
  const lossless = settings?.quality === 'lossless';

  const args = [
    '-reconnect', '1',
    '-reconnect_streamed', '1',
    '-reconnect_delay_max', '5',
    '-probesize', '32k',
    '-analyzeduration', '0',
  ];
  if (startSeconds > 0) args.push('-ss', startSeconds.toFixed(2));
  args.push('-i', source.url, '-vn');

  const filters: (string | null)[] = [];

  if (enhanced) {
    const freqs = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
    const eqFilters = freqs.map((f, i) => {
      const gain = (eq[i] || 0) + (preamp || 0);
      if (Math.abs(gain) < 0.1) return null;
      return `equalizer=f=${f}:t=o:w=1:g=${gain.toFixed(1)}`;
    });

    const bassFilter = bassAmount > 0
      ? `bass=g=${Math.min(bassAmount * 12, 12).toFixed(1)}:f=${bassFreq}:w=${bassWidth.toFixed(2)}`
      : null;

    const stereoFilter = stereoWidth !== 100
      ? `stereotools=slev=${(stereoWidth / 100).toFixed(2)}`
      : null;

    filters.push(...eqFilters, bassFilter, stereoFilter);
  }

  filters.push(buildSpatialFilter(settings?.spatial));

  if (enhanced) {
    const makeup = Math.min(64, Math.max(1, Math.pow(10, (-compThreshold * (1 - 1 / compRatio) * 0.75) / 20)));
    const compFilter = `acompressor=threshold=${Math.pow(10, compThreshold / 20).toFixed(4)}:ratio=${compRatio}:attack=${compAttack}:release=${compRelease}:makeup=${makeup.toFixed(3)}`;
    const limLevel = Math.pow(10, limiterCeil / 20).toFixed(4);
    const limFilter = `alimiter=level_in=1:level_out=${limLevel}:limit=${limLevel}:attack=5:release=${limiterRelease}:level=disabled`;
    filters.push(compFilter, limFilter);
  }

  const activeFilters = filters.filter((f): f is string => Boolean(f));
  if (activeFilters.length > 0) {
    args.push('-af', activeFilters.join(','));
  }

  if (!lossless && activeFilters.length === 0 && source.codec === 'opus') {
    args.push('-c:a', 'copy', '-flush_packets', '1', '-f', 'ogg', 'pipe:1');
    return args;
  }

  if (lossless) {
    args.push(
      '-c:a', 'flac',
      '-compression_level', '0',
      '-ar', '48000',
      '-ac', '2',
      '-flush_packets', '1',
      '-f', 'flac',
      'pipe:1',
    );
  } else {
    args.push(
      '-c:a', 'libopus',
      '-application', 'audio',
      '-vbr', 'on',
      '-compression_level', '10',
      '-b:a', '256k',
      '-ar', '48000',
      '-ac', '2',
      '-flush_packets', '1',
      '-f', 'ogg',
      'pipe:1',
    );
  }
  return args;
}

/**
 * Spawn ffmpeg and wait for the first audio byte on stdout before committing HTTP headers.
 */
export function spawnStreamAndWait(
  ffArgs: string[],
  streamId: string,
  signal: AbortSignal,
): Promise<{ ff: ChildProcess; firstChunk: Buffer }> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      return reject(new Error('Client aborted'));
    }

    const ff = spawn(getFfmpegPath(), ffArgs);
    streamState.activeStreams.set(streamId, ff);

    let ffErr = '';
    let settled = false;

    const cleanupListeners = () => {
      signal.removeEventListener('abort', onAbort);
    };

    const onAbort = () => {
      try { ff.kill('SIGKILL'); } catch {}
      streamState.activeStreams.delete(streamId);
      if (!settled) {
        settled = true;
        cleanupListeners();
        reject(new Error('Client aborted'));
      }
    };

    signal.addEventListener('abort', onAbort, { once: true });

    ff.on('error', (err) => {
      console.error('[Vexa API] ffmpeg error:', err.message);
      if (!settled) {
        settled = true;
        cleanupListeners();
        streamState.activeStreams.delete(streamId);
        reject(err);
      }
    });

    ff.stderr.on('data', (chunk) => {
      ffErr = (ffErr + chunk.toString()).slice(-1000);
    });

    ff.stdout.once('data', (firstChunk: Buffer) => {
      if (settled) return;
      settled = true;
      cleanupListeners();
      resolve({ ff, firstChunk });
    });

    ff.once('close', (code, signalName) => {
      streamState.activeStreams.delete(streamId);
      if (!settled) {
        settled = true;
        cleanupListeners();
        const msg = ffErr.trim().split('\n').pop() || `ffmpeg exited (${code || signalName})`;
        reject(new Error(msg));
      }
    });
  });
}

/**
 * Wrap an active ffmpeg child stdout pipe as a Web ReadableStream with client-abort cleanup.
 */
export function createAudioWebStream(
  ff: ChildProcess,
  firstChunk: Buffer,
  streamId: string,
  signal: AbortSignal,
): ReadableStream<Uint8Array> {
  let closed = false;
  let onAbortRef: (() => void) | null = null;

  const killChild = () => {
    try { ff.kill('SIGKILL'); } catch {}
    streamState.activeStreams.delete(streamId);
    if (onAbortRef) {
      signal.removeEventListener('abort', onAbortRef);
      onAbortRef = null;
    }
  };

  return new ReadableStream<Uint8Array>({
    start(controller) {
      const safeClose = () => {
        if (closed) return;
        closed = true;
        if (onAbortRef) {
          signal.removeEventListener('abort', onAbortRef);
          onAbortRef = null;
        }
        streamState.activeStreams.delete(streamId);
        try { controller.close(); } catch {}
      };

      onAbortRef = () => {
        closed = true;
        killChild();
        try { controller.close(); } catch {}
      };
      signal.addEventListener('abort', onAbortRef, { once: true });

      if (firstChunk.length > 0) {
        controller.enqueue(new Uint8Array(firstChunk));
      }

      ff.stdout?.on('data', (chunk: Buffer) => {
        if (closed) return;
        try {
          controller.enqueue(new Uint8Array(chunk));
          if (controller.desiredSize !== null && controller.desiredSize <= 0) {
            ff.stdout?.pause();
          }
        } catch {
          closed = true;
          killChild();
        }
      });

      ff.stdout?.once('end', safeClose);
      ff.stdout?.once('error', (err) => {
        if (closed) return;
        closed = true;
        killChild();
        try { controller.error(err); } catch {}
      });
      ff.once('close', safeClose);
    },
    pull() {
      if (!closed) ff.stdout?.resume();
    },
    cancel() {
      closed = true;
      killChild();
    },
  });
}

/** Kill all running ffmpeg child processes on server shutdown. */
export function killActiveStreams(): void {
  for (const ff of streamState.activeStreams.values()) {
    try { ff.kill('SIGKILL'); } catch {}
  }
  streamState.activeStreams.clear();
}
