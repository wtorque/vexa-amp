'use client';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RotateCcw } from 'lucide-react';
import { usePlayerStore, type CompressorSettings, type LimiterSettings, type BassSettings } from '@/store/playerStore';
import { EQBand } from './EQBand';
import { Slider } from '@/components/ui/Slider';

const EQ_FREQS = ['31', '62', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'];

// "nD audio" has no real technical standard — it's shorthand people use for
// how fast/pronounced the rotating-pan effect feels. We implement it as one
// continuous intensity knob and just label points along it the familiar way.
const SPATIAL_LEVELS: { label: string; intensity: number; mode?: 'wtorque' }[] = [
  { label: '8D', intensity: 0.12 },
  { label: '16D', intensity: 0.28 },
  { label: '32D', intensity: 0.48 },
  { label: '64D', intensity: 0.72 },
  { label: '100D', intensity: 1 },
  { label: 'wtorque', intensity: 1, mode: 'wtorque' },
];

const DEFAULT_THRESHOLD = -18;

type Section = 'eq' | 'dynamics' | 'enhance';
const SECTIONS: { id: Section; label: string }[] = [
  { id: 'eq', label: 'Equalizer' },
  { id: 'dynamics', label: 'Dynamics' },
  { id: 'enhance', label: 'Enhance' },
];

const sign = (v: number) => (v > 0 ? '+' : '');

export function Amplifier() {
  const {
    settings, updateEq, setPreamp, setBass, setClarity, setStereoWidth, setCompressor,
    setLimiter, setEnhanced, setQuality, setSpatial, applyPreset, resetSettings,
    activePresetId, presets, fetchPresets,
  } = usePlayerStore();

  const [section, setSection] = useState<Section>('eq');

  useEffect(() => {
    fetchPresets();
  }, [fetchPresets]);

  const compressorFields: { label: string; key: keyof CompressorSettings; min: number; max: number; step: number; unit: string }[] = [
    { label: 'Threshold', key: 'threshold', min: -40, max: 0, step: 0.5, unit: ' dB' },
    { label: 'Ratio', key: 'ratio', min: 1, max: 20, step: 0.5, unit: ':1' },
    { label: 'Attack', key: 'attack', min: 1, max: 100, step: 1, unit: ' ms' },
    { label: 'Release', key: 'release', min: 10, max: 1000, step: 10, unit: ' ms' },
  ];
  const limiterFields: { label: string; key: keyof LimiterSettings; min: number; max: number; step: number; unit: string }[] = [
    { label: 'Ceiling', key: 'ceiling', min: -12, max: 0, step: 0.1, unit: ' dBTP' },
    { label: 'Release', key: 'release', min: 10, max: 500, step: 5, unit: ' ms' },
  ];
  const bassFields: { label: string; key: keyof BassSettings; min: number; max: number; step: number; format: (v: number) => string }[] = [
    { label: 'Amount', key: 'amount', min: 0, max: 1, step: 0.01, format: (v) => `${Math.round(v * 100)}%` },
    { label: 'Frequency', key: 'frequency', min: 40, max: 200, step: 5, format: (v) => `${v} Hz` },
    { label: 'Width', key: 'width', min: 0.3, max: 2, step: 0.1, format: (v) => v.toFixed(1) },
  ];

  const currentLoudness = settings.compressor.threshold + 4;

  return (
    <div className="studio">
      <div className="studio-top">
        <div className="segmented" role="radiogroup" aria-label="Processing">
          {([['original', 'Original'], ['enhanced', 'Enhanced']] as const).map(([mode, label]) => {
            const on = (mode === 'enhanced') === settings.enhanced;
            return (
              <button
                key={mode}
                role="radio"
                aria-checked={on}
                className={on ? 'is-active' : ''}
                onClick={() => setEnhanced(mode === 'enhanced')}
              >
                {label}
              </button>
            );
          })}
        </div>
        <button className="link-btn" onClick={resetSettings} title="Reset all settings">
          <RotateCcw size={13} /> Reset
        </button>
      </div>

      {presets.length > 0 && (
        <div className="studio-block">
          <h3 className="studio-label">Presets</h3>
          <div className="chips chips-wrap">
            {presets.map((preset) => (
              <button
                key={preset.id}
                className={`chip${activePresetId === preset.id ? ' is-active' : ''}`}
                onClick={() => applyPreset(preset)}
                aria-pressed={activePresetId === preset.id}
              >
                {preset.icon && <span aria-hidden>{preset.icon}</span>}
                {preset.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="tabs" role="tablist">
        {SECTIONS.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={section === tab.id}
            className={`tab${section === tab.id ? ' is-active' : ''}`}
            onClick={() => setSection(tab.id)}
          >
            {tab.label}
            {section === tab.id && (
              <motion.span layoutId="studio-tab" className="tab-indicator" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />
            )}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={section}
          className="studio-panel"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.14 }}
        >
          {section === 'eq' && (
            <>
              <Slider
                label="Preamp"
                valueLabel={`${sign(settings.preamp)}${settings.preamp.toFixed(1)} dB`}
                min={-12} max={12} step={0.5} origin={0}
                value={settings.preamp}
                onChange={setPreamp}
              />
              <div className="eq">
                <div className="eq-scale" aria-hidden><span>+12</span><span>0</span><span>−12</span></div>
                {EQ_FREQS.map((freq, i) => (
                  <EQBand key={freq} freq={freq} value={settings.eq[i] || 0} onChange={(v) => updateEq(i, v)} />
                ))}
              </div>
              <p className="hint">Drag a band to boost or cut. Double-click to reset it.</p>
            </>
          )}

          {section === 'dynamics' && (
            <>
              <div className="studio-group">
                <h3 className="studio-label">Compressor</h3>
                {compressorFields.map(({ label, key, min, max, step, unit }) => (
                  <Slider
                    key={key}
                    label={label}
                    valueLabel={`${settings.compressor[key]}${unit}`}
                    min={min} max={max} step={step}
                    value={settings.compressor[key]}
                    onChange={(v) => setCompressor({ [key]: v })}
                  />
                ))}
              </div>
              <div className="studio-group">
                <h3 className="studio-label">Limiter</h3>
                {limiterFields.map(({ label, key, min, max, step, unit }) => (
                  <Slider
                    key={key}
                    label={label}
                    valueLabel={`${settings.limiter[key]}${unit}`}
                    min={min} max={max} step={step}
                    value={settings.limiter[key]}
                    onChange={(v) => setLimiter({ [key]: v })}
                  />
                ))}
              </div>
              <div className="studio-group">
                <h3 className="studio-label">Loudness target</h3>
                <div className="chips chips-wrap">
                  {[-16, -14, -12, -10].map((lufs) => (
                    <button
                      key={lufs}
                      className={`chip${currentLoudness === lufs ? ' is-active' : ''}`}
                      onClick={() => setCompressor({ threshold: lufs - 4 })}
                    >
                      {lufs} LUFS
                    </button>
                  ))}
                  <button
                    className={`chip${settings.compressor.threshold === DEFAULT_THRESHOLD ? ' is-active' : ''}`}
                    onClick={() => setCompressor({ threshold: DEFAULT_THRESHOLD })}
                  >
                    Default
                  </button>
                </div>
              </div>
            </>
          )}

          {section === 'enhance' && (
            <>
              <div className="studio-group">
                <h3 className="studio-label">Bass</h3>
                {bassFields.map(({ label, key, min, max, step, format }) => (
                  <Slider
                    key={key}
                    label={label}
                    valueLabel={format(settings.bass[key])}
                    min={min} max={max} step={step}
                    value={settings.bass[key]}
                    onChange={(v) => setBass({ [key]: v })}
                  />
                ))}
              </div>

              <div className="studio-group">
                <h3 className="studio-label">Tone & space</h3>
                <Slider
                  label="Clarity"
                  valueLabel={`${Math.round(settings.clarity * 100)}%`}
                  min={0} max={1} step={0.01}
                  value={settings.clarity}
                  onChange={setClarity}
                />
                <Slider
                  label="Stereo width"
                  valueLabel={`${settings.stereoWidth}%`}
                  min={0} max={150} step={1} origin={100}
                  value={settings.stereoWidth}
                  onChange={setStereoWidth}
                  marks={['Mono', 'Normal', 'Wide']}
                />
              </div>

              <div className="studio-group">
                <h3 className="studio-label">Spatial audio</h3>
                <div className="chips chips-wrap">
                  <button
                    className={`chip${!settings.spatial.enabled ? ' is-active' : ''}`}
                    onClick={() => setSpatial({ enabled: false })}
                  >
                    Off
                  </button>
                  {SPATIAL_LEVELS.map(({ label, intensity, mode }) => {
                    const active = settings.spatial.enabled
                      && settings.spatial.mode === mode
                      && Math.abs(settings.spatial.intensity - intensity) < 0.001;
                    return (
                      <button
                        key={label}
                        className={`chip${active ? ' is-active' : ''}`}
                        onClick={() => setSpatial({ enabled: true, intensity, mode })}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                {settings.spatial.enabled && (
                  <Slider
                    label="Intensity"
                    valueLabel={`${Math.round(settings.spatial.intensity * 100)}%`}
                    min={0} max={1} step={0.01}
                    value={settings.spatial.intensity}
                    onChange={(v) => setSpatial({ intensity: v, mode: undefined })}
                  />
                )}
                <p className="hint">Best with headphones. Moves the mix around your head — higher levels move faster.</p>
              </div>

              <div className="studio-group">
                <h3 className="studio-label">Stream quality</h3>
                <div className="segmented segmented-full" role="radiogroup" aria-label="Stream quality">
                  {([['high', 'High · Opus 320k'], ['lossless', 'Lossless · FLAC']] as const).map(([id, label]) => (
                    <button
                      key={id}
                      role="radio"
                      aria-checked={settings.quality === id}
                      className={settings.quality === id ? 'is-active' : ''}
                      onClick={() => setQuality(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {settings.quality === 'lossless' && (
                  <p className="hint">Avoids a second lossy encode. Larger stream; it can only keep what the source already has.</p>
                )}
              </div>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
