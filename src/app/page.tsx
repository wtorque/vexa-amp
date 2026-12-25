'use client';
import { useEffect } from 'react';
import dynamic from 'next/dynamic';
import { ListMusic, SlidersHorizontal, X } from 'lucide-react';
import { usePlayerStore } from '@/store/playerStore';
import { Sidebar } from '@/components/layout/Sidebar';
import { HomeView } from '@/components/views/HomeView';
import { PlayerBar } from '@/components/player/PlayerBar';

// Off the initial bundle: only fetched when their tab / drawer is opened.
const SearchPanel = dynamic(() => import('@/components/player/SearchPanel').then((m) => m.SearchPanel));
const LibraryView = dynamic(() => import('@/components/views/LibraryView').then((m) => m.LibraryView));
const PlaylistsView = dynamic(() => import('@/components/views/PlaylistsView').then((m) => m.PlaylistsView));
const HistoryView = dynamic(() => import('@/components/views/HistoryView').then((m) => m.HistoryView));
const Amplifier = dynamic(() => import('@/components/amplifier/Amplifier').then((m) => m.Amplifier));
const QueuePanel = dynamic(() => import('@/components/player/QueuePanel').then((m) => m.QueuePanel));

// Mirrors the persisted theme preference onto <html data-theme>. "system"
// removes the attribute so the prefers-color-scheme media query decides.
function useThemeSync() {
  const theme = usePlayerStore((s) => s.theme);
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = theme;
  }, [theme]);
}

export default function Home() {
  const activeTab = usePlayerStore((s) => s.activeTab);
  const showAmplifier = usePlayerStore((s) => s.showAmplifier);
  const showQueue = usePlayerStore((s) => s.showQueue);
  const setShowAmplifier = usePlayerStore((s) => s.setShowAmplifier);
  const setShowQueue = usePlayerStore((s) => s.setShowQueue);
  useThemeSync();

  const drawer = showAmplifier ? 'studio' : showQueue ? 'queue' : null;

  return (
    <div className={`app${drawer ? ' has-drawer' : ''}`}>
      <Sidebar />

      <main className="main surface" id="main">
        <div className="main-scroll" key={activeTab}>
          {activeTab === 'home' && <HomeView />}
          {activeTab === 'search' && <SearchPanel />}
          {activeTab === 'library' && <LibraryView />}
          {activeTab === 'playlists' && <PlaylistsView />}
          {activeTab === 'history' && <HistoryView />}
        </div>
      </main>

      {drawer && (
        <aside className="drawer surface" aria-label={drawer === 'studio' ? 'Audio studio' : 'Play queue'}>
          <header className="drawer-header">
            <span className="drawer-title">
              {drawer === 'studio' ? <SlidersHorizontal size={16} /> : <ListMusic size={16} />}
              {drawer === 'studio' ? 'Audio studio' : 'Queue'}
            </span>
            <button
              className="icon-btn"
              onClick={() => (drawer === 'studio' ? setShowAmplifier(false) : setShowQueue(false))}
              aria-label="Close panel"
              title="Close (Esc)"
            >
              <X size={16} />
            </button>
          </header>
          <div className="drawer-body">
            {drawer === 'studio' ? <Amplifier /> : <QueuePanel />}
          </div>
        </aside>
      )}

      <footer className="player surface">
        <PlayerBar />
      </footer>
    </div>
  );
}
