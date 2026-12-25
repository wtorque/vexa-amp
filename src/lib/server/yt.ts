import { spawn } from 'child_process';
import yts from 'yt-search';
import YTMusic from 'ytmusic-api';
import type { Track } from '@/store/playerStore';
import { getYtdlpPath } from './binaries';

const SEARCH_TTL_MS = 10 * 60 * 1000;
const SEARCH_CACHE_MAX = 200;
const RELATED_TTL_MS = 30 * 60 * 1000;
const RELATED_CACHE_MAX = 200;
const YTMUSIC_COOLDOWN_MS = 5 * 60 * 1000;

interface CacheEntry {
  results: Track[];
  expiresAt: number;
}

interface YtState {
  ytmusicReady: Promise<YTMusic> | null;
  ytmusicDownUntil: number;
  searchCache: Map<string, CacheEntry>;
  relatedCache: Map<string, CacheEntry>;
}

const g = globalThis as typeof globalThis & { __vexaYt?: YtState };
const ytState: YtState = (g.__vexaYt ??= {
  ytmusicReady: null,
  ytmusicDownUntil: 0,
  searchCache: new Map(),
  relatedCache: new Map(),
});

function getYtmusic(): Promise<YTMusic> {
  if (!ytState.ytmusicReady) {
    const client = new YTMusic();
    ytState.ytmusicReady = client
      .initialize()
      .then(() => client)
      .catch((err) => {
        ytState.ytmusicReady = null;
        throw err;
      });
  }
  return ytState.ytmusicReady;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function pickThumbnail(thumbnails?: { url: string }[]): string | undefined {
  if (!thumbnails || thumbnails.length === 0) return undefined;
  return thumbnails[thumbnails.length - 1].url;
}

async function searchViaYtMusicOnce(q: string): Promise<Track[]> {
  const ytmusic = await withTimeout(getYtmusic(), 5000);
  const songs = await withTimeout(ytmusic.searchSongs(q), 6000);
  return songs
    .filter((s) => s.videoId)
    .slice(0, 20)
    .map((s) => ({
      id: s.videoId,
      title: s.name,
      artist: s.artist?.name || 'Unknown',
      duration: s.duration || 0,
      thumbnail: pickThumbnail(s.thumbnails),
      sourceUrl: `https://www.youtube.com/watch?v=${s.videoId}`,
      sourceType: 'youtube' as const,
    }));
}

async function searchViaYtMusic(q: string): Promise<Track[]> {
  if (Date.now() < ytState.ytmusicDownUntil) throw new Error('ytmusic in cooldown');
  try {
    return await searchViaYtMusicOnce(q);
  } catch (err) {
    ytState.ytmusicDownUntil = Date.now() + YTMUSIC_COOLDOWN_MS;
    throw err;
  }
}

async function searchViaYouTube(q: string): Promise<Track[]> {
  const res = await withTimeout(yts({ query: q }), 10000);
  const videos = (res.videos || []).filter((v) => v.videoId && v.seconds >= 60);
  // Prefer song-length videos (drops shorts, clips, full movies); widen only when empty.
  let picked = videos.filter((v) => v.seconds <= 900);
  if (picked.length === 0) picked = videos.filter((v) => v.seconds <= 7200);
  return picked.slice(0, 20).map((v) => ({
    id: v.videoId,
    title: v.title,
    artist: (v.author?.name || 'Unknown').replace(/ - Topic$/, ''),
    duration: v.seconds,
    thumbnail: v.image || v.thumbnail,
    sourceUrl: v.url,
    sourceType: 'youtube' as const,
  }));
}

/**
 * Search YouTube Music songs first, falling back to YouTube song-length results.
 */
export async function searchTracks(q: string): Promise<Track[]> {
  const key = q.trim().toLowerCase();
  const hit = ytState.searchCache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.results;

  let tracks: Track[] = [];
  try {
    tracks = await searchViaYtMusic(q);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn('[Vexa API] ytmusic search failed, falling back to youtube search:', message);
  }
  if (tracks.length === 0) {
    tracks = await searchViaYouTube(q);
  }

  if (ytState.searchCache.size >= SEARCH_CACHE_MAX) {
    const oldest = ytState.searchCache.keys().next().value;
    if (oldest !== undefined) ytState.searchCache.delete(oldest);
  }
  if (tracks.length > 0) {
    ytState.searchCache.set(key, { results: tracks, expiresAt: Date.now() + SEARCH_TTL_MS });
  }
  return tracks;
}

function fetchRelated(id: string): Promise<Track[]> {
  return new Promise((resolve, reject) => {
    const proc = spawn(getYtdlpPath(), [
      '--flat-playlist', '--playlist-end', '25', '--no-warnings',
      '--print', '%(id)s\t%(title)s\t%(uploader)s\t%(duration)s',
      `https://www.youtube.com/watch?v=${id}&list=RD${id}`,
    ]);
    let out = '';
    const timer = setTimeout(() => {
      try { proc.kill('SIGKILL'); } catch {}
      reject(new Error('timed out'));
    }, 15000);
    proc.stdout.on('data', (d) => { out += d.toString(); });
    proc.on('error', (err) => { clearTimeout(timer); reject(err); });
    proc.on('close', () => {
      clearTimeout(timer);
      const seen = new Set([id]);
      const results: Track[] = [];
      for (const line of out.split('\n')) {
        const [vid, title, uploader, dur] = line.split('\t');
        const duration = Number(dur) || 0;
        if (!vid || seen.has(vid) || duration < 60 || duration > 900) continue;
        seen.add(vid);
        results.push({
          id: vid,
          title,
          artist: (uploader || 'Unknown').replace(/ - Topic$/, ''),
          duration,
          thumbnail: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
          sourceUrl: `https://www.youtube.com/watch?v=${vid}`,
          sourceType: 'youtube',
        });
      }
      if (results.length === 0) return reject(new Error('no related tracks'));
      resolve(results.slice(0, 20));
    });
  });
}

/**
 * Fetch related autoplay tracks from YouTube's RD mix playlist.
 */
export async function getRelatedTracks(id: string): Promise<Track[]> {
  const hit = ytState.relatedCache.get(id);
  if (hit && hit.expiresAt > Date.now()) return hit.results;

  const results = await fetchRelated(id);
  if (ytState.relatedCache.size >= RELATED_CACHE_MAX) {
    const oldest = ytState.relatedCache.keys().next().value;
    if (oldest !== undefined) ytState.relatedCache.delete(oldest);
  }
  if (results.length > 0) {
    ytState.relatedCache.set(id, { results, expiresAt: Date.now() + RELATED_TTL_MS });
  }
  return results;
}

/**
 * Fetch single-track metadata via yt-search.
 */
export async function getTrackById(id: string): Promise<Track | null> {
  const res = await yts({ videoId: id });
  if (!res || !res.title) return null;
  return {
    id: res.videoId || id,
    title: res.title,
    artist: res.author?.name || 'Unknown',
    duration: res.duration?.seconds || 0,
    thumbnail: res.thumbnail,
    sourceUrl: res.url || `https://www.youtube.com/watch?v=${id}`,
    sourceType: 'youtube',
  };
}
