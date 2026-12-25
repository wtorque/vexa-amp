'use client';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  Heart, ListEnd, ListPlus, ListStart, MoreHorizontal, Play, Plus, Trash2,
} from 'lucide-react';
import { usePlayerStore, type Track } from '@/store/playerStore';
import { formatTime } from '@/components/ui/WaveformSeekbar';
import { Artwork, PlayingBars } from '@/components/ui/Artwork';
import { CreatePlaylistDialog } from '@/components/ui/Dialog';

interface TrackListProps {
  tracks: Track[];
  /** Defaults to playing the list as a context (rest of list becomes the queue). */
  onPlay?: (track: Track, index: number) => void;
  /** Optional extra column, e.g. "2h ago". */
  meta?: (track: Track, index: number) => ReactNode;
  metaLabel?: string;
  onRemove?: (track: Track, index: number) => void;
  removeLabel?: string;
  showHeader?: boolean;
  /** Playlist the list belongs to — hidden from its own "Add to playlist" menu. */
  playlistId?: string;
}

export function TrackList({
  tracks, onPlay, meta, metaLabel, onRemove, removeLabel = 'Remove', showHeader = true, playlistId,
}: TrackListProps) {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const playing = usePlayerStore((s) => s.playing);
  const favorites = usePlayerStore((s) => s.favorites);
  const playList = usePlayerStore((s) => s.playList);
  const addToQueueNext = usePlayerStore((s) => s.addToQueueNext);
  const addToFavorites = usePlayerStore((s) => s.addToFavorites);
  const removeFromFavorites = usePlayerStore((s) => s.removeFromFavorites);
  const [menu, setMenu] = useState<{ index: number; anchor: DOMRect } | null>(null);

  const play = (track: Track, index: number) => {
    if (onPlay) onPlay(track, index);
    else playList(tracks, index);
  };

  return (
    <div className={`track-list${meta ? ' has-meta' : ''}`} role="list">
      {showHeader && (
        <div className="track-list-head" aria-hidden>
          <span>#</span>
          <span>Title</span>
          {meta && <span className="track-meta">{metaLabel}</span>}
          <span className="track-duration">Time</span>
          <span />
        </div>
      )}
      {tracks.map((track, index) => {
        const isCurrent = currentTrack?.id === track.id;
        const isFav = favorites.some((f) => f.id === track.id);
        return (
          <div
            key={`${track.id}-${index}`}
            role="listitem"
            className={`track-row${isCurrent ? ' is-current' : ''}`}
            onClick={() => play(track, index)}
            onContextMenu={(event) => {
              event.preventDefault();
              setMenu({ index, anchor: new DOMRect(event.clientX, event.clientY, 0, 0) });
            }}
          >
            <button className="track-main" aria-label={`Play ${track.title} by ${track.artist}`}>
              <span className="track-index">
                {isCurrent ? <PlayingBars active={playing} /> : <span className="track-number">{index + 1}</span>}
                <Play size={14} fill="currentColor" className="track-play-icon" />
              </span>
              <Artwork src={track.thumbnail} size={40} />
              <span className="track-text">
                <span className="track-title">{track.title}</span>
                <span className="track-artist">{track.artist}</span>
              </span>
            </button>
            {meta && <span className="track-meta">{meta(track, index)}</span>}
            <span className="track-duration">{track.duration ? formatTime(track.duration * 1000) : '—'}</span>
            <span className="track-actions">
              <button
                className="icon-btn icon-btn-sm"
                onClick={(event) => {
                  event.stopPropagation();
                  addToQueueNext(track);
                }}
                aria-label={`Play ${track.title} next`}
                title="Play next"
              >
                <ListStart size={15} />
              </button>
              <button
                className={`icon-btn icon-btn-sm track-like${isFav ? ' is-active' : ''}`}
                onClick={(event) => {
                  event.stopPropagation();
                  if (isFav) removeFromFavorites(track.id);
                  else addToFavorites(track);
                }}
                aria-label={isFav ? 'Remove from liked songs' : 'Add to liked songs'}
                aria-pressed={isFav}
              >
                <Heart size={15} fill={isFav ? 'currentColor' : 'none'} />
              </button>
              <button
                className="icon-btn icon-btn-sm"
                onClick={(event) => {
                  event.stopPropagation();
                  setMenu({ index, anchor: event.currentTarget.getBoundingClientRect() });
                }}
                aria-label={`More options for ${track.title}`}
                aria-haspopup="menu"
              >
                <MoreHorizontal size={16} />
              </button>
            </span>
          </div>
        );
      })}

      {menu && tracks[menu.index] && (
        <TrackMenu
          track={tracks[menu.index]}
          anchor={menu.anchor}
          playlistId={playlistId}
          onClose={() => setMenu(null)}
          onPlay={() => play(tracks[menu.index], menu.index)}
          onRemove={onRemove ? () => onRemove(tracks[menu.index], menu.index) : undefined}
          removeLabel={removeLabel}
        />
      )}
    </div>
  );
}

interface TrackMenuProps {
  track: Track;
  anchor: DOMRect;
  playlistId?: string;
  onClose: () => void;
  onPlay: () => void;
  onRemove?: () => void;
  removeLabel: string;
}

export function TrackMenu({ track, anchor, playlistId, onClose, onPlay, onRemove, removeLabel }: TrackMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: anchor.right, top: anchor.bottom + 4 });
  const [creating, setCreating] = useState(false);
  const playlists = usePlayerStore((s) => s.playlists);
  const favorites = usePlayerStore((s) => s.favorites);
  const isFav = favorites.some((f) => f.id === track.id);
  const targets = playlists.filter((p) => p.id !== playlistId);

  // Keep the menu on screen: flip above / shift left when it would overflow.
  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const margin = 8;
    let left = anchor.right - width;
    if (anchor.width === 0) left = anchor.left; // context menu: open at cursor
    let top = anchor.bottom + 4;
    if (top + height > window.innerHeight - margin) top = Math.max(margin, anchor.top - height - 4);
    left = Math.min(Math.max(margin, left), window.innerWidth - width - margin);
    setPos({ left, top });
  }, [anchor]);

  // Latest onClose without re-binding the listeners below on every render.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    menuRef.current?.querySelector<HTMLElement>('button')?.focus();
    const onClose = () => onCloseRef.current();
    const onDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    const onScroll = () => onClose();
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onScroll);
    document.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onScroll);
      document.removeEventListener('scroll', onScroll, true);
    };
  }, []);

  const run = (action: () => void) => () => {
    action();
    onClose();
  };

  const store = usePlayerStore.getState;

  if (creating) {
    return (
      <CreatePlaylistDialog
        open
        onClose={onClose}
        onCreated={(id) => store().addTrackToPlaylist(id, track)}
      />
    );
  }

  return createPortal(
    <div
      ref={menuRef}
      className="menu"
      role="menu"
      style={{ left: pos.left, top: pos.top }}
      onClick={(event) => event.stopPropagation()}
    >
      <div className="menu-title">{track.title}</div>
      <button role="menuitem" onClick={run(onPlay)}><Play size={15} /> Play</button>
      <button role="menuitem" onClick={run(() => store().addToQueueNext(track))}><ListStart size={15} /> Play next</button>
      <button role="menuitem" onClick={run(() => store().addToQueue(track))}><ListEnd size={15} /> Add to queue</button>
      <button
        role="menuitem"
        onClick={run(() => (isFav ? store().removeFromFavorites(track.id) : store().addToFavorites(track)))}
      >
        <Heart size={15} /> {isFav ? 'Remove from liked' : 'Add to liked'}
      </button>
      <div className="menu-sep" />
      <div className="menu-label"><ListPlus size={13} /> Add to playlist</div>
      <div className="menu-scroll">
        {targets.map((p) => {
          const has = p.tracks.some((t) => t.id === track.id);
          return (
            <button
              key={p.id}
              role="menuitem"
              disabled={has}
              onClick={run(() => store().addTrackToPlaylist(p.id, track))}
            >
              <span className="menu-emoji">{p.icon || '♫'}</span>
              <span className="menu-grow">{p.name}</span>
              {has && <span className="menu-hint">Added</span>}
            </button>
          );
        })}
      </div>
      <button role="menuitem" onClick={() => setCreating(true)}><Plus size={15} /> New playlist…</button>
      {onRemove && (
        <>
          <div className="menu-sep" />
          <button role="menuitem" className="menu-danger" onClick={run(onRemove)}><Trash2 size={15} /> {removeLabel}</button>
        </>
      )}
    </div>,
    document.body,
  );
}
