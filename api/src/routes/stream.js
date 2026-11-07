'use strict';
const { spawn } = require('child_process');
const { getYtdlpPath, getFfmpegPath } = require('../lib/binaries');

const YTDLP = getYtdlpPath();
const FFMPEG = getFfmpegPath();

// Active stream processes keyed by streamId
const activeStreams = new Map();

// Resolved direct-media URLs from yt-dlp are cached briefly so switching
// amplifier settings on the same track doesn't re-spawn yt-dlp every time.
const directUrlCache = new Map(); // id -> { url, expiresAt }
const DIRECT_URL_TTL_MS = 3 * 60 * 60 * 1000; // googlevideo URLs expire ~6h; stay well inside that

// Optional auth for when YouTube answers "Sign in to confirm you're not a bot".
function cookieArgs() {
  if (process.env.YTDLP_COOKIES_FILE) return ['--cookies', process.env.YTDLP_COOKIES_FILE];
  if (process.env.YTDLP_COOKIES_FROM_BROWSER) return ['--cookies-from-browser', process.env.YTDLP_COOKIES_FROM_BROWSER];
  return [];
}

function runYtdlp(id) {
  const url = `https://www.youtube.com/watch?v=${id}`;
  return new Promise((resolve, reject) => {
    const proc = spawn(YTDLP, [
      '-f', 'bestaudio[ext=webm]/bestaudio[ext=m4a]/bestaudio',
      '--get-url', '--no-playlist', '--no-warnings', ...cookieArgs(), url,
    ]);
    let out = '';
    let err = '';
    proc.stdout.on('data', d => out += d.toString());
    proc.stderr.on('data', d => err += d.toString());
    proc.on('close', code => {
      const directUrl = out.trim().split('\n')[0];
      if (code !== 0 || !directUrl) return reject(new Error(err.trim().split('\n').pop() || 'URL extraction failed'));
      resolve(directUrl);
    });
    proc.on('error', reject);
  });
}

async function resolveDirectUrl(id) {
  const cached = directUrlCache.get(id);
  if (cached && cached.expiresAt > Date.now()) return cached.url;

  // YouTube's bot check is intermittent, so retry once before giving up.
  let directUrl;
  try {
    directUrl = await runYtdlp(id);
  } catch {
    await new Promise(r => setTimeout(r, 1000));
    directUrl = await runYtdlp(id);
  }
  directUrlCache.set(id, { url: directUrl, expiresAt: Date.now() + DIRECT_URL_TTL_MS });
  return directUrl;
}

// The "8D / 16D / ... 100D audio" effect people mean is an informal name for
// a slow, rhythmic left-right pan (plus a touch of echo for depth) that
// makes the mix feel like it's rotating around the listener's head. There's
// no real per-"D" standard — sites differ — so we expose it as one
// continuous intensity knob (0-1) and let the UI label points along it
// 8D/16D/32D/64D/100D. Higher intensity = faster rotation + more echo depth.
function buildSpatialFilter(spatial) {
  if (!spatial?.enabled) return null;
  // "wtorque": hard left <-> right bud sweep. amount=1 fully silences the
  // opposite ear at each extreme; fast rate + echo gives the "7000D" feel.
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

function buildFfmpegArgs(directUrl, settings, startSeconds = 0) {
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
    // Audio-only, known-codec input — skip ffmpeg's default multi-second
    // format probe so the pipe starts flowing (and the <audio> element gets
    // its first bytes) as fast as possible instead of after a 5MB/5s scan.
    '-probesize', '32k',
    '-analyzeduration', '0',
  ];
  // Input-side seek: lets the player resume mid-track (or after a settings
  // change) without ffmpeg re-encoding from the very beginning every time.
  if (startSeconds > 0) args.push('-ss', startSeconds.toFixed(2));
  args.push('-i', directUrl, '-vn');

  const filters = [];

  if (enhanced) {
    // Build equalizer filter string (10-band parametric EQ)
    const freqs = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
    const eqFilters = freqs.map((f, i) => {
      const gain = (eq[i] || 0) + (preamp || 0);
      if (Math.abs(gain) < 0.1) return null;
      return `equalizer=f=${f}:t=o:w=1:g=${gain.toFixed(1)}`;
    }).filter(Boolean);

    // Bass enhancement
    const bassFilter = bassAmount > 0
      ? `bass=g=${Math.min(bassAmount * 12, 12).toFixed(1)}:f=${bassFreq}:w=${bassWidth.toFixed(2)}`
      : null;

    // Stereo width (mid-side processing) — slev scales the side (L-R)
    // channel, which is what actually widens/narrows the stereo image.
    // (mlev scales the mid/center channel and has no effect on width.)
    let stereoFilter = null;
    if (stereoWidth !== 100) {
      const w = (stereoWidth / 100).toFixed(2);
      stereoFilter = `stereotools=slev=${w}`;
    }

    filters.push(...eqFilters, bassFilter, stereoFilter);
  }

  // Spatial (8D-style) pan runs independently of the "enhanced" DSP chain —
  // it's a creative effect, not a correction, so it applies even in Orig mode.
  filters.push(buildSpatialFilter(settings?.spatial));

  if (enhanced) {
    // Compressor. Makeup gain is derived from threshold/ratio so the chain is
    // roughly loudness-neutral — without it the compressor made tracks ~7 dB
    // quieter than the source, which reads as dull/flat in an A/B.
    const makeup = Math.min(64, Math.max(1, Math.pow(10, (-compThreshold * (1 - 1 / compRatio) * 0.75) / 20)));
    const compFilter = `acompressor=threshold=${Math.pow(10, compThreshold/20).toFixed(4)}:ratio=${compRatio}:attack=${compAttack}:release=${compRelease}:makeup=${makeup.toFixed(3)}`;
    // Limiter — placed after the spatial pan/echo so it catches any peaks
    // those add, keeping output from clipping.
    const limFilter = `alimiter=level_in=1:level_out=${Math.pow(10, limiterCeil/20).toFixed(4)}:limit=${Math.pow(10, limiterCeil/20).toFixed(4)}:attack=5:release=${limiterRelease}:level=disabled`;
    filters.push(compFilter, limFilter);
  }

  const activeFilters = filters.filter(Boolean);
  if (activeFilters.length > 0) {
    args.push('-af', activeFilters.join(','));
  }

  // "Lossless" can't restore detail YouTube's own lossy source already
  // discarded, but FLAC avoids stacking a *second* lossy generation on top
  // of it the way re-encoding to Opus does — so it's the closest this
  // pipeline can get to the original, at the cost of much more bandwidth.
  if (lossless) {
    args.push(
      '-c:a', 'flac',
      '-compression_level', '0', // fastest FLAC encode: same bits, less CPU/latency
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
      '-compression_level', '5',
      '-b:a', '510k',
      '-ar', '48000',
      '-ac', '2',
      '-flush_packets', '1',
      '-f', 'ogg',
      'pipe:1',
    );
  }
  return args;
}

async function streamRoutes(fastify) {
  // Stream audio with optional DSP
  fastify.get('/stream/:id', async (req, reply) => {
    const { id } = req.params;
    let settings = {};
    if (req.query.settings) {
      try {
        settings = JSON.parse(decodeURIComponent(req.query.settings));
      } catch {
        return reply.code(400).send({ error: 'Invalid settings parameter' });
      }
    }
    const startSeconds = Math.max(0, Number(req.query.t) || 0);
    const streamId = `${id}-${Date.now()}`;

    // Step 1: get direct URL (cached across settings changes on the same
    // track, and warmed ahead of time by /prefetch/:id for queued-up tracks)
    let directUrl;
    try {
      directUrl = await resolveDirectUrl(id);
    } catch (err) {
      fastify.log.error({ id, err: err.message }, 'yt-dlp extraction failed');
      return reply.code(503).send({ error: `Could not extract audio URL: ${err.message}` });
    }

    // Step 2: spawn ffmpeg and stream
    const ffArgs = buildFfmpegArgs(directUrl, settings, startSeconds);
    const ff = spawn(FFMPEG, ffArgs);
    activeStreams.set(streamId, ff);

    ff.on('error', err => fastify.log.error('[ffmpeg error]', err.message));
    ff.stderr.on('data', () => {}); // suppress ffmpeg output

    reply.raw.setHeader('Content-Type', settings?.quality === 'lossless' ? 'audio/flac' : 'audio/ogg');
    reply.raw.setHeader('Transfer-Encoding', 'chunked');
    reply.raw.setHeader('X-Stream-Id', streamId);
    reply.raw.setHeader('Cache-Control', 'no-cache');

    ff.stdout.pipe(reply.raw);

    req.raw.on('close', () => {
      try { ff.kill('SIGKILL'); } catch {}
      activeStreams.delete(streamId);
    });

    ff.on('close', () => {
      activeStreams.delete(streamId);
      try { reply.raw.end(); } catch {}
    });

    return reply;
  });

  // Warms the resolved-direct-URL cache for a track without spawning ffmpeg,
  // so that when playback actually requests /stream/:id (e.g. the next/prev
  // track in queue) it skips the yt-dlp round trip that otherwise causes a
  // visible delay at the start of every track.
  fastify.get('/prefetch/:id', async (req, reply) => {
    const { id } = req.params;
    try {
      await resolveDirectUrl(id);
      return reply.send({ ok: true });
    } catch (err) {
      fastify.log.warn({ id, err: err.message }, 'prefetch failed');
      return reply.code(503).send({ ok: false, error: err.message });
    }
  });
}

// Called on process shutdown so a redeploy/restart doesn't leave orphaned
// ffmpeg processes running after the server that spawned them has exited.
function killActiveStreams() {
  for (const ff of activeStreams.values()) {
    try { ff.kill('SIGKILL'); } catch {}
  }
  activeStreams.clear();
}

module.exports = streamRoutes;
module.exports.killActiveStreams = killActiveStreams;
