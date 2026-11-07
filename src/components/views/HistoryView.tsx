'use client';
import { useEffect, useState } from 'react';
import { History as HistoryIcon } from 'lucide-react';
import { usePlayerStore } from '@/store/playerStore';
import { TrackList } from '@/components/ui/TrackList';

export function HistoryView() {
  const history = usePlayerStore((s) => s.history);
  const playTrack = usePlayerStore((s) => s.playTrack);

  // "Time ago" labels depend on the current time, which can't be read
  // directly during render (impure). Refresh it on a timer instead.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(interval);
  }, []);

  const getTimeAgo = (timestamp: number) => {
    const diff = Math.floor((now - timestamp) / 1000);
    if (diff < 60) return 'Just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  };

  const tracks = history.map((entry) => entry.track);

  return (
    <div className="page">
      <header className="page-head page-head-row">
        <div>
          <h1 className="page-title">History</h1>
          <p className="muted">What you’ve listened to recently.</p>
        </div>
        {history.length > 0 && (
          <button className="btn btn-quiet" onClick={() => usePlayerStore.setState({ history: [] })}>
            Clear history
          </button>
        )}
      </header>

      {history.length === 0 ? (
        <div className="empty-state">
          <HistoryIcon size={22} />
          <strong>Nothing here yet</strong>
          <p>Songs you play will show up here.</p>
        </div>
      ) : (
        <TrackList
          tracks={tracks}
          onPlay={(track) => playTrack(track)}
          meta={(_, i) => getTimeAgo(history[i].playedAt)}
          metaLabel="Played"
        />
      )}
    </div>
  );
}
