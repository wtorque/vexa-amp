'use client';
import { useState, useCallback, useEffect, useRef } from 'react';
import { AlertCircle, Search, X } from 'lucide-react';
import { usePlayerStore, Track } from '@/store/playerStore';
import { searchTracks } from '@/lib/api';
import { Spinner } from '@/components/ui/Spinner';
import { TrackList } from '@/components/ui/TrackList';

const SUGGESTIONS = ['Lofi', 'Acoustic', 'Jazz', 'Piano', 'Indie', 'Bollywood', 'Classical', 'Ambient'];

export function SearchPanel() {
  const searchQuery = usePlayerStore((s) => s.searchQuery);
  const setSearchQuery = usePlayerStore((s) => s.setSearchQuery);
  const searchResults = usePlayerStore((s) => s.searchResults);
  const setSearchResults = usePlayerStore((s) => s.setSearchResults);
  const history = usePlayerStore((s) => s.history);
  const recentSearchTracks = usePlayerStore((s) => s.recentSearchTracks);
  const addRecentSearchTracks = usePlayerStore((s) => s.addRecentSearchTracks);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const playTrack = usePlayerStore((s) => s.playTrack);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const recentTracks = [currentTrack, ...history.map(({ track }) => track), ...recentSearchTracks]
    .filter((track): track is Track => track !== null)
    .filter((track, index, tracks) => tracks.findIndex((item) => item.id === track.id) === index)
    .slice(0, 12);

  const handleSearch = useCallback(async (q: string) => {
    const thisRequestId = ++requestIdRef.current;
    setSearchQuery(q);
    if (q.trim().length < 2) {
      setSearchResults([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await searchTracks(q.trim());
      if (thisRequestId !== requestIdRef.current) return; // a newer search superseded this one
      const results = data.results || [];
      setSearchResults(results);
      addRecentSearchTracks(results);
    } catch {
      if (thisRequestId !== requestIdRef.current) return;
      setError('Search failed. Make sure the API server is running on port 3001.');
      setSearchResults([]);
    } finally {
      if (thisRequestId === requestIdRef.current) setLoading(false);
    }
  }, [addRecentSearchTracks, setSearchQuery, setSearchResults]);

  // A query set from elsewhere (e.g. tapping an artist on Home) runs on arrival.
  useEffect(() => {
    const { searchQuery: q, searchResults: existing } = usePlayerStore.getState();
    const kickoff = q.trim().length >= 2 && existing.length === 0
      ? setTimeout(() => void handleSearch(q), 0)
      : null;
    return () => {
      if (kickoff) clearTimeout(kickoff);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      requestIdRef.current += 1;
    };
  }, [handleSearch]);

  const handleInput = (q: string) => {
    setSearchQuery(q);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    requestIdRef.current += 1;
    if (q.trim().length < 2) {
      setSearchResults([]);
      setLoading(false);
      setError(null);
      return;
    }
    debounceRef.current = setTimeout(() => handleSearch(q), 400);
  };

  const runNow = (q: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    void handleSearch(q);
  };

  const showingResults = searchQuery.trim().length >= 2;

  return (
    <div className="page">
      <header className="page-head">
        <h1 className="page-title">Search</h1>
        <div className="search-field">
          <Search size={18} className="search-field-icon" />
          <input
            ref={inputRef}
            type="text"
            placeholder="What do you want to listen to?"
            value={searchQuery}
            onChange={(e) => handleInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') runNow(searchQuery);
              if (e.key === 'Escape' && searchQuery) {
                e.preventDefault();
                handleInput('');
              }
            }}
            className="input input-lg"
            aria-label="Search music"
            data-search-input
            autoFocus
          />
          {loading ? (
            <span className="search-field-end"><Spinner size={16} /></span>
          ) : searchQuery ? (
            <button
              className="icon-btn icon-btn-sm search-field-end"
              onClick={() => { handleInput(''); inputRef.current?.focus(); }}
              aria-label="Clear search"
            >
              <X size={15} />
            </button>
          ) : null}
        </div>
        {!showingResults && (
          <div className="chips" aria-label="Suggested searches">
            {SUGGESTIONS.map((s) => (
              <button key={s} className="chip" onClick={() => runNow(s)}>{s}</button>
            ))}
          </div>
        )}
      </header>

      {error && (
        <div className="notice notice-error" role="alert">
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      {showingResults ? (
        <section className="section">
          {!loading && !error && searchResults.length === 0 ? (
            <div className="empty-state">
              <Search size={22} />
              <strong>No results for “{searchQuery}”</strong>
              <p>Check the spelling or try a different song or artist.</p>
            </div>
          ) : (
            <>
              {searchResults.length > 0 && <div className="section-head"><h2>Songs</h2></div>}
              <TrackList tracks={searchResults} onPlay={(track) => playTrack(track)} />
            </>
          )}
        </section>
      ) : recentTracks.length > 0 ? (
        <section className="section">
          <div className="section-head">
            <h2>{currentTrack || history.length > 0 ? 'Recently played' : 'Recently searched'}</h2>
          </div>
          <TrackList tracks={recentTracks} onPlay={(track) => playTrack(track)} showHeader={false} />
        </section>
      ) : (
        <div className="empty-state">
          <Search size={22} />
          <strong>Start listening</strong>
          <p>Search for any song, artist, or album — or pick a mood above.</p>
        </div>
      )}
    </div>
  );
}
