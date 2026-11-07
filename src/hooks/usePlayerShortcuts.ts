'use client';
import { useEffect, useRef } from 'react';
import { usePlayerStore } from '@/store/playerStore';

// Every seek restarts the server-side ffmpeg encode, so holding an arrow key
// must not fire one request per key-repeat. Seeks accumulate into a single
// target and only commit once the keys go quiet for this long.
const SEEK_COMMIT_DELAY_MS = 280;
const SEEK_STEP_MS = 10_000;
const VOLUME_STEP = 5;

export interface ShortcutDef {
  keys: string[];
  label: string;
}

// Single source of truth for the help overlay.
export const SHORTCUT_GROUPS: { title: string; items: ShortcutDef[] }[] = [
  {
    title: 'Playback',
    items: [
      { keys: ['Space'], label: 'Play / pause' },
      { keys: ['←', '→'], label: 'Seek 10 seconds' },
      { keys: ['Shift', '←/→'], label: 'Prev / next track' },
      { keys: ['0–9'], label: 'Jump to 0–90%' },
      { keys: ['S'], label: 'Toggle shuffle' },
      { keys: ['R'], label: 'Cycle repeat mode' },
    ],
  },
  {
    title: 'Volume',
    items: [
      { keys: ['↑', '↓'], label: 'Volume up / down' },
      { keys: ['M'], label: 'Mute / unmute' },
    ],
  },
  {
    title: 'Interface',
    items: [
      { keys: ['/'], label: 'Search' },
      { keys: ['H'], label: 'Like / unlike current track' },
      { keys: ['Q'], label: 'Toggle queue' },
      { keys: ['A'], label: 'Toggle audio studio' },
      { keys: ['E'], label: 'Toggle enhance' },
      { keys: ['F'], label: 'Toggle fullscreen' },
      { keys: ['?'], label: 'Show this help' },
      { keys: ['Esc'], label: 'Close panels' },
    ],
  },
];

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

function isActivatableTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && Boolean(target.closest('button, a[href], [role="button"]'));
}

interface Options {
  seek: (ms: number) => void;
  toggleFullscreen: () => void;
}

export function usePlayerShortcuts({ seek, toggleFullscreen }: Options) {
  // Kept in refs so the keydown listener is attached once, not re-bound on
  // every render (PlayerBar re-renders several times a second while playing).
  const seekRef = useRef(seek);
  const fullscreenRef = useRef(toggleFullscreen);
  useEffect(() => {
    seekRef.current = seek;
    fullscreenRef.current = toggleFullscreen;
  }, [seek, toggleFullscreen]);

  const pendingSeekRef = useRef<number | null>(null);
  const seekTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const queueSeek = (targetMs: number) => {
      const { duration, setPosition } = usePlayerStore.getState();
      const clamped = Math.max(0, Math.min(duration > 0 ? duration - 500 : targetMs, targetMs));
      pendingSeekRef.current = clamped;
      setPosition(clamped);
      if (seekTimerRef.current !== null) window.clearTimeout(seekTimerRef.current);
      seekTimerRef.current = window.setTimeout(() => {
        seekTimerRef.current = null;
        const target = pendingSeekRef.current;
        pendingSeekRef.current = null;
        if (target !== null) seekRef.current(target);
      }, SEEK_COMMIT_DELAY_MS);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;

      const store = usePlayerStore.getState();

      if (event.key === 'Escape') {
        if (store.showShortcuts) store.setShowShortcuts(false);
        else if (store.showAmplifier) store.setShowAmplifier(false);
        else if (store.showQueue) store.setShowQueue(false);
        else return;
        event.preventDefault();
        return;
      }

      if (isTypingTarget(event.target)) return;
      // Let a focused button handle its own Space/Enter activation.
      if ((event.key === ' ' || event.key === 'Enter') && isActivatableTarget(event.target)) return;

      const hasTrack = Boolean(store.currentTrack);
      const basePosition = pendingSeekRef.current ?? store.position;
      let handled = true;

      switch (event.key) {
        case ' ':
        case 'k':
        case 'K':
          if (hasTrack) store.togglePlay();
          break;
        case 'ArrowRight':
          if (event.shiftKey) store.nextTrack();
          else if (hasTrack) queueSeek(basePosition + SEEK_STEP_MS);
          break;
        case 'ArrowLeft':
          if (event.shiftKey) store.prevTrack();
          else if (hasTrack) queueSeek(basePosition - SEEK_STEP_MS);
          break;
        case 'ArrowUp':
          store.setVolume(store.volume + VOLUME_STEP);
          if (store.muted) store.toggleMute();
          break;
        case 'ArrowDown':
          store.setVolume(store.volume - VOLUME_STEP);
          break;
        case 'm':
        case 'M':
          store.toggleMute();
          break;
        case 's':
        case 'S':
          store.toggleShuffle();
          break;
        case 'r':
        case 'R': {
          const modes = ['none', 'queue', 'track'] as const;
          store.setRepeat(modes[(modes.indexOf(store.repeat) + 1) % modes.length]);
          break;
        }
        case 'h':
        case 'H': {
          const track = store.currentTrack;
          if (!track) break;
          if (store.favorites.some((f) => f.id === track.id)) store.removeFromFavorites(track.id);
          else store.addToFavorites(track);
          break;
        }
        case 'q':
        case 'Q':
          store.setShowQueue(!store.showQueue);
          break;
        case 'a':
        case 'A':
          store.setShowAmplifier(!store.showAmplifier);
          break;
        case 'e':
        case 'E':
          store.setEnhanced(!store.settings.enhanced);
          break;
        case 'f':
        case 'F':
          fullscreenRef.current();
          break;
        case '/':
          store.setActiveTab('search');
          // Already on the search tab: the input won't remount/autofocus.
          window.setTimeout(() => {
            document.querySelector<HTMLInputElement>('[data-search-input]')?.focus();
          }, 0);
          break;
        case '?':
          store.setShowShortcuts(!store.showShortcuts);
          break;
        default:
          if (/^[0-9]$/.test(event.key) && hasTrack && store.duration > 0) {
            queueSeek((Number(event.key) / 10) * store.duration);
          } else {
            handled = false;
          }
      }

      if (handled) event.preventDefault();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (seekTimerRef.current !== null) window.clearTimeout(seekTimerRef.current);
    };
  }, []);
}
