'use client';
import { Heart, Play, Shuffle } from 'lucide-react';
import { usePlayerStore } from '@/store/playerStore';
import { TrackList } from '@/components/ui/TrackList';
import { formatTime } from '@/components/ui/WaveformSeekbar';

export function LibraryView() {
  const favorites = usePlayerStore((s) => s.favorites);
  const playList = usePlayerStore((s) => s.playList);
  const setActiveTab = usePlayerStore((s) => s.setActiveTab);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);

  const totalMs = favorites.reduce((sum, t) => sum + (t.duration || 0) * 1000, 0);

  return (
    <div className="page">
      <header className="collection-head">
        <div className="collection-cover cover-liked"><Heart size={44} fill="currentColor" /></div>
        <div className="collection-info">
          <span className="eyebrow">Collection</span>
          <h1 className="page-title">Liked songs</h1>
          <p className="muted">
            {favorites.length} {favorites.length === 1 ? 'song' : 'songs'}
            {totalMs > 0 && ` · ${formatTime(totalMs)}`}
          </p>
        </div>
      </header>

      {favorites.length > 0 && (
        <div className="collection-actions">
          <button className="btn btn-primary" onClick={() => playList(favorites, 0)}>
            <Play size={16} fill="currentColor" /> Play
          </button>
          <button
            className="btn btn-secondary"
            onClick={() => {
              if (!shuffle) toggleShuffle();
              playList(favorites, Math.floor(Math.random() * favorites.length));
            }}
          >
            <Shuffle size={16} /> Shuffle
          </button>
        </div>
      )}

      {favorites.length === 0 ? (
        <div className="empty-state">
          <Heart size={22} />
          <strong>Songs you like will appear here</strong>
          <p>Tap the heart on any track to save it.</p>
          <button className="btn btn-secondary" onClick={() => setActiveTab('search')}>Find music</button>
        </div>
      ) : (
        // No onRemove: the track menu's like toggle already offers "Remove from liked".
        <TrackList tracks={favorites} />
      )}
    </div>
  );
}
