'use client';
import { useRef, useEffect, useCallback, useState } from 'react';
import { usePlayerStore } from '@/store/playerStore';
import { buildStreamUrl, prefetchTrack } from '@/lib/api';

// Every settings change / seek restarts the server-side ffmpeg encode at a
// new position, so the <audio> element's own currentTime always starts back
// at 0 for the new stream. offsetMsRef tracks what that "0" corresponds to
// in the track's real timeline, so position/seeking stay accurate.
const SETTINGS_APPLY_DEBOUNCE_MS = 500;

// Ceiling on how long we'll let a settings/seek switch preload in the
// background before forcing the cutover anyway. A cold direct-URL
// resolution (cache miss) plus ffmpeg spin-up can occasionally take a few
// seconds; better to force it late than to strand the old stream playing
// stale settings forever.
const SWITCH_TIMEOUT_MS = 6000;

export function useAudioPlayer() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // The next stream, preloading in the background while `audioRef` keeps
  // playing uninterrupted. Only promoted to `audioRef` once it's actually
  // flowing, so a DSP tweak or seek never leaves a silent/stalled gap.
  const pendingRef = useRef<HTMLAudioElement | null>(null);
  const [buffering, setBuffering] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const offsetMsRef = useRef(0);
  const settingsKeyRef = useRef('');
  const hasSrcRef = useRef(false);

  const {
    currentTrack,
    playing,
    volume,
    muted,
    settings,
    setPosition,
    setPlaying,
    nextTrack,
  } = usePlayerStore();

  // Attaches the listeners that drive playback UI state to an audio element.
  // Position/buffering/error only apply while that element is the active
  // one (`audioRef.current`) — a preloading background element stays quiet
  // until it's actually promoted, so it can't flicker the UI mid-swap.
  const wireAudio = useCallback((audio: HTMLAudioElement) => {
    audio.addEventListener('timeupdate', () => {
      if (audioRef.current !== audio) return;
      setPosition(offsetMsRef.current + audio.currentTime * 1000);
    });
    audio.addEventListener('ended', () => {
      if (audioRef.current !== audio) return;
      const state = usePlayerStore.getState();
      if (state.repeat === 'track' && state.currentTrack) {
        offsetMsRef.current = 0;
        setPosition(0);
        hasSrcRef.current = true;
        audio.src = buildStreamUrl(state.currentTrack.id, state.settings, 0);
        audio.load();
        audio.play().catch(() => {});
        state.syncPresence(0);
        return;
      }
      setPlaying(false);
      nextTrack();
    });
    audio.addEventListener('loadstart', () => {
      if (audioRef.current === audio && hasSrcRef.current && usePlayerStore.getState().playing) {
        setBuffering(true);
      }
    });
    audio.addEventListener('waiting', () => {
      if (audioRef.current === audio) setBuffering(true);
    });
    audio.addEventListener('playing', () => {
      if (audioRef.current === audio) { setBuffering(false); setError(null); }
    });
    audio.addEventListener('pause', () => {
      if (audioRef.current === audio) setBuffering(false);
    });
    audio.addEventListener('canplay', () => {
      if (audioRef.current === audio) { setBuffering(false); setError(null); }
    });
    audio.addEventListener('error', () => {
      // A freshly constructed <audio> with no src attribute resolves
      // `.src` to the page's own URL (not ""), so Chromium's "empty src"
      // error fires on mount before any track loads. Track real loads
      // via hasSrcRef instead of trusting `.src`.
      if (!hasSrcRef.current || audioRef.current !== audio) return;
      setError('Playback error. Check that the API server is running.');
      setPlaying(false);
      setBuffering(false);
    });
  }, [setPosition, setPlaying, nextTrack]);

  // Promotes a preloaded element to the active one, tearing down whatever
  // was playing before it.
  const swapTo = useCallback((next: HTMLAudioElement) => {
    const old = audioRef.current;
    audioRef.current = next;
    setBuffering(false);
    setError(null);
    if (old && old !== next) {
      old.pause();
      old.src = '';
      old.load();
    }
  }, []);

  // Points playback at `url`, resuming from `resumeAtMs` in the track's own
  // timeline. When nothing is audibly playing there's nothing to protect, so
  // it swaps the active element in place (old behavior). When something IS
  // playing, it preloads the new stream on a background element and only
  // cuts over once that element reports it's actually flowing — so a DSP
  // tweak or seek carries straight on into the next moment instead of
  // stalling the track while ffmpeg re-encodes.
  const switchStream = useCallback((url: string, resumeAtMs: number, wasPlaying: boolean) => {
    offsetMsRef.current = resumeAtMs;

    if (pendingRef.current) {
      pendingRef.current.pause();
      pendingRef.current.src = '';
      pendingRef.current = null;
    }

    if (!wasPlaying) {
      const audio = audioRef.current;
      if (!audio) return;
      setBuffering(true);
      hasSrcRef.current = true;
      audio.src = url;
      audio.load();
      return;
    }

    const next = new Audio();
    next.preload = 'auto';
    const { volume: vol, muted: isMuted } = usePlayerStore.getState();
    next.volume = isMuted ? 0 : Math.min(1, vol / 100);
    wireAudio(next);
    pendingRef.current = next;
    hasSrcRef.current = true;
    next.src = url;
    next.load();

    let settled = false;
    // `finish` closes over `timeoutId` before it's declared below — safe
    // because finish only ever runs asynchronously (on the 'playing' event
    // or the timeout itself), by which point the const is already assigned.
    const finish = () => {
      if (settled || pendingRef.current !== next) return;
      settled = true;
      clearTimeout(timeoutId);
      pendingRef.current = null;
      swapTo(next);
      // Redundant once 'playing' already fired; a safety-net retry when
      // this instead runs off the timeout fallback (e.g. autoplay stalled).
      next.play().catch(() => {});
    };
    next.addEventListener('playing', finish, { once: true });
    const timeoutId = setTimeout(finish, SWITCH_TIMEOUT_MS);

    next.play().catch(() => {});
  }, [swapTo, wireAudio]);

  // Create audio element on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const audio = new Audio();
    audio.preload = 'auto';
    audioRef.current = audio;
    wireAudio(audio);

    return () => {
      audio.pause();
      audio.src = '';
      if (pendingRef.current) {
        pendingRef.current.pause();
        pendingRef.current.src = '';
        pendingRef.current = null;
      }
    };
    // wireAudio closes over stable Zustand actions (never change identity),
    // so this still only runs once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // React to track changes — start fresh from the beginning
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    // A track change makes any in-flight settings/seek preload for the
    // previous track moot.
    if (pendingRef.current) {
      pendingRef.current.pause();
      pendingRef.current.src = '';
      pendingRef.current = null;
    }

    if (!currentTrack) {
      hasSrcRef.current = false;
      audio.pause();
      return;
    }

    // Duration is seeded from track metadata directly in the store's
    // playTrack/nextTrack/prevTrack actions — the stream is a live ffmpeg
    // pipe with no declared length, so the <audio> element itself never
    // reports a usable duration. Buffering/error state is driven by the
    // audio element's own 'waiting'/'canplay'/'error' events below.
    offsetMsRef.current = 0;
    settingsKeyRef.current = JSON.stringify(settings);

    const url = buildStreamUrl(currentTrack.id, settings);
    hasSrcRef.current = true;
    audio.src = url;
    audio.load();
    if (playing) {
      audio.play().catch((err) => {
        if (err?.name === 'AbortError') return;
        // Autoplay blocked — handled by user gesture
        console.warn('[audio] autoplay blocked:', err.message);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack?.id]);

  // Warm the server's URL cache for whatever Next/Previous would jump to, so
  // skipping forward or back doesn't pay the yt-dlp resolution delay that a
  // cold /stream request incurs on first play of a track.
  useEffect(() => {
    if (!currentTrack) return;
    const { queue, history } = usePlayerStore.getState();
    const nextId = queue[0]?.id;
    const prevId = history[0]?.track.id;
    if (nextId) prefetchTrack(nextId);
    if (prevId) prefetchTrack(prevId);
    // Only re-run when the track itself changes — queue/history are read
    // fresh via getState() above rather than tracked as deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack?.id]);

  // Re-apply amplifier settings to the currently playing track without
  // losing playback position — debounced so dragging a slider doesn't spawn
  // a new ffmpeg process on every tick.
  useEffect(() => {
    if (!audioRef.current || !currentTrack) return;
    const key = JSON.stringify(settings);
    if (key === settingsKeyRef.current) return;

    const timer = setTimeout(() => {
      // Read fresh rather than closing over the element from effect-setup
      // time — a previous switch may have already promoted a different
      // element to `audioRef.current` by the time this timer fires.
      const audio = audioRef.current;
      if (!audio || !currentTrack) return;
      settingsKeyRef.current = key;
      const resumeAtMs = offsetMsRef.current + audio.currentTime * 1000;
      const wasPlaying = playing && !audio.paused;
      const url = buildStreamUrl(currentTrack.id, settings, resumeAtMs / 1000);
      switchStream(url, resumeAtMs, wasPlaying);
    }, SETTINGS_APPLY_DEBOUNCE_MS);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(settings)]);

  // React to play/pause
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (playing) {
      if (audio.paused) audio.play().catch(() => {});
    } else {
      audio.pause();
      pendingRef.current?.pause();
    }
    // Intentionally reacts only to `playing` — track changes are handled by
    // the effect above, which already starts playback itself when needed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  // React to volume/mute
  useEffect(() => {
    const vol = muted ? 0 : Math.min(1, volume / 100);
    if (audioRef.current) audioRef.current.volume = vol;
    if (pendingRef.current) pendingRef.current.volume = vol;
  }, [volume, muted]);

  // Seeking means asking the server to re-encode starting at the requested
  // position (the piped stream has no seekable byte ranges of its own).
  const seek = useCallback((ms: number) => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    const wasPlaying = playing && !audio.paused;
    setPosition(ms);
    const url = buildStreamUrl(currentTrack.id, settings, ms / 1000);
    switchStream(url, ms, wasPlaying);
    if (wasPlaying) {
      usePlayerStore.getState().syncPresence(ms);
    }
  }, [currentTrack, settings, playing, setPosition, switchStream]);

  return { audioRef, buffering, error, seek };
}
