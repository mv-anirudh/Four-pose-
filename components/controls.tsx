'use client';

import type { ReactNode } from 'react';
import Icon, { type IconName } from './Icon';

/* The few controls every sheet is built from. */

export function Slider({ label, value, min, max, step = 0.01, show, onChange, onDone }: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** The value in words, for the screen and for screen readers. */
  show: (v: number) => string;
  onChange: (v: number) => void;
  onDone: () => void;
}) {
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <label className="slider">
      <span>{label}</span>
      <input
        type="range" min={min} max={max} step={step} value={value} aria-valuetext={show(value)}
        style={{ '--fill': `${fill}%` } as React.CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))} onPointerUp={onDone} onKeyUp={onDone} onBlur={onDone}
      />
      <output>{show(value)}</output>
    </label>
  );
}

export const percent = (v: number) => `${Math.round(v * 100)}%`;
export const signed = (v: number) => (v > 0.005 ? '+' : '') + Math.round(v * 100);
export const degrees = (v: number) => `${Math.round((v * 180) / Math.PI)}°`;

export function Tool({ icon, label, onClick, pressed, disabled, danger }: { icon: IconName; label: string; onClick: () => void; pressed?: boolean; disabled?: boolean; danger?: boolean }) {
  return (
    <button type="button" className={danger ? 'tool is-danger' : 'tool'} onClick={onClick} aria-pressed={pressed} disabled={disabled}>
      <Icon name={icon} size={20} />
      {label}
    </button>
  );
}

export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { key: T; label: ReactNode; name?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.key} type="button" aria-pressed={o.key === value} aria-label={o.name} onClick={() => onChange(o.key)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Colours({ label, value, colours, onChange }: { label: string; value?: string; colours: { hex: string; name: string }[]; onChange: (hex: string) => void }) {
  return (
    <div className="colours" role="group" aria-label={label}>
      {colours.map((c) => (
        <button key={c.hex + c.name} type="button" className="colour" style={{ '--c': c.hex } as React.CSSProperties} aria-label={c.name} title={c.name} aria-pressed={c.hex === value} onClick={() => onChange(c.hex)} />
      ))}
      <label className="colour colour-any" title="Any colour">
        <input type="color" aria-label={`${label}: any colour`} value={/^#[0-9a-f]{6}$/i.test(value ?? '') ? value : '#8e1f2b'} onChange={(e) => onChange(e.target.value)} />
      </label>
    </div>
  );
}
