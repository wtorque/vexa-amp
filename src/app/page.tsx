'use client';
import { useEffect } from 'react';
import { ListMusic, SlidersHorizontal, X } from 'lucide-react';
import { usePlayerStore } from '@/store/playerStore';
import { Sidebar } from '@/components/layout/Sidebar';
import { HomeView } from '@/components/views/HomeView';
import { SearchPanel } from '@/components/player/SearchPanel';
import { LibraryView } from '@/components/views/LibraryView';
import { PlaylistsView } from '@/components/views/PlaylistsView';
import { HistoryView } from '@/components/views/HistoryView';
import { Amplifier } from '@/components/amplifier/Amplifier';
import { QueuePanel } from '@/components/player/QueuePanel';
import { PlayerBar } from '@/components/player/PlayerBar';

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
