'use client';

import { useEffect, useRef } from 'react';
import { Choice, Colours, degrees, percent, Slider, Tool } from './controls';
import Icon from './Icon';
import type { Studio } from './useStudio';
import { bringToFront, duplicateEl, getTransform, isFree, removeEl, resetEl, setCrop, setStyle, setTransform } from '@/lib/edit';
import { cropFor, MARK, markOf, photoAt } from '@/lib/scene';
import { MARK_KEYS, MARKS, STICKER_COLORS, STICKERS } from '@/lib/stickers';
import { FONT_KEYS, FONTS, loadFaces } from '@/lib/text';
import type { Align, Crop, MarkKey, PickableEl } from '@/lib/types';

/** Stands in for emptied words, so the box stays open while they are retyped. It draws as nothing. */
const BLANK = '\u200b';

interface Props {
  s: Studio;
  /** Counts up when a double tap asks for the words to be edited. */
  editText: number;
  onReplace: (slot: number) => void;
}

/** The controls for whatever is selected. It takes the sheet's place until Done. */
export default function PickedPanel({ s, editText, onReplace }: Props) {
  const { doc, scene, selection: sel, change, settle } = s;
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!editText) return;
    field.current?.focus();
    field.current?.select();
  }, [editText]);

  useEffect(() => {
    // The font buttons show their own faces.
    void loadFaces(FONT_KEYS);
  }, []);

  if (!sel) return null;
  const el = scene.els.find((e) => e.id === sel.id && e.kind !== 'decor') as PickableEl | undefined;
  if (!el) return null;

  const t = getTransform(doc, sel.id);
  const free = isFree(sel.id);
  const mark = sel.id === MARK ? markOf(doc) : null;
  const done = () => s.select(null);
  const tilt = (
    <Slider label="Tilt" min={-Math.PI / 2} max={Math.PI / 2} value={Math.max(-Math.PI / 2, Math.min(Math.PI / 2, el.rot))} show={degrees} onDone={settle}
      onChange={(v) => change((d) => setTransform(d, sel.id, { rot: getTransform(d, sel.id).rot + v - el.rot }), 'tilt')} />
  );
  const size = (
    <Slider label="Size" min={0.4} max={2.5} value={Math.min(2.5, t.scale)} show={percent} onDone={settle}
      onChange={(scale) => change((d) => setTransform(d, sel.id, { scale }), 'size')} />
  );
  const front = <Tool icon="front" label="To front" onClick={() => change((d) => bringToFront(d, scene, sel.id))} />;
  const remove = <Tool icon="trash" label="Remove" danger onClick={() => { change((d) => removeEl(d, sel.id)); done(); }} />;
  const copy = free && (
    <Tool icon="copy" label="Copy" onClick={() => {
      const made = duplicateEl(doc, sel.id);
      if (!made) return;
      change(() => made.doc);
      s.select({ id: made.id, mode: 'frame' });
    }} />
  );
  const back = !free && <Tool icon="reset" label="Put back" onClick={() => change((d) => resetEl(d, sel.id))} />;

  if (el.kind === 'print') {
    const slot = sel.slot;
    const id = slot !== undefined ? photoAt(doc, slot) : null;
    const photo = id ? s.photos.get(id) : undefined;
    const canMove = doc.format !== 'strip';
    if (slot !== undefined && photo) {
      const crop = cropFor(doc, slot, photo);
      const set = (c: Partial<Crop>, tag?: string) => change((d) => setCrop(d, slot, photo, c), tag);
      return (
        <Panel title={`Photo ${slot + 1}`} onDone={done}>
          {canMove && (
            <Choice label="Dragging moves" value={sel.mode} onChange={(mode) => s.select({ ...sel, mode })}
              options={[{ key: 'photo', label: 'Move photo in frame' }, { key: 'frame', label: 'Move whole print' }]} />
          )}
          {sel.mode === 'photo' ? (
            <>
              <Slider label="Zoom" min={1} max={4} value={crop.zoom} show={(v) => `${v.toFixed(1)}×`} onDone={settle} onChange={(zoom) => set({ zoom }, 'zoom')} />
              <div className="row">
                <Tool icon="photos" label="Replace" onClick={() => onReplace(slot)} />
                <Tool icon="turn" label="Turn" onClick={() => set({ turn: ((crop.turn + 1) % 4) as Crop['turn'] })} />
                <Tool icon="reset" label="Re-centre" onClick={() => set({ ox: 0, oy: 0, zoom: 1, turn: 0 })} />
              </div>
            </>
          ) : (
            <>
              {size}
              {tilt}
              <div className="row">{front}{back}</div>
            </>
          )}
        </Panel>
      );
    }
    return (
      <Panel title="Print" onDone={done}>
        {size}
        {tilt}
        <div className="row">{front}{back}{remove}</div>
      </Panel>
    );
  }

  if (el.kind === 'sticker') {
    return (
      <Panel title={STICKERS[el.sticker].label} onDone={done}>
        {mark && (
          <Choice<MarkKey> label="Booth mark" value={mark} onChange={(signature) => change((d) => ({ ...d, signature }))}
            options={MARK_KEYS.map((key) => ({ key, label: MARKS[key].label }))} />
        )}
        {size}
        {tilt}
        {STICKERS[el.sticker].color && (
          <Colours label="Sticker colour" value={el.color} colours={STICKER_COLORS.map((hex, i) => ({ hex, name: ['Curtain red', 'Rose', 'Lamp amber', 'Booth green', 'Airmail blue', 'Ink', 'Paper white'][i] }))}
            onChange={(color) => change((d) => setStyle(d, sel.id, { color }), 'colour')} />
        )}
        <div className="row">{front}{copy}{back}{remove}</div>
      </Panel>
    );
  }

  const words = el.role && el.role !== 'date' ? el.role : null;
  const setText = (text: string) =>
    change((d) => (words ? { ...d, words: { ...d.words, [words]: text } } : setStyle(d, sel.id, { text })), 'typing');
  return (
    <Panel title="Words" onDone={done}>
      {el.role === 'date' ? (
        <label className="field">
          <span>Date</span>
          <input type="date" value={doc.date} onChange={(e) => e.target.value && change((d) => ({ ...d, date: e.target.value }))} />
        </label>
      ) : (
        <textarea ref={field} className="words" rows={2} maxLength={160} aria-label="Words" value={el.text.replace(BLANK, '')} onChange={(e) => setText(e.target.value.trim() ? e.target.value : BLANK)} onBlur={settle} />
      )}
      <div className="chips" role="group" aria-label="Lettering">
        {FONT_KEYS.map((f) => (
          <button key={f} type="button" className="chip chip-font" aria-pressed={el.font === f} style={{ font: FONTS[f].css(f === 'letter' ? 14 : f === 'sign' ? 14 : 18) }} onClick={() => change((d) => setStyle(d, sel.id, { font: f }))}>
            {FONTS[f].label}
          </button>
        ))}
      </div>
      <Colours label="Colour" value={el.color}
        colours={[{ hex: scene.ink, name: 'Ink' }, { hex: scene.accent, name: 'Accent' }, { hex: '#fbf8f1', name: 'Paper white' }, { hex: '#8e1f2b', name: 'Curtain red' }, { hex: '#e9ae3f', name: 'Lamp amber' }, { hex: '#17463f', name: 'Booth green' }].filter((c, i, all) => all.findIndex((x) => x.hex === c.hex) === i)}
        onChange={(color) => change((d) => setStyle(d, sel.id, { color }), 'colour')} />
      {size}
      {tilt}
      <div className="row">
        <Choice<Align> label="Line up" value={el.align} onChange={(align) => change((d) => setStyle(d, sel.id, { align }))}
          options={[{ key: 'left', label: <Icon name="left" size={18} />, name: 'Left' }, { key: 'center', label: <Icon name="center" size={18} />, name: 'Centre' }, { key: 'right', label: <Icon name="right" size={18} />, name: 'Right' }]} />
        <Tool icon="backdrop" label="Label" pressed={el.plate} onClick={() => change((d) => setStyle(d, sel.id, { plate: !el.plate }))} />
        {front}{copy}{back}{remove}
      </div>
    </Panel>
  );
}

function Panel({ title, onDone, children }: { title: string; onDone: () => void; children: React.ReactNode }) {
  return (
    <>
      <div className="sheet-head">
        <h2>{title}</h2>
        <button type="button" className="btn btn-small" onClick={onDone}>Done</button>
      </div>
      <div className="picked">{children}</div>
    </>
  );
}
