'use client';

import { useSyncExternalStore } from 'react';
import Image from 'next/image';
import { Heart, Pause, Play, Search, Shuffle } from 'lucide-react';
import { usePlayerStore, type Track } from '@/store/playerStore';
import { Artwork } from '@/components/ui/Artwork';

const CURATED_TRACKS: Track[] = [
  {
    id: 'dQw4w9WgXcQ',
    title: 'Never Gonna Give You Up',
    artist: 'Rick Astley',
    duration: 213,
    thumbnail: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=500&h=500&fit=crop',
    sourceUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    sourceType: 'youtube',
  },
  {
    id: 'jfKfPfyJRdk',
    title: 'Lofi Hip Hop Radio - Beats to Relax/Study to',
    artist: 'Lofi Girl',
    duration: 3600,
    thumbnail: 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=500&h=500&fit=crop',
    sourceUrl: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    sourceType: 'youtube',
  },
  {
    id: 'kJQP7kiw5Fk',
    title: 'Despacito',
    artist: 'Luis Fonsi ft. Daddy Yankee',
    duration: 282,
    thumbnail: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=500&h=500&fit=crop',
    sourceUrl: 'https://www.youtube.com/watch?v=kJQP7kiw5Fk',
    sourceType: 'youtube',
  },
  {
    id: '9bZkp7q19f0',
    title: 'Gangnam Style',
    artist: 'PSY',
    duration: 252,
    thumbnail: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=500&h=500&fit=crop',
    sourceUrl: 'https://www.youtube.com/watch?v=9bZkp7q19f0',
    sourceType: 'youtube',
  },
];

const MIXES = [
  { title: 'Daily Mix', description: 'The Weeknd, Joji, Drake and more', track: CURATED_TRACKS[0] },
  { title: 'Slow Mornings', description: 'Soft beats to ease into the day', track: CURATED_TRACKS[1] },
  { title: 'Focus Flow', description: 'Steady rhythms for deep work', track: CURATED_TRACKS[2] },
  { title: 'Late Night', description: 'Quiet tracks for after hours', track: CURATED_TRACKS[3] },
];

const ARTISTS = [
  { name: 'The Weeknd', image: 'photo-1500648767791-00dcc994a43e' },
  { name: 'Drake', image: 'photo-1506794778202-cad84cf45f1d' },
  { name: 'Arijit Singh', image: 'photo-1507003211169-0a1dd7228f2d' },
  { name: 'Joji', image: 'photo-1507591064344-4c6ce005b128' },
  { name: 'Norah Jones', image: 'photo-1494790108377-be9c29b29330' },
  { name: 'Lofi Girl', image: 'photo-1438761681033-6461ffad8d80' },
];

function greetingFor(hour: number): string {
  if (hour < 5) return 'Up late?';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

// Re-checks once a minute so the greeting rolls over without a reload. The
// server snapshot is neutral because the server can't know the listener's
// local time — this avoids a hydration mismatch.
function subscribeToClock(onChange: () => void) {
  const id = window.setInterval(onChange, 60_000);
  return () => window.clearInterval(id);
}

function useClockText(format: (date: Date) => string, fallback: string): string {
  return useSyncExternalStore(subscribeToClock, () => format(new Date()), () => fallback);
}

const formatDate = (date: Date) =>
  date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

function uniqueTracks(tracks: Track[]): Track[] {
  const seen = new Set<string>();
  return tracks.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
}

export function HomeView() {
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playList = usePlayerStore((s) => s.playList);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const playing = usePlayerStore((s) => s.playing);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const setActiveTab = usePlayerStore((s) => s.setActiveTab);
  const setSearchQuery = usePlayerStore((s) => s.setSearchQuery);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const favorites = usePlayerStore((s) => s.favorites);
  const history = usePlayerStore((s) => s.history);
  const recentSearchTracks = usePlayerStore((s) => s.recentSearchTracks);
  const addToFavorites = usePlayerStore((s) => s.addToFavorites);
  const removeFromFavorites = usePlayerStore((s) => s.removeFromFavorites);

  const greeting = useClockText((d) => greetingFor(d.getHours()), 'Welcome back');
  const today = useClockText(formatDate, ' ');

  const featured = currentTrack ?? CURATED_TRACKS[0];
  const featuredIsCurrent = currentTrack?.id === featured.id;
  const featuredIsPlaying = featuredIsCurrent && playing;
  const featuredIsFav = favorites.some((f) => f.id === featured.id);

  const recent = uniqueTracks([
    ...history.map((h) => h.track),
    ...favorites,
    ...recentSearchTracks,
  ]).filter((t) => t.id !== currentTrack?.id).slice(0, 6);

  const personal = uniqueTracks([...favorites, ...history.map((h) => h.track)]);
  const mixes = [
    ...personal.slice(0, 2).map((track) => ({
      title: track.title,
      description: `Because you like ${track.artist}`,
      track,
    })),
    ...MIXES,
  ].filter((m, i, all) => all.findIndex((x) => x.track.id === m.track.id) === i).slice(0, 4);

  const startShuffle = () => {
    const pool = uniqueTracks([...favorites, ...history.map((h) => h.track), ...CURATED_TRACKS]);
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    playList(pool, 0);
    if (!shuffle) toggleShuffle();
  };

  const searchArtist = (artist: string) => {
    setSearchQuery(artist);
    setActiveTab('search');
  };

  return (
    <div className="page home">
      <header className="home-header">
        <div>
          <p className="eyebrow">{today}</p>
          <h1 className="page-title">{greeting}</h1>
        </div>
        <button className="search-pill" onClick={() => setActiveTab('search')}>
          <Search size={16} />
          <span>Search songs, artists…</span>
          <kbd>/</kbd>
        </button>
      </header>

      <section className="spotlight" aria-label={featuredIsCurrent ? 'Now playing' : 'Featured'}>
        {featured.thumbnail && (
          <div className="spotlight-bg" aria-hidden>
            <Image src={featured.thumbnail} alt="" fill sizes="60vw" loading="eager" />
          </div>
        )}
        <Artwork src={featured.thumbnail} fill rounded="lg" className="spotlight-art" sizes="200px" eager />
        <div className="spotlight-body">
          <span className="eyebrow">{featuredIsCurrent ? (playing ? 'Now playing' : 'Paused') : 'Featured for you'}</span>
          <h2>{featured.title}</h2>
          <p>{featured.artist}</p>
          <div className="spotlight-actions">
            <button
              className="btn btn-primary"
              onClick={() => (featuredIsCurrent ? togglePlay() : playTrack(featured))}
            >
              {featuredIsPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
              {featuredIsPlaying ? 'Pause' : featuredIsCurrent ? 'Resume' : 'Play'}
            </button>
            <button className="btn btn-secondary" onClick={startShuffle}>
              <Shuffle size={16} />
              Shuffle mix
            </button>
            <button
              className={`icon-btn spotlight-like${featuredIsFav ? ' is-active' : ''}`}
              onClick={() => (featuredIsFav ? removeFromFavorites(featured.id) : addToFavorites(featured))}
              aria-label={featuredIsFav ? 'Remove from liked songs' : 'Add to liked songs'}
              aria-pressed={featuredIsFav}
            >
              <Heart size={18} fill={featuredIsFav ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>
      </section>

      {recent.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>Jump back in</h2>
            <button className="link-btn" onClick={() => setActiveTab('history')}>History</button>
          </div>
          <div className="tile-grid">
            {recent.map((track) => (
              <button key={track.id} className="tile" onClick={() => playTrack(track)}>
                <Artwork src={track.thumbnail} size={52} />
                <span className="tile-text">
                  <strong>{track.title}</strong>
                  <small>{track.artist}</small>
                </span>
                <span className="tile-play" aria-hidden><Play size={14} fill="currentColor" /></span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="section" id="made-for-you">
        <div className="section-head">
          <h2>Made for you</h2>
          <button className="link-btn" onClick={() => setActiveTab('search')}>Find more</button>
        </div>
        <div className="card-grid">
          {mixes.map(({ title, description, track }, index) => {
            const isPlaying = currentTrack?.id === track.id && playing;
            return (
              <button
                className={`card${isPlaying ? ' is-playing' : ''}`}
                key={title}
                onClick={() => (currentTrack?.id === track.id ? togglePlay() : playTrack(track))}
                aria-label={`${isPlaying ? 'Pause' : 'Play'} ${title}`}
              >
                <span className="card-art">
                  <Artwork src={track.thumbnail} fill rounded="md" sizes="(max-width: 700px) 45vw, 220px" eager={index === 0} />
                  <span className="card-play" aria-hidden>
                    {isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                  </span>
                </span>
                <strong>{title}</strong>
                <small>{description}</small>
              </button>
            );
          })}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Artists to explore</h2>
        </div>
        <div className="artist-grid">
          {ARTISTS.map((artist) => (
            <button key={artist.name} className="artist" onClick={() => searchArtist(artist.name)}>
              <Artwork
                src={`https://images.unsplash.com/${artist.image}?w=240&h=240&fit=crop&crop=faces`}
                fill
                rounded="full"
                sizes="120px"
              />
              <span>{artist.name}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
