'use strict';

// yt-dlp and ffmpeg locations are configurable via env vars so deployments
// can point at whatever binary is actually installed on that host. Without
// an override we fall back to the bare command name, which Node resolves
// against $PATH — the only thing that's portable across machines/containers.
function getYtdlpPath() {
  return process.env.YTDLP_PATH || 'yt-dlp';
}

function getFfmpegPath() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  try { return require('ffmpeg-static') || 'ffmpeg'; } catch { return 'ffmpeg'; }
}

module.exports = { getYtdlpPath, getFfmpegPath };
