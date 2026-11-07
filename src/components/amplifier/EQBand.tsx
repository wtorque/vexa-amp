'use client';
import type { CSSProperties } from 'react';

interface EQBandProps {
  freq: string;
  value: number;
  onChange: (v: number) => void;
}

const RANGE = 12;

export function EQBand({ freq, value, onChange }: EQBandProps) {
  // Position of the thumb from the top (0%) to bottom (100%), and the filled
  // section between the 0 dB centre line and the thumb.
  const thumbPct = ((RANGE - value) / (RANGE * 2)) * 100;
  const style = {
    '--thumb': `${thumbPct}%`,
    '--fill-top': `${Math.min(50, thumbPct)}%`,
    '--fill-bottom': `${100 - Math.max(50, thumbPct)}%`,
  } as CSSProperties;
  const active = Math.abs(value) > 0.25;

  return (
    <div className={`eq-band${active ? ' is-active' : ''}`} style={style}>
      <span className="eq-value">{value > 0 ? '+' : ''}{value.toFixed(1)}</span>
      <div className="eq-track">
        <span className="eq-rail" />
        <span className="eq-center" />
        <span className="eq-fill" />
        <span className="eq-thumb" />
        <input
          type="range"
          min={-RANGE}
          max={RANGE}
          step={0.5}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          onDoubleClick={() => onChange(0)}
          aria-label={`${freq} Hz band`}
          aria-valuetext={`${value.toFixed(1)} dB`}
          title="Double-click to reset"
        />
      </div>
      <span className="eq-freq">{freq}</span>
    </div>
  );
}
