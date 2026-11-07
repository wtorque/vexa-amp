'use client';
import { useRef, useCallback, useState, type CSSProperties } from 'react';

interface Props {
  position: number;   // ms
  duration: number;   // ms
  onSeek: (ms: number) => void;
  disabled?: boolean;
}

export function WaveformSeekbar({ position, duration, onSeek, disabled }: Props) {
  const barRef = useRef<HTMLDivElement>(null);
  // While dragging, the bar follows the pointer locally and only seeks on
  // release — each seek restarts the server-side encode, so seeking on every
  // mousemove would spawn a burst of ffmpeg processes.
  const [dragMs, setDragMs] = useState<number | null>(null);
  const [hoverPct, setHoverPct] = useState<number | null>(null);

  const msFromClientX = useCallback((clientX: number) => {
    const bar = barRef.current;
    if (!bar || duration <= 0) return 0;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Math.floor(ratio * duration);
  }, [duration]);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (disabled || duration <= 0) return;
    e.preventDefault();
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    let latest = msFromClientX(e.clientX);
    setDragMs(latest);

    const onMove = (ev: PointerEvent) => {
      latest = msFromClientX(ev.clientX);
      setDragMs(latest);
    };
    const onUp = () => {
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
      setDragMs(null);
      onSeek(latest);
    };
    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onUp);
  }, [disabled, duration, msFromClientX, onSeek]);

  const shown = dragMs ?? position;
  const progress = duration > 0 ? Math.min(1, shown / duration) : 0;
  const style = {
    '--progress': `${progress * 100}%`,
    '--hover': hoverPct === null ? '0%' : `${hoverPct}%`,
  } as CSSProperties;

  return (
    <div
      className={`seekbar${dragMs !== null ? ' is-dragging' : ''}${disabled ? ' is-disabled' : ''}`}
      style={style}
      onPointerDown={handlePointerDown}
      onPointerMove={(e) => {
        const bar = barRef.current;
        if (!bar) return;
        const rect = bar.getBoundingClientRect();
        setHoverPct(Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)));
      }}
      onPointerLeave={() => setHoverPct(null)}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label="Seek"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration / 1000)}
      aria-valuenow={Math.round(shown / 1000)}
      aria-valuetext={`${formatTime(shown)} of ${formatTime(duration)}`}
      aria-disabled={disabled}
    >
      <div ref={barRef} className="seekbar-track">
        <div className="seekbar-hover" />
        <div className="seekbar-fill" />
        <div className="seekbar-thumb" />
      </div>
    </div>
  );
}

export function formatTime(ms: number): string {
  if (!ms || !isFinite(ms)) return '0:00';
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}:${String(m % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}
