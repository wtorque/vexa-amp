'use client';
import { ListMusic, Radio, X } from 'lucide-react';
import { usePlayerStore } from '@/store/playerStore';
import { formatTime } from '@/components/ui/WaveformSeekbar';
import { Artwork, PlayingBars } from '@/components/ui/Artwork';

export function QueuePanel() {
  const queue = usePlayerStore((s) => s.queue);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const playing = usePlayerStore((s) => s.playing);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const clearQueue = usePlayerStore((s) => s.clearQueue);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const autoplay = usePlayerStore((s) => s.autoplay);
  const setAutoplay = usePlayerStore((s) => s.setAutoplay);

  return (
    <div className="queue">
      {currentTrack && (
        <section className="queue-section">
          <h3 className="queue-label">Now playing</h3>
          <div className="queue-item is-current">
            <Artwork src={currentTrack.thumbnail} size={44} />
            <span className="queue-text">
              <strong>{currentTrack.title}</strong>
              <small>{currentTrack.artist}</small>
            </span>
            <PlayingBars active={playing} />
          </div>
        </section>
      )}

      <button
        className={`pill-btn${autoplay ? ' is-active' : ''}`}
        onClick={() => setAutoplay(!autoplay)}
        aria-pressed={autoplay}
        title="When the queue ends, keep playing similar songs"
      >
        <Radio size={14} /> <span>Autoplay {autoplay ? 'on' : 'off'}</span>
      </button>

      <section className="queue-section queue-grow">
        <div className="queue-label-row">
          <h3 className="queue-label">Up next{queue.length > 0 && ` · ${queue.length}`}</h3>
          {queue.length > 0 && <button className="link-btn" onClick={clearQueue}>Clear</button>}
        </div>

        {queue.length === 0 ? (
          <div className="empty-state empty-state-compact">
            <ListMusic size={20} />
            <strong>Your queue is empty</strong>
            <p>Use “Add to queue” or “Play next” from any song’s menu.</p>
          </div>
        ) : (
          <ol className="queue-list">
            {queue.map((track, i) => (
              <li key={`${track.id}-${i}`}>
                <button
                  className="queue-item"
                  onClick={() => { removeFromQueue(i); playTrack(track); }}
                  title={`Play ${track.title}`}
                >
                  <Artwork src={track.thumbnail} size={40} />
                  <span className="queue-text">
                    <strong>{track.title}</strong>
                    <small>{track.artist}</small>
                  </span>
                  <span className="queue-time">{track.duration ? formatTime(track.duration * 1000) : ''}</span>
                </button>
                <button
                  className="icon-btn icon-btn-sm queue-remove"
                  onClick={() => removeFromQueue(i)}
                  aria-label={`Remove ${track.title} from queue`}
                  title="Remove"
                >
                  <X size={14} />
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
