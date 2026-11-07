'use client';
import { useCallback, useEffect, useState } from 'react';
import { usePlayerStore } from '@/store/playerStore';
import { WaveformSeekbar, formatTime } from '@/components/ui/WaveformSeekbar';
import { useAudioPlayer } from '@/hooks/useAudioPlayer';
import { usePlayerShortcuts } from '@/hooks/usePlayerShortcuts';
import { useMediaSession } from '@/hooks/useMediaSession';
import { ShortcutsOverlay } from '@/components/ui/ShortcutsOverlay';
import { Spinner } from '@/components/ui/Spinner';
import { Artwork } from '@/components/ui/Artwork';
import { fillStyle } from '@/components/ui/Slider';
import {
  Shuffle, SkipBack, Play, Pause, SkipForward, Repeat, Repeat1,
  Heart, Volume1, Volume2, VolumeX, ListMusic, SlidersHorizontal,
  Maximize2, Minimize2, AlertCircle,
} from 'lucide-react';

const REPEAT_LABEL = { none: 'Repeat off', queue: 'Repeat queue', track: 'Repeat track' } as const;

export function PlayerBar() {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const playing = usePlayerStore((s) => s.playing);
  const position = usePlayerStore((s) => s.position);
  const duration = usePlayerStore((s) => s.duration);
  const volume = usePlayerStore((s) => s.volume);
  const muted = usePlayerStore((s) => s.muted);
  const repeat = usePlayerStore((s) => s.repeat);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const queueLength = usePlayerStore((s) => s.queue.length);
  const showQueue = usePlayerStore((s) => s.showQueue);
  const showAmplifier = usePlayerStore((s) => s.showAmplifier);
  const enhanced = usePlayerStore((s) => s.settings.enhanced);
  const favorites = usePlayerStore((s) => s.favorites);
  const {
    togglePlay, nextTrack, prevTrack, setVolume, toggleMute, setRepeat, toggleShuffle,
    setShowQueue, setShowAmplifier, addToFavorites, removeFromFavorites,
  } = usePlayerStore.getState();

  const { seek, buffering, error } = useAudioPlayer();

  useEffect(() => {
    const sync = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const isFav = currentTrack ? favorites.some((f) => f.id === currentTrack.id) : false;

  const toggleFav = () => {
    if (!currentTrack) return;
    if (isFav) removeFromFavorites(currentTrack.id);
    else addToFavorites(currentTrack);
  };

  const cycleRepeat = () => {
    const modes = ['none', 'queue', 'track'] as const;
    setRepeat(modes[(modes.indexOf(repeat) + 1) % modes.length]);
  };

  const toggleFullscreen = useCallback(async () => {
    setFullscreenError(null);
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
      else setFullscreenError('Fullscreen is unavailable in this browser.');
    } catch {
      setFullscreenError('Fullscreen could not be enabled.');
    }
  }, []);

  usePlayerShortcuts({ seek, toggleFullscreen: () => void toggleFullscreen() });
  useMediaSession(seek);

  const effectiveVolume = muted ? 0 : volume;
  const VolumeIcon = effectiveVolume === 0 ? VolumeX : effectiveVolume < 50 ? Volume1 : Volume2;
  const message = error ? `${error}` : fullscreenError;

  return (
    <div className="player-bar">
      <div className="player-track">
        <Artwork src={currentTrack?.thumbnail} size={52} rounded="md" />
        <div className="player-track-text">
          <span className="player-title">{currentTrack?.title || 'Nothing playing'}</span>
          <span className="player-artist">{currentTrack?.artist || 'Pick a song to start listening'}</span>
        </div>
        {currentTrack && (
          <button
            onClick={toggleFav}
            className={`icon-btn player-like${isFav ? ' is-active' : ''}`}
            title={isFav ? 'Remove from liked songs (H)' : 'Add to liked songs (H)'}
            aria-label={isFav ? 'Remove from liked songs' : 'Add to liked songs'}
            aria-pressed={isFav}
          >
            <Heart size={17} fill={isFav ? 'currentColor' : 'none'} />
          </button>
        )}
      </div>

      <div className="player-center">
        <div className="transport">
          <button
            className={`icon-btn transport-btn${shuffle ? ' is-active' : ''}`}
            onClick={toggleShuffle}
            title="Shuffle (S)"
            aria-label="Shuffle"
            aria-pressed={shuffle}
          >
            <Shuffle size={17} />
          </button>
          <button className="icon-btn transport-btn" onClick={prevTrack} title="Previous (Shift+←)" aria-label="Previous track">
            <SkipBack size={19} fill="currentColor" />
          </button>
          <button
            className="play-btn"
            onClick={togglePlay}
            disabled={!currentTrack}
            title={playing ? 'Pause (Space)' : 'Play (Space)'}
            aria-label={playing ? 'Pause' : 'Play'}
          >
            {buffering ? <Spinner size={20} /> : playing ? (
              <Pause size={20} fill="currentColor" />
            ) : (
              <Play size={20} fill="currentColor" style={{ marginLeft: 2 }} />
            )}
          </button>
          <button className="icon-btn transport-btn" onClick={nextTrack} title="Next (Shift+→)" aria-label="Next track">
            <SkipForward size={19} fill="currentColor" />
          </button>
          <button
            className={`icon-btn transport-btn${repeat !== 'none' ? ' is-active' : ''}`}
            onClick={cycleRepeat}
            title={`${REPEAT_LABEL[repeat]} (R)`}
            aria-label={REPEAT_LABEL[repeat]}
            aria-pressed={repeat !== 'none'}
          >
            {repeat === 'track' ? <Repeat1 size={17} /> : <Repeat size={17} />}
          </button>
        </div>
        <div className="progress">
          <span className="time">{formatTime(position)}</span>
          <WaveformSeekbar position={position} duration={duration} onSeek={seek} disabled={!currentTrack} />
          <span className="time">{formatTime(duration)}</span>
        </div>
      </div>

      <div className="player-extras">
        <div className="volume">
          <button
            className="icon-btn"
            onClick={toggleMute}
            title={muted ? 'Unmute (M)' : 'Mute (M)'}
            aria-label={muted ? 'Unmute' : 'Mute'}
          >
            <VolumeIcon size={17} />
          </button>
          <input
            type="range"
            min={0}
            max={150}
            step={1}
            value={effectiveVolume}
            onChange={(e) => {
              setVolume(Number(e.target.value));
              if (muted) toggleMute();
            }}
            className="range range-compact"
            style={fillStyle(effectiveVolume, 0, 150)}
            aria-label="Volume"
            title={`Volume ${volume}%${volume > 100 ? ' (boost)' : ''}`}
          />
        </div>
        <button
          className={`icon-btn${showQueue ? ' is-active' : ''}`}
          onClick={() => setShowQueue(!showQueue)}
          aria-pressed={showQueue}
          aria-label="Queue"
          title="Queue (Q)"
        >
          <ListMusic size={17} />
          {queueLength > 0 && <span className="dot-badge" aria-hidden>{queueLength > 9 ? '9+' : queueLength}</span>}
        </button>
        <button
          className={`pill-btn${showAmplifier ? ' is-active' : ''}`}
          onClick={() => setShowAmplifier(!showAmplifier)}
          aria-pressed={showAmplifier}
          title="Audio studio (A)"
        >
          <SlidersHorizontal size={14} />
          <span>Studio</span>
          {enhanced && <i className="pill-dot" aria-label="Enhance on" />}
        </button>
        <button
          onClick={() => void toggleFullscreen()}
          className="icon-btn player-fullscreen"
          title={isFullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
        >
          {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      </div>

      {message && (
        <div className="player-message" role="status">
          <AlertCircle size={14} />
          {message}
        </div>
      )}

      <ShortcutsOverlay />
    </div>
  );
}
