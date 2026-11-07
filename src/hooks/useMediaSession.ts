'use client';
import { useEffect, useRef } from 'react';
import { usePlayerStore } from '@/store/playerStore';

const DEFAULT_TITLE = 'Vexa Amplifier — Premium Music Player';
const SEEK_OFFSET_S = 10;

// Wires the player into the OS: hardware media keys, headphone buttons,
// macOS Now Playing / Control Center, and the lock screen. Also mirrors the
// current track into the tab/window title.
export function useMediaSession(seek: (ms: number) => void) {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const playing = usePlayerStore((s) => s.playing);
  const duration = usePlayerStore((s) => s.duration);
  // Coarse bucket: the OS extrapolates position from playbackRate itself,
  // so it only needs a resync now and then (and on seek / play / pause).
  const positionBucket = usePlayerStore((s) => Math.floor(s.position / 5000));

  const seekRef = useRef(seek);
  useEffect(() => {
    seekRef.current = seek;
  }, [seek]);

  // Window title
  useEffect(() => {
    if (!currentTrack) {
      document.title = DEFAULT_TITLE;
      return;
    }
    document.title = `${playing ? '▶' : '❚❚'} ${currentTrack.title} · ${currentTrack.artist}`;
  }, [currentTrack, playing]);

  useEffect(() => () => {
    document.title = DEFAULT_TITLE;
  }, []);

  // Metadata
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    if (!currentTrack) {
      navigator.mediaSession.metadata = null;
      return;
    }
    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentTrack.title,
      artist: currentTrack.artist,
      album: currentTrack.album ?? 'Vexa Amplifier',
      artwork: currentTrack.thumbnail
        ? [{ src: currentTrack.thumbnail, sizes: '512x512' }]
        : [],
    });
  }, [currentTrack]);

  // Playback state
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.playbackState = !currentTrack ? 'none' : playing ? 'playing' : 'paused';
  }, [currentTrack, playing]);

  // Position
  useEffect(() => {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
    const durationS = duration / 1000;
    if (!currentTrack || !Number.isFinite(durationS) || durationS <= 0) return;
    const positionS = Math.min(durationS, Math.max(0, usePlayerStore.getState().position / 1000));
    try {
      navigator.mediaSession.setPositionState({ duration: durationS, position: positionS, playbackRate: 1 });
    } catch {
      // Ignore: some engines reject transient states mid-track-change.
    }
  }, [currentTrack, duration, playing, positionBucket]);

  // Action handlers — registered once; read fresh state at call time.
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const session = navigator.mediaSession;
    const seekBy = (deltaS: number) => {
      const { position, duration: dur, currentTrack: track } = usePlayerStore.getState();
      if (!track) return;
      const target = Math.max(0, Math.min(dur > 0 ? dur - 500 : Infinity, position + deltaS * 1000));
      seekRef.current(target);
    };

    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ['play', () => usePlayerStore.getState().setPlaying(true)],
      ['pause', () => usePlayerStore.getState().setPlaying(false)],
      ['stop', () => usePlayerStore.getState().setPlaying(false)],
      ['nexttrack', () => usePlayerStore.getState().nextTrack()],
      ['previoustrack', () => usePlayerStore.getState().prevTrack()],
      ['seekforward', (d) => seekBy(d.seekOffset ?? SEEK_OFFSET_S)],
      ['seekbackward', (d) => seekBy(-(d.seekOffset ?? SEEK_OFFSET_S))],
      ['seekto', (d) => {
        if (d.seekTime === undefined || !usePlayerStore.getState().currentTrack) return;
        seekRef.current(Math.max(0, d.seekTime * 1000));
      }],
    ];

    for (const [action, handler] of handlers) {
      try { session.setActionHandler(action, handler); } catch { /* unsupported action */ }
    }
    return () => {
      for (const [action] of handlers) {
        try { session.setActionHandler(action, null); } catch { /* unsupported action */ }
      }
    };
  }, []);
}
