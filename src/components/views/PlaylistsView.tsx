'use client';
import { useState } from 'react';
import { ArrowLeft, Library, Play, Plus, Shuffle, Trash2 } from 'lucide-react';
import { usePlayerStore } from '@/store/playerStore';
import { TrackList } from '@/components/ui/TrackList';
import { Artwork } from '@/components/ui/Artwork';
import { CreatePlaylistDialog, Dialog } from '@/components/ui/Dialog';
import { formatTime } from '@/components/ui/WaveformSeekbar';

export function PlaylistsView() {
  const playlists = usePlayerStore((s) => s.playlists);
  const openPlaylistId = usePlayerStore((s) => s.openPlaylistId);
  const openPlaylist = usePlayerStore((s) => s.openPlaylist);
  const deletePlaylist = usePlayerStore((s) => s.deletePlaylist);
  const removeTrackFromPlaylist = usePlayerStore((s) => s.removeTrackFromPlaylist);
  const playList = usePlayerStore((s) => s.playList);
  const setActiveTab = usePlayerStore((s) => s.setActiveTab);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);

  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const selected = playlists.find((p) => p.id === openPlaylistId);

  if (selected) {
    const totalMs = selected.tracks.reduce((sum, t) => sum + (t.duration || 0) * 1000, 0);
    const covers = selected.tracks.filter((t) => t.thumbnail).slice(0, 4);
    return (
      <div className="page">
        <button className="btn btn-quiet back-btn" onClick={() => openPlaylist(null)}>
          <ArrowLeft size={16} /> All playlists
        </button>

        <header className="collection-head">
          <PlaylistCover icon={selected.icon} covers={covers.map((t) => t.thumbnail!)} large />
          <div className="collection-info">
            <span className="eyebrow">Playlist</span>
            <h1 className="page-title">{selected.name}</h1>
            <p className="muted">
              {selected.tracks.length} {selected.tracks.length === 1 ? 'song' : 'songs'}
              {totalMs > 0 && ` · ${formatTime(totalMs)}`}
              {' · '}Created {new Date(selected.createdAt).toLocaleDateString()}
            </p>
          </div>
        </header>

        <div className="collection-actions">
          <button
            className="btn btn-primary"
            onClick={() => playList(selected.tracks, 0)}
            disabled={selected.tracks.length === 0}
          >
            <Play size={16} fill="currentColor" /> Play
          </button>
          <button
            className="btn btn-secondary"
            disabled={selected.tracks.length === 0}
            onClick={() => {
              if (!shuffle) toggleShuffle();
              playList(selected.tracks, Math.floor(Math.random() * selected.tracks.length));
            }}
          >
            <Shuffle size={16} /> Shuffle
          </button>
          <button className="btn btn-quiet btn-danger-text" onClick={() => setConfirmDelete(true)}>
            <Trash2 size={16} /> Delete
          </button>
        </div>

        {selected.tracks.length === 0 ? (
          <div className="empty-state">
            <Library size={22} />
            <strong>This playlist is empty</strong>
            <p>Use the ••• menu on any song and choose “Add to playlist”.</p>
            <button className="btn btn-secondary" onClick={() => setActiveTab('search')}>Find songs</button>
          </div>
        ) : (
          <TrackList
            tracks={selected.tracks}
            playlistId={selected.id}
            onRemove={(track) => removeTrackFromPlaylist(selected.id, track.id)}
            removeLabel="Remove from this playlist"
          />
        )}

        <Dialog
          open={confirmDelete}
          onClose={() => setConfirmDelete(false)}
          title="Delete playlist?"
          description={`“${selected.name}” will be removed. Songs stay in your library.`}
          width={380}
        >
          <div className="dialog-actions">
            <button className="btn btn-quiet" onClick={() => setConfirmDelete(false)}>Cancel</button>
            <button
              className="btn btn-danger"
              onClick={() => {
                setConfirmDelete(false);
                deletePlaylist(selected.id);
              }}
            >
              Delete
            </button>
          </div>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="page-head page-head-row">
        <div>
          <h1 className="page-title">Playlists</h1>
          <p className="muted">Your collections, for every mood and moment.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setCreating(true)}>
          <Plus size={16} /> New playlist
        </button>
      </header>

      {playlists.length === 0 ? (
        <div className="empty-state">
          <Library size={22} />
          <strong>No playlists yet</strong>
          <p>Create one, then add songs from any track’s ••• menu.</p>
          <button className="btn btn-secondary" onClick={() => setCreating(true)}>Create playlist</button>
        </div>
      ) : (
        <div className="card-grid">
          {playlists.map((pl) => (
            <button key={pl.id} className="card" onClick={() => openPlaylist(pl.id)}>
              <PlaylistCover icon={pl.icon} covers={pl.tracks.filter((t) => t.thumbnail).slice(0, 4).map((t) => t.thumbnail!)} />
              <strong>{pl.name}</strong>
              <small>{pl.tracks.length} {pl.tracks.length === 1 ? 'song' : 'songs'}</small>
            </button>
          ))}
          <button className="card card-new" onClick={() => setCreating(true)}>
            <span className="card-art card-art-new"><Plus size={28} /></span>
            <strong>New playlist</strong>
            <small>Start a collection</small>
          </button>
        </div>
      )}

      <CreatePlaylistDialog open={creating} onClose={() => setCreating(false)} onCreated={(id) => openPlaylist(id)} />
    </div>
  );
}

function PlaylistCover({ icon, covers, large }: { icon?: string; covers: string[]; large?: boolean }) {
  const className = large ? 'collection-cover' : 'card-art';
  if (covers.length >= 4) {
    return (
      <span className={`${className} cover-mosaic`}>
        {covers.map((src, i) => <Artwork key={`${src}-${i}`} src={src} fill rounded="sm" sizes="120px" />)}
      </span>
    );
  }
  if (covers.length > 0) {
    return (
      <span className={className}>
        <Artwork src={covers[0]} fill rounded="md" sizes="240px" />
      </span>
    );
  }
  return <span className={`${className} cover-icon`}>{icon || '♫'}</span>;
}
