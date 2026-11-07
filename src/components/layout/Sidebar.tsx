'use client';

import { useEffect, useState } from 'react';
import {
  AudioLines,
  Heart,
  History,
  Home,
  Keyboard,
  Library,
  Monitor,
  Moon,
  Plus,
  Search,
  SlidersHorizontal,
  Sun,
  type LucideIcon,
} from 'lucide-react';
import { usePlayerStore, type AppTab, type ThemePreference } from '@/store/playerStore';
import { getHealth } from '@/lib/api';
import { CreatePlaylistDialog } from '@/components/ui/Dialog';

const NAV_ITEMS: { label: string; icon: LucideIcon; tab: AppTab }[] = [
  { label: 'Home', icon: Home, tab: 'home' },
  { label: 'Search', icon: Search, tab: 'search' },
  { label: 'Liked songs', icon: Heart, tab: 'library' },
  { label: 'Playlists', icon: Library, tab: 'playlists' },
  { label: 'History', icon: History, tab: 'history' },
];

const THEME_CYCLE: Record<ThemePreference, { next: ThemePreference; icon: LucideIcon; label: string }> = {
  system: { next: 'light', icon: Monitor, label: 'Theme: system' },
  light: { next: 'dark', icon: Sun, label: 'Theme: light' },
  dark: { next: 'system', icon: Moon, label: 'Theme: dark' },
};

export function Sidebar() {
  const activeTab = usePlayerStore((s) => s.activeTab);
  const setActiveTab = usePlayerStore((s) => s.setActiveTab);
  const favorites = usePlayerStore((s) => s.favorites);
  const playlists = usePlayerStore((s) => s.playlists);
  const openPlaylistId = usePlayerStore((s) => s.openPlaylistId);
  const openPlaylist = usePlayerStore((s) => s.openPlaylist);
  const showAmplifier = usePlayerStore((s) => s.showAmplifier);
  const setShowAmplifier = usePlayerStore((s) => s.setShowAmplifier);
  const enhanced = usePlayerStore((s) => s.settings.enhanced);
  const setEnhanced = usePlayerStore((s) => s.setEnhanced);
  const setShowShortcuts = usePlayerStore((s) => s.setShowShortcuts);
  const theme = usePlayerStore((s) => s.theme);
  const setTheme = usePlayerStore((s) => s.setTheme);

  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let mounted = true;
    const checkStatus = async () => {
      try {
        await getHealth();
        if (mounted) setApiOnline(true);
      } catch {
        if (mounted) setApiOnline(false);
      }
    };
    checkStatus();
    const interval = setInterval(checkStatus, 15000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  const goTo = (tab: AppTab) => {
    if (tab === 'playlists') openPlaylist(null);
    setActiveTab(tab);
  };

  const themeInfo = THEME_CYCLE[theme] ?? THEME_CYCLE.system;
  const ThemeIcon = themeInfo.icon;
  const status = apiOnline === true ? 'online' : apiOnline === false ? 'offline' : 'connecting';

  return (
    <aside className="sidebar surface">
      <div className="brand">
        <span className="brand-mark"><AudioLines size={18} strokeWidth={2.2} /></span>
        <span className="brand-name">Vexa</span>
      </div>

      <nav className="nav" aria-label="Main navigation">
        {NAV_ITEMS.map(({ label, icon: Icon, tab }) => {
          const active = activeTab === tab && !(tab === 'playlists' && openPlaylistId);
          const count = tab === 'library' ? favorites.length : 0;
          return (
            <button
              key={tab}
              className={`nav-item${active ? ' is-active' : ''}`}
              onClick={() => goTo(tab)}
              aria-current={active ? 'page' : undefined}
              title={label}
            >
              <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
              <span className="nav-label">{label}</span>
              {count > 0 && <span className="nav-count">{count > 99 ? '99+' : count}</span>}
            </button>
          );
        })}
      </nav>

      <section className="sidebar-playlists" aria-label="Your playlists">
        <div className="sidebar-section-head">
          <span>Your playlists</span>
          <button className="icon-btn icon-btn-sm" onClick={() => setCreating(true)} aria-label="New playlist" title="New playlist">
            <Plus size={15} />
          </button>
        </div>
        <div className="sidebar-playlist-list">
          {playlists.length === 0 ? (
            <button className="sidebar-empty" onClick={() => setCreating(true)}>
              Create your first playlist
            </button>
          ) : (
            playlists.map((p) => (
              <button
                key={p.id}
                className={`playlist-link${openPlaylistId === p.id && activeTab === 'playlists' ? ' is-active' : ''}`}
                onClick={() => openPlaylist(p.id)}
                title={p.name}
              >
                <span className="playlist-link-icon">{p.icon || '♫'}</span>
                <span className="playlist-link-name">{p.name}</span>
                <span className="playlist-link-count">{p.tracks.length}</span>
              </button>
            ))
          )}
        </div>
      </section>

      <div className="sidebar-footer">
        <button
          className={`studio-btn${showAmplifier ? ' is-active' : ''}`}
          onClick={() => setShowAmplifier(!showAmplifier)}
          aria-pressed={showAmplifier}
          title="Audio studio (A)"
        >
          <SlidersHorizontal size={16} />
          <span>Audio studio</span>
        </button>

        <button
          className="switch-row"
          role="switch"
          aria-checked={enhanced}
          onClick={() => setEnhanced(!enhanced)}
          title="Audio enhancement (E)"
        >
          <span>Enhance</span>
          <span className={`switch${enhanced ? ' is-on' : ''}`} aria-hidden><i /></span>
        </button>

        <div className="sidebar-utils">
          <span className={`engine-status is-${status}`} title={`Music engine ${status}`}>
            <i />
            <span>{status === 'online' ? 'Engine online' : status === 'offline' ? 'Engine offline' : 'Connecting…'}</span>
          </span>
          <button className="icon-btn icon-btn-sm" onClick={() => setTheme(themeInfo.next)} aria-label={themeInfo.label} title={themeInfo.label}>
            <ThemeIcon size={15} />
          </button>
          <button className="icon-btn icon-btn-sm" onClick={() => setShowShortcuts(true)} aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)">
            <Keyboard size={15} />
          </button>
        </div>
      </div>

      <CreatePlaylistDialog open={creating} onClose={() => setCreating(false)} onCreated={(id) => openPlaylist(id)} />
    </aside>
  );
}
