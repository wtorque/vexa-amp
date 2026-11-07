'use client';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Keyboard, X } from 'lucide-react';
import { usePlayerStore } from '@/store/playerStore';
import { SHORTCUT_GROUPS } from '@/hooks/usePlayerShortcuts';

const noopSubscribe = () => () => {};

export function ShortcutsOverlay() {
  // Portal target only exists in the browser; false during SSR/hydration.
  const isClient = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const open = usePlayerStore((s) => s.showShortcuts);
  const setOpen = usePlayerStore((s) => s.setShowShortcuts);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => previouslyFocused?.focus?.();
  }, [open]);

  if (!isClient) return null;

  // Portaled to <body>: the player dock's backdrop-filter would otherwise
  // become the containing block for `position: fixed` and trap the overlay.
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="shortcuts-backdrop"
          onClick={() => setOpen(false)}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
        >
          <motion.div
            className="shortcuts-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="shortcuts-title"
            onClick={(event) => event.stopPropagation()}
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          >
            <header className="shortcuts-header">
              <span className="shortcuts-icon"><Keyboard size={16} /></span>
              <h2 id="shortcuts-title">Keyboard shortcuts</h2>
              <button
                ref={closeRef}
                className="icon-btn shortcuts-close"
                onClick={() => setOpen(false)}
                aria-label="Close keyboard shortcuts"
              >
                <X size={16} />
              </button>
            </header>
            <div className="shortcuts-grid">
              {SHORTCUT_GROUPS.map((group) => (
                <section key={group.title}>
                  <h3>{group.title}</h3>
                  <ul>
                    {group.items.map((item) => (
                      <li key={item.label}>
                        <span>{item.label}</span>
                        <span className="shortcuts-keys">
                          {item.keys.map((key) => <kbd key={key}>{key}</kbd>)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
