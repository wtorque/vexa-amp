'use client';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { usePlayerStore } from '@/store/playerStore';

const noopSubscribe = () => () => {};

export function useIsClient() {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  icon?: ReactNode;
  width?: number;
  children: ReactNode;
}

// Portaled to <body> so no ancestor's transform/backdrop-filter can trap
// `position: fixed`. Escape is handled here (and marked defaultPrevented) so
// the global shortcut handler doesn't also close a side panel.
export function Dialog({ open, onClose, title, description, icon, width = 420, children }: DialogProps) {
  const isClient = useIsClient();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const focusTarget = panelRef.current?.querySelector<HTMLElement>('[autofocus], input, button');
    focusTarget?.focus();
    return () => previouslyFocused?.focus?.();
  }, [open]);

  if (!isClient) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="dialog-backdrop"
          onMouseDown={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
        >
          <motion.div
            ref={panelRef}
            className="dialog"
            style={{ width: `min(100%, ${width}px)` }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="dialog-title"
            onMouseDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return;
              event.preventDefault();
              onClose();
            }}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.99 }}
            transition={{ type: 'spring', stiffness: 460, damping: 36 }}
          >
            <header className="dialog-header">
              {icon && <span className="dialog-icon">{icon}</span>}
              <div className="dialog-heading">
                <h2 id="dialog-title">{title}</h2>
                {description && <p>{description}</p>}
              </div>
              <button className="icon-btn" onClick={onClose} aria-label="Close dialog">
                <X size={16} />
              </button>
            </header>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

const PLAYLIST_ICONS = ['♫', '🌿', '🌙', '☕', '🎧', '✨', '🌊', '📚'];

interface CreatePlaylistDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (id: string) => void;
}

export function CreatePlaylistDialog({ open, onClose, onCreated }: CreatePlaylistDialogProps) {
  const createPlaylist = usePlayerStore((s) => s.createPlaylist);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState(PLAYLIST_ICONS[0]);

  const close = () => {
    setName('');
    setIcon(PLAYLIST_ICONS[0]);
    onClose();
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    const id = createPlaylist(name.trim(), icon);
    close();
    onCreated?.(id);
  };

  return (
    <Dialog open={open} onClose={close} title="New playlist" description="Give your next listening session a name.">
      <form className="dialog-form" onSubmit={submit}>
        <div className="icon-picker" role="radiogroup" aria-label="Playlist icon">
          {PLAYLIST_ICONS.map((item) => (
            <button
              type="button"
              key={item}
              role="radio"
              aria-checked={icon === item}
              className={icon === item ? 'is-active' : ''}
              onClick={() => setIcon(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <input
          className="input"
          placeholder="Playlist name"
          aria-label="Playlist name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoFocus
          maxLength={60}
        />
        <div className="dialog-actions">
          <button type="button" className="btn btn-quiet" onClick={close}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={!name.trim()}>Create</button>
        </div>
      </form>
    </Dialog>
  );
}
