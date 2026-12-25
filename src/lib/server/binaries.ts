import ffmpegStatic from 'ffmpeg-static';

/**
 * Resolve yt-dlp executable path from YTDLP_PATH or fall back to $PATH.
 */
export function getYtdlpPath(): string {
  return process.env.YTDLP_PATH || 'yt-dlp';
}

/**
 * Resolve ffmpeg executable path from FFMPEG_PATH, bundled ffmpeg-static, or $PATH.
 */
export function getFfmpegPath(): string {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  return ffmpegStatic || 'ffmpeg';
}
