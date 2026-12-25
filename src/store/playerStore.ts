import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { getPresets, getRelatedTracks, setDiscordPresence } from '@/lib/api';

export interface Track {
  id: string;
  title: string;
  artist: string;
  album?: string;
  duration: number;
  thumbnail?: string;
  sourceUrl: string;
  sourceType: 'youtube' | 'upload' | 'direct';
}

export interface CompressorSettings {
  threshold: number;
  ratio: number;
  attack: number;
  release: number;
}

export interface LimiterSettings {
  ceiling: number;
  release: number;
}

export interface BassSettings {
  amount: number;
  frequency: number;
  width: number;
}

export type AudioQuality = 'high' | 'lossless';

export interface SpatialSettings {
  enabled: boolean;
  intensity: number; // 0-1, continuous — UI labels points along it 8D..100D
  mode?: 'wtorque';  // full hard-pan left<->right sweep, ignores intensity
}

export interface AudioSettings {
  eq: number[];           // 10 bands: 31,62,125,250,500,1k,2k,4k,8k,16k dB
  preamp: number;
  bass: BassSettings;
  clarity: number;
  stereoWidth: number;
  compressor: CompressorSettings;
  limiter: LimiterSettings;
  loudnessTarget: number;
  enhanced: boolean;
  quality: AudioQuality;
  spatial: SpatialSettings;
}

export interface Preset {
  id: string;
  name: string;
  icon?: string;
  custom?: boolean;
  eq: number[];
  preamp: number;
  bass: BassSettings;
  clarity: number;
  stereoWidth: number;
  compressor: CompressorSettings;
  limiter: LimiterSettings;
  loudnessTarget: number;
  enhanced: boolean;
}

export interface HistoryEntry {
  track: Track;
  playedAt: number;
  duration: number;
}

export interface Playlist {
  id: string;
  name: string;
  icon?: string;
  tracks: Track[];
  createdAt: number;
}

export type RepeatMode = 'none' | 'track' | 'queue';
export type AppTab = 'home' | 'search' | 'library' | 'playlists' | 'history';
export type ThemePreference = 'system' | 'light' | 'dark';

function syncDiscordPresence(track: Track | null, playing: boolean, positionMs?: number) {
  if (typeof window === 'undefined') return;
  const pos = positionMs !== undefined ? positionMs : (usePlayerStore.getState?.()?.position || 0);
  void setDiscordPresence(track, playing, pos).catch(() => {});
}

const DEFAULT_SETTINGS: AudioSettings = {
  eq: Array(10).fill(0),
  preamp: 0,
  bass: { amount: 0, frequency: 100, width: 1 },
  clarity: 0,
  stereoWidth: 100,
  compressor: { threshold: -18, ratio: 2, attack: 10, release: 100 },
  limiter: { ceiling: -1, release: 50 },
  loudnessTarget: -14,
  enhanced: true,
  quality: 'lossless',
  spatial: { enabled: false, intensity: 0.15 },
};

interface PlayerState {
  // Playback
  currentTrack: Track | null;
  queue: Track[];
  history: HistoryEntry[];
  position: number;
  duration: number;
  volume: number;
  playing: boolean;
  paused: boolean;
  repeat: RepeatMode;
  shuffle: boolean;
  autoplay: boolean;
  muted: boolean;

  // Audio settings
  settings: AudioSettings;
  activePresetId: string | null;
  presets: Preset[];
  presetsLoaded: boolean;

  // UI
  activeTab: AppTab;
  searchQuery: string;
  searchResults: Track[];
  recentSearchTracks: Track[];
  playlists: Playlist[];
  favorites: Track[];
  showQueue: boolean;
  showAmplifier: boolean;
  showShortcuts: boolean;
  theme: ThemePreference;
  openPlaylistId: string | null;
  currentView: 'main' | 'playlist' | 'search';

  // Actions
  setCurrentTrack: (track: Track | null) => void;
  playTrack: (track: Track, addToQueue?: boolean) => void;
  playList: (tracks: Track[], startIndex?: number) => void;
  addToQueue: (track: Track) => void;
  addToQueueNext: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  clearQueue: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  setPosition: (pos: number) => void;
  setDuration: (dur: number) => void;
  setVolume: (vol: number) => void;
  setPlaying: (p: boolean) => void;
  togglePlay: () => void;
  syncPresence: (pos?: number) => void;
  setRepeat: (r: RepeatMode) => void;
  toggleShuffle: () => void;
  toggleMute: () => void;

  updateEq: (band: number, value: number) => void;
  setPreamp: (v: number) => void;
  setBass: (b: Partial<BassSettings>) => void;
  setClarity: (v: number) => void;
  setStereoWidth: (v: number) => void;
  setCompressor: (c: Partial<CompressorSettings>) => void;
  setLimiter: (l: Partial<LimiterSettings>) => void;
  setEnhanced: (e: boolean) => void;
  setQuality: (q: AudioQuality) => void;
  setSpatial: (s: Partial<SpatialSettings>) => void;
  applyPreset: (preset: Preset) => void;
  resetSettings: () => void;
  setActivePreset: (id: string | null) => void;
  fetchPresets: () => Promise<void>;

  setActiveTab: (t: AppTab) => void;
  setSearchQuery: (q: string) => void;
  setSearchResults: (r: Track[]) => void;
  addRecentSearchTracks: (tracks: Track[]) => void;
  addToHistory: (track: Track) => void;
  addToFavorites: (track: Track) => void;
  removeFromFavorites: (id: string) => void;
  isFavorite: (id: string) => boolean;
  createPlaylist: (name: string, icon?: string) => string;
  deletePlaylist: (id: string) => void;
  addTrackToPlaylist: (playlistId: string, track: Track) => void;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  setShowQueue: (v: boolean) => void;
  setAutoplay: (v: boolean) => void;
  refillAutoplay: () => Promise<void>;
  setShowAmplifier: (v: boolean) => void;
  setShowShortcuts: (v: boolean) => void;
  setTheme: (t: ThemePreference) => void;
  openPlaylist: (id: string | null) => void;
}

export const usePlayerStore = create<PlayerState>()(
  persist(
    (set, get) => ({
      currentTrack: null,
      queue: [],
      history: [],
      position: 0,
      duration: 0,
      volume: 80,
      playing: false,
      paused: false,
      repeat: 'none',
      shuffle: false,
      autoplay: true,
      muted: false,
      settings: DEFAULT_SETTINGS,
      activePresetId: 'pure',
      presets: [],
      presetsLoaded: false,
      activeTab: 'home',
      searchQuery: '',
      searchResults: [],
      recentSearchTracks: [],
      playlists: [],
      favorites: [],
      showQueue: false,
      showAmplifier: false,
      showShortcuts: false,
      theme: 'system',
      openPlaylistId: null,
      currentView: 'main',

      setCurrentTrack: (track) => {
        set({ currentTrack: track, duration: track ? track.duration * 1000 : 0 });
        syncDiscordPresence(track, get().playing, get().position);
      },

      playTrack: (track, addToQueue = false) => {
        const { currentTrack, queue, addToHistory } = get();
        if (currentTrack) addToHistory(currentTrack);
        if (addToQueue) {
          set({ queue: [...queue, track] });
        } else {
          set({ currentTrack: track, playing: true, paused: false, position: 0, duration: track.duration * 1000 });
          syncDiscordPresence(track, true, 0);
          void get().refillAutoplay();
        }
      },

      // Autoplay: when nothing is queued, quietly fill the queue with tracks
      // related to the current one so playback never just stops. Fetched
      // ahead of time, so the next track starts with no gap.
      refillAutoplay: async () => {
        const seed = get().currentTrack;
        if (!seed || !get().autoplay || get().queue.length > 0) return;
        try {
          const { results } = (await getRelatedTracks(seed.id)) as { results: Track[] };
          const { currentTrack, queue, history, autoplay } = get();
          // Stale: user moved on, turned autoplay off, or queued something meanwhile.
          if (currentTrack?.id !== seed.id || !autoplay || queue.length > 0) return;
          const played = new Set([seed.id, ...history.slice(0, 20).map((h) => h.track.id)]);
          const fresh = results.filter((t) => !played.has(t.id));
          if (fresh.length > 0) set({ queue: fresh });
        } catch {
          // Offline / API down: fall through, nextTrack handles an empty queue.
        }
      },

      // Plays a list "as a context": the picked track starts and everything
      // after it in the list becomes the up-next queue.
      playList: (tracks, startIndex = 0) => {
        const start = tracks[startIndex];
        if (!start) return;
        get().playTrack(start);
        set({ queue: tracks.slice(startIndex + 1) });
      },

      addToQueue: (track) => set((s) => ({ queue: [...s.queue, track] })),
      addToQueueNext: (track) => set((s) => ({ queue: [track, ...s.queue] })),
      removeFromQueue: (index) => set((s) => {
        const q = [...s.queue];
        q.splice(index, 1);
        return { queue: q };
      }),
      clearQueue: () => set({ queue: [] }),

      nextTrack: () => {
        const { queue, currentTrack, repeat, shuffle, autoplay, addToHistory } = get();
        if (currentTrack) addToHistory(currentTrack);
        if (repeat === 'track') {
          set({ position: 0, playing: true });
          syncDiscordPresence(currentTrack, true, 0);
          return;
        }
        if (queue.length === 0) {
          // Autoplay fallback (prefill hadn't landed): look up related now.
          if (autoplay && currentTrack) {
            void getRelatedTracks(currentTrack.id).then(({ results }: { results: Track[] }) => {
              const state = get();
              if (state.currentTrack?.id !== currentTrack.id || state.queue.length > 0) return;
              const played = new Set([currentTrack.id, ...state.history.slice(0, 20).map((h) => h.track.id)]);
              const [first, ...rest] = results.filter((t) => !played.has(t.id));
              if (!first) { state.setPlaying(false); return; }
              set({ currentTrack: first, queue: rest, playing: true, paused: false, position: 0, duration: first.duration * 1000 });
              syncDiscordPresence(first, true, 0);
            }).catch(() => get().setPlaying(false));
            set({ playing: false });
            return;
          }
          set({ playing: false, currentTrack: null });
          syncDiscordPresence(null, false);
          return;
        }
        let nextIdx = 0;
        if (shuffle) nextIdx = Math.floor(Math.random() * queue.length);
        const next = queue[nextIdx];
        const newQueue = [...queue];
        newQueue.splice(nextIdx, 1);
        if (repeat === 'queue' && currentTrack) newQueue.push(currentTrack);
        set({ currentTrack: next, queue: newQueue, playing: true, paused: false, position: 0, duration: next.duration * 1000 });
        syncDiscordPresence(next, true, 0);
        if (newQueue.length === 0) void get().refillAutoplay();
      },

      prevTrack: () => {
        const { history, currentTrack, queue } = get();
        if (history.length === 0) { set({ position: 0 }); return; }
        const prev = history[0];
        set({
          currentTrack: prev.track,
          history: history.slice(1),
          queue: currentTrack ? [currentTrack, ...queue] : queue,
          playing: true,
          paused: false,
          position: 0,
          duration: prev.track.duration * 1000,
        });
        syncDiscordPresence(prev.track, true, 0);
      },

      setPosition: (pos) => set({ position: pos }),
      setDuration: (dur) => set({ duration: dur }),
      setVolume: (vol) => set({ volume: Math.max(0, Math.min(150, vol)) }),
      setPlaying: (p) => {
        set({ playing: p, paused: !p });
        syncDiscordPresence(get().currentTrack, p, get().position);
      },
      togglePlay: () => set((s) => {
        const nextPlaying = !s.playing;
        syncDiscordPresence(s.currentTrack, nextPlaying, s.position);
        return { playing: nextPlaying, paused: !nextPlaying };
      }),
      syncPresence: (pos) => {
        const s = get();
        syncDiscordPresence(s.currentTrack, s.playing, pos !== undefined ? pos : s.position);
      },
      setRepeat: (r) => set({ repeat: r }),
      toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),
      toggleMute: () => set((s) => ({ muted: !s.muted })),

      updateEq: (band, value) => set((s) => {
        const eq = [...s.settings.eq];
        eq[band] = Math.max(-12, Math.min(12, value));
        return { settings: { ...s.settings, eq }, activePresetId: null };
      }),
      setPreamp: (v) => set((s) => ({ settings: { ...s.settings, preamp: Math.max(-12, Math.min(12, v)) } })),
      setBass: (b) => set((s) => ({ settings: { ...s.settings, bass: { ...s.settings.bass, ...b } } })),
      setClarity: (v) => set((s) => ({ settings: { ...s.settings, clarity: Math.max(0, Math.min(1, v)) } })),
      setStereoWidth: (v) => set((s) => ({ settings: { ...s.settings, stereoWidth: Math.max(0, Math.min(150, v)) } })),
      setCompressor: (c) => set((s) => ({ settings: { ...s.settings, compressor: { ...s.settings.compressor, ...c } } })),
      setLimiter: (l) => set((s) => ({ settings: { ...s.settings, limiter: { ...s.settings.limiter, ...l } } })),
      setEnhanced: (e) => set((s) => ({ settings: { ...s.settings, enhanced: e } })),
      setQuality: (q) => set((s) => ({ settings: { ...s.settings, quality: q } })),
      setSpatial: (sp) => set((s) => ({ settings: { ...s.settings, spatial: { ...s.settings.spatial, ...sp } } })),

      applyPreset: (preset) => set((s) => ({
        settings: {
          ...s.settings,
          eq: preset.eq,
          preamp: preset.preamp,
          bass: preset.bass,
          clarity: preset.clarity,
          stereoWidth: preset.stereoWidth,
          compressor: preset.compressor,
          limiter: preset.limiter,
          loudnessTarget: preset.loudnessTarget,
          enhanced: preset.enhanced,
        },
        activePresetId: preset.id,
      })),

      resetSettings: () => set({ settings: DEFAULT_SETTINGS, activePresetId: 'pure' }),
      setActivePreset: (id) => set({ activePresetId: id }),

      fetchPresets: async () => {
        if (get().presetsLoaded) return;
        set({ presetsLoaded: true });
        try {
          const presets = await getPresets();
          set({ presets });
        } catch {
          set({ presetsLoaded: false });
        }
      },

      setActiveTab: (t) => set({ activeTab: t }),
      setSearchQuery: (q) => set({ searchQuery: q }),
      setSearchResults: (r) => set({ searchResults: r }),
      addRecentSearchTracks: (tracks) => set((s) => ({
        recentSearchTracks: [...tracks, ...s.recentSearchTracks]
          .filter((track, index, all) => all.findIndex((item) => item.id === track.id) === index)
          .slice(0, 30),
      })),

      addToHistory: (track) => set((s) => ({
        history: [{ track, playedAt: Date.now(), duration: s.position }, ...s.history].slice(0, 50),
      })),

      addToFavorites: (track) => set((s) => {
        if (s.favorites.find(f => f.id === track.id)) return s;
        return { favorites: [track, ...s.favorites] };
      }),
      removeFromFavorites: (id) => set((s) => ({ favorites: s.favorites.filter(f => f.id !== id) })),
      isFavorite: (id) => get().favorites.some(f => f.id === id),

      createPlaylist: (name, icon) => {
        const id = `pl-${Date.now()}`;
        set((s) => ({
          playlists: [...s.playlists, { id, name, icon: icon || '♫', tracks: [], createdAt: Date.now() }],
        }));
        return id;
      },
      deletePlaylist: (id) => set((s) => ({
        playlists: s.playlists.filter(p => p.id !== id),
        openPlaylistId: s.openPlaylistId === id ? null : s.openPlaylistId,
      })),
      addTrackToPlaylist: (playlistId, track) => set((s) => ({
        playlists: s.playlists.map(p => p.id === playlistId && !p.tracks.find(t => t.id === track.id)
          ? { ...p, tracks: [...p.tracks, track] } : p),
      })),
      removeTrackFromPlaylist: (playlistId, trackId) => set((s) => ({
        playlists: s.playlists.map(p => p.id === playlistId
          ? { ...p, tracks: p.tracks.filter(t => t.id !== trackId) } : p),
      })),

      // Queue and studio share one side column, so opening one closes the other.
      setShowQueue: (v) => set(v ? { showQueue: true, showAmplifier: false } : { showQueue: false }),
      setShowAmplifier: (v) => set(v ? { showAmplifier: true, showQueue: false } : { showAmplifier: false }),
      setAutoplay: (v) => {
        set({ autoplay: v });
        if (v) void get().refillAutoplay();
      },
      setShowShortcuts: (v) => set({ showShortcuts: v }),
      setTheme: (t) => set({ theme: t }),
      openPlaylist: (id) => set(id ? { openPlaylistId: id, activeTab: 'playlists' } : { openPlaylistId: null }),
    }),
    {
      name: 'vexa-amplifier-state',
      version: 5,
      // v3: highest quality (lossless FLAC, fast encode) is the default.
      // v4: default loop (repeat) mode enabled ('track').
      // v5: repeat-track would block autoplay, so default back to 'none'.
      migrate: (persisted: unknown, version: number) => {
        const state = persisted as { settings?: Partial<AudioSettings>; repeat?: RepeatMode } | undefined;
        if (version < 3 && state?.settings) state.settings.quality = 'lossless';
        if (version < 5 && state) state.repeat = 'none';
        return state as PlayerState;
      },
      partialize: (s) => ({
        volume: s.volume,
        repeat: s.repeat,
        shuffle: s.shuffle,
        autoplay: s.autoplay,
        settings: s.settings,
        activePresetId: s.activePresetId,
        playlists: s.playlists,
        favorites: s.favorites,
        recentSearchTracks: s.recentSearchTracks,
        history: s.history.slice(0, 20),
        showAmplifier: s.showAmplifier,
        theme: s.theme,
      }),
    }
  )
);
