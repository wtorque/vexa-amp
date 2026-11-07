'use client';
import type { CSSProperties } from 'react';

interface SliderProps {
  label?: string;
  valueLabel?: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
  /** Value the filled part of the track grows from (defaults to `min`). */
  origin?: number;
  marks?: string[];
  className?: string;
  title?: string;
}

// Range input whose track shows a filled section, driven by two CSS custom
// properties so the styling stays in globals.css.
export function Slider({
  label, valueLabel, min, max, step = 1, value, onChange, origin = min, marks, className = '', title,
}: SliderProps) {
  const toPct = (v: number) => ((Math.min(max, Math.max(min, v)) - min) / (max - min)) * 100;
  const a = toPct(origin);
  const b = toPct(value);
  const style = { '--from': `${Math.min(a, b)}%`, '--to': `${Math.max(a, b)}%` } as CSSProperties;

  return (
    <div className={`field ${className}`.trim()}>
      {(label || valueLabel) && (
        <div className="field-head">
          {label && <span className="field-label">{label}</span>}
          {valueLabel && <span className="field-value">{valueLabel}</span>}
        </div>
      )}
      <input
        type="range"
        className="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-label={label ?? title}
        title={title}
        style={style}
      />
      {marks && (
        <div className="field-marks">
          {marks.map((mark) => <span key={mark}>{mark}</span>)}
        </div>
      )}
    </div>
  );
}

export function fillStyle(value: number, min: number, max: number): CSSProperties {
  const pct = ((Math.min(max, Math.max(min, value)) - min) / (max - min)) * 100;
  return { '--from': '0%', '--to': `${pct}%` } as CSSProperties;
}
