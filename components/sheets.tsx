'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Choice, Colours, percent, signed, Slider, Tool } from './controls';
import Icon from './Icon';
import SceneCanvas from './SceneCanvas';
import { CanvasCopy } from './Stage';
import type { Studio } from './useStudio';
import { BACKGROUNDS, BACKGROUND_SETS } from '@/lib/backgrounds';
import { ctx2d, longDate } from '@/lib/canvas';
import { addSticker, addText, hasEdits, resetTemplate } from '@/lib/edit';
import { tick } from '@/lib/feedback';
import { FILM_KEYS, FILMS, grade, lookFor } from '@/lib/films';
import { FORMAT_KEYS, FORMATS, LAYOUTS, MAX_PHOTOS } from '@/lib/formats';
import { applyMood, dropColours, matchPhotos, MOODS, photoPalette, surprise } from '@/lib/moods';
import { duplicateDoc, movePhoto, removeDoc, removePhoto, shufflePhotos, withTemplate } from '@/lib/project';
import { backgroundOf } from '@/lib/scene';
import { drawSticker, STICKER_SETS, STICKERS } from '@/lib/stickers';
import { slotsFor, TEMPLATE_KEYS, TEMPLATES } from '@/lib/templates';
import { loadFaces } from '@/lib/text';
import type { BackgroundChoice, Doc, FontKey, FormatKey, LayoutKey, Look, Photo, Role, StickerKey } from '@/lib/types';

export type SheetKey = 'layout' | 'photos' | 'film' | 'backdrop' | 'text' | 'stickers' | 'effects';

interface SheetProps {
  s: Studio;
}

function photosOf(s: Studio): Photo[] {
  return s.doc.order.flatMap((id) => s.photos.get(id) ?? []);
}

/** Brings the pressed item of a row into view when the row first opens. */
function useShowPressed() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = ref.current;
    const on = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (row && on) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  }, []);
  return ref;
}

/* ---------- Layout ---------- */

type LayoutTab = 'templates' | 'moods' | 'size';

export function LayoutSheet({ s }: SheetProps) {
  const [tab, setTab] = useState<LayoutTab>('templates');
  return (
    <>
      <div className="sheet-head">
        <Choice label="Layout" value={tab} onChange={setTab} options={[{ key: 'templates', label: 'Templates' }, { key: 'moods', label: 'Moods' }, { key: 'size', label: 'Size' }]} />
        <div className="sheet-tools">
          <Tool icon="dice" label="Surprise me" onClick={() => { tick(); s.select(null); s.change((d) => surprise(d)); }} />
        </div>
      </div>
      {tab === 'templates' && <Templates s={s} />}
      {tab === 'moods' && <Moods s={s} />}
      {tab === 'size' && <Sizes s={s} />}
    </>
  );
}

function Templates({ s }: SheetProps) {
  const { doc, photos } = s;
  const row = useShowPressed();
  // Each card shows the template as it would arrive: the person's photos and words, none of their moves.
  const docs = useMemo(
    () => TEMPLATE_KEYS.map((key) => ({ key, doc: { ...withTemplate(doc, key), texts: [], stickers: [], edits: {}, signature: false } as Doc })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [doc.order, doc.crops, doc.look, doc.lookPicked, doc.background, doc.paper, doc.words, doc.date, doc.dateOn, doc.format],
  );
  const strip = doc.format === 'strip';
  return (
    <>
      {strip && (
        <Choice
          label="Poses on the strip" value={doc.strip} onChange={(v: LayoutKey) => s.change((d) => ({ ...d, strip: v }))}
          options={(Object.keys(LAYOUTS) as LayoutKey[]).map((key) => ({ key, label: LAYOUTS[key].label }))}
        />
      )}
      <div className="cards" ref={row}>
        {docs.map(({ key, doc: d }) => (
          <button
            key={key} type="button" className="card" aria-pressed={!strip && doc.template === key}
            onClick={() => { tick(); s.select(null); s.change((x) => withTemplate(x, key)); }}
          >
            <SceneCanvas doc={d} photos={photos} width={92} quality="tiny" />
            <span>{TEMPLATES[key].label}</span>
          </button>
        ))}
      </div>
      {!strip && hasEdits(doc) && (
        <button type="button" className="link" onClick={() => { s.select(null); s.change(resetTemplate); }}>
          Put everything back where the template had it
        </button>
      )}
    </>
  );
}

function Moods({ s }: SheetProps) {
  const { doc } = s;
  return (
    <div className="cards">
      <button type="button" className="card" onClick={() => { tick(); s.change((d) => matchPhotos(d, photosOf(s))); }}>
        <Palette photos={photosOf(s)} />
        <span>Match my photos</span>
      </button>
      {MOODS.map((m) => {
        const on = doc.look.film === m.film && doc.background?.key === m.background && doc.paper === m.paper;
        return (
          <button key={m.key} type="button" className="card" aria-pressed={on} onClick={() => { tick(); s.change((d) => applyMood(d, m)); }}>
            <SceneCanvas doc={{ ...applyMood(doc, m), stickers: [], texts: [] }} photos={s.photos} width={92} quality="tiny" />
            <span>{m.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function Palette({ photos }: { photos: Photo[] }) {
  const colours = useMemo(() => (photos.length ? photoPalette(photos) : []), [photos]);
  return (
    <i className="palette" aria-hidden="true">
      {colours.map((c, i) => <b key={i} style={{ background: c }} />)}
    </i>
  );
}

function Sizes({ s }: SheetProps) {
  const { doc, project } = s;
  const n = project.docs.length;
  return (
    <>
      <div className="sizes" role="group" aria-label="Size">
        {FORMAT_KEYS.map((key: FormatKey) => {
          const f = FORMATS[key];
          return (
            <button key={key} type="button" className="size" aria-pressed={doc.format === key} onClick={() => { tick(); s.select(null); s.change((d) => ({ ...d, format: key })); }}>
              <i style={{ aspectRatio: `${f.w} / ${f.h}` }} />
              <span>{f.label}</span>
              <small>{f.ratio}</small>
            </button>
          );
        })}
      </div>
      <div className="row">
        <Tool icon="copy" label="Duplicate this one" onClick={() => s.changeProject(duplicateDoc)} disabled={n >= 6} />
        {n > 1 && <Tool icon="trash" label={`Delete version ${project.active + 1}`} danger onClick={() => s.changeProject((p) => removeDoc(p, p.active))} />}
      </div>
      <p className="note">Duplicate to try another version of the same memory. You can save them all together at the end.</p>
    </>
  );
}

/* ---------- Photos ---------- */

export function PhotosSheet({ s, onAdd, onCamera }: SheetProps & { onAdd: () => void; onCamera: () => void }) {
  const { doc } = s;
  const n = doc.order.length;
  const shown = doc.format === 'strip' ? LAYOUTS[doc.strip].cols * LAYOUTS[doc.strip].rows : slotsFor(doc.template, n);
  const strip = useRef<HTMLUListElement>(null);
  const [drag, setDrag] = useState<{ from: number; to: number; x: number; y: number } | null>(null);
  const hold = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const start = useRef<{ x: number; y: number } | null>(null);

  // Once a photo is lifted, stop the row from scrolling under the finger.
  useEffect(() => {
    const el = strip.current;
    if (!el || !drag) return;
    const stop = (e: TouchEvent) => e.preventDefault();
    el.addEventListener('touchmove', stop, { passive: false });
    return () => el.removeEventListener('touchmove', stop);
  }, [drag]);

  const placeAt = (x: number, y: number, from: number) => {
    const items = [...(strip.current?.querySelectorAll<HTMLElement>('[data-i]') ?? [])];
    let best = from;
    let dist = Infinity;
    items.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      const d = Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y);
      if (d < dist) {
        dist = d;
        best = i;
      }
    });
    return best;
  };
  const drop = () => {
    clearTimeout(hold.current);
    start.current = null;
    if (drag && drag.from !== drag.to) s.change((d) => movePhoto(d, drag.from, drag.to));
    setDrag(null);
  };

  return (
    <>
      <div className="sheet-head">
        <h2>{n} of {MAX_PHOTOS} photos</h2>
        <div className="sheet-tools">
          <Tool icon="shuffle" label="Shuffle" disabled={n < 2} onClick={() => { tick(); s.select(null); s.change((d) => shufflePhotos(d)); }} />
          <Tool icon="camera" label="Camera" onClick={onCamera} disabled={n >= MAX_PHOTOS} />
        </div>
      </div>
      <ul className="tray" ref={strip}>
        {doc.order.map((id, i) => {
          const p = s.photos.get(id);
          if (!p) return null;
          const cls = ['frame', drag?.from === i ? 'is-lifted' : '', drag && drag.to === i && drag.from !== i ? 'is-target' : '', i >= shown ? 'is-spare' : ''].join(' ');
          return (
            <li key={`${id}-${i}`} data-i={i} className={cls} style={drag?.from === i ? { transform: `translate(${drag.x}px, ${drag.y}px) scale(1.08)` } : undefined}>
              <button
                type="button" className="frame-photo"
                aria-label={`Photo ${i + 1}${i >= shown ? ', spare' : ''}. Left and right arrow keys change its place.`}
                onPointerDown={(e) => {
                  if (e.button > 0) return;
                  const el = e.currentTarget;
                  const { pointerId, clientX, clientY } = e;
                  start.current = { x: clientX, y: clientY };
                  const lift = () => {
                    el.setPointerCapture(pointerId);
                    tick(14);
                    setDrag({ from: i, to: i, x: 0, y: 0 });
                  };
                  hold.current = setTimeout(lift, e.pointerType === 'mouse' ? 120 : 300);
                }}
                onPointerMove={(e) => {
                  const at = start.current;
                  if (!at) return;
                  const x = e.clientX - at.x;
                  const y = e.clientY - at.y;
                  if (!drag) {
                    // Moving before the hold is up means a scroll, not a drag.
                    if (Math.hypot(x, y) > 8 && e.pointerType !== 'mouse') clearTimeout(hold.current);
                    return;
                  }
                  setDrag({ ...drag, x, y, to: placeAt(e.clientX, e.clientY, drag.from) });
                }}
                onPointerUp={drop}
                onPointerCancel={() => { clearTimeout(hold.current); setDrag(null); }}
                onContextMenu={(e) => e.preventDefault()}
                onKeyDown={(e) => {
                  const to = e.key === 'ArrowLeft' ? i - 1 : e.key === 'ArrowRight' ? i + 1 : -1;
                  if (to < 0 || to >= n) return;
                  e.preventDefault();
                  s.change((d) => movePhoto(d, i, to));
                  requestAnimationFrame(() => strip.current?.querySelectorAll<HTMLElement>('.frame-photo')[to]?.focus());
                }}
              >
                <CanvasCopy source={p.tiny} />
              </button>
              {i >= shown && <small>Spare</small>}
              {n > 1 && !drag && (
                <button type="button" className="frame-remove" aria-label={`Remove photo ${i + 1}`} onClick={() => { s.select(null); s.change((d) => removePhoto(d, i)); }}>
                  <Icon name="close" size={14} />
                </button>
              )}
            </li>
          );
        })}
        {n < MAX_PHOTOS && (
          <li className="frame">
            <button type="button" className="frame-add" onClick={onAdd}>
              <Icon name="plus" />
              Add
            </button>
          </li>
        )}
      </ul>
      <p className="note">{n > shown ? `This layout shows ${shown}. The rest wait here as spares.` : n > 1 ? 'Hold a photo and drag to change the order.' : 'Add more photos to fill every frame. Until then, this one repeats.'}</p>
    </>
  );
}

/* ---------- Film ---------- */

function FilmSwatch({ photo, look }: { photo: Photo; look: Look }) {
  const c = useMemo(() => grade(photo.tiny, photo.tiny.width / 1.6, photo.tiny.height / 1.6, look), [photo, look]);
  return <CanvasCopy source={c} />;
}

export function FilmSheet({ s }: SheetProps) {
  const { doc } = s;
  const first = photosOf(s)[0];
  const looks = useMemo(() => FILM_KEYS.map((key) => ({ key, look: lookFor(key) })), []);
  const row = useShowPressed();
  return (
    <>
      <div className="cards" ref={row}>
        {looks.map(({ key, look }) => (
          <button key={key} type="button" className="card card-film" aria-pressed={doc.look.film === key} onClick={() => { tick(); s.change((d) => ({ ...d, look, lookPicked: true })); }}>
            {first && <FilmSwatch photo={first} look={look} />}
            <span>{FILMS[key].label}</span>
          </button>
        ))}
      </div>
      {doc.look.film !== 'none' && (
        <Slider label="Strength" min={0} max={1} value={doc.look.amount} show={percent} onDone={s.settle} onChange={(amount) => s.change((d) => ({ ...d, look: { ...d.look, amount }, lookPicked: true }), 'amount')} />
      )}
    </>
  );
}

/* ---------- Effects ---------- */

const EFFECTS: { key: 'brightness' | 'contrast' | 'warmth' | 'fade' | 'grain' | 'vignette' | 'leak' | 'wear'; label: string; both?: boolean }[] = [
  { key: 'brightness', label: 'Brightness', both: true },
  { key: 'contrast', label: 'Contrast', both: true },
  { key: 'warmth', label: 'Warmth', both: true },
  { key: 'fade', label: 'Fade' },
  { key: 'grain', label: 'Grain' },
  { key: 'vignette', label: 'Dark corners' },
  { key: 'leak', label: 'Light leak' },
  { key: 'wear', label: 'Dust, scratches' },
];

export function EffectsSheet({ s }: SheetProps) {
  const { look } = s.doc;
  return (
    <>
      <div className="sheet-head">
        <h2>Fine-tune the film</h2>
        <div className="sheet-tools">
          <Tool icon="reset" label="Reset" onClick={() => s.change((d) => ({ ...d, look: { ...lookFor(d.look.film), amount: d.look.amount } }))} />
        </div>
      </div>
      <div className="sliders">
        {EFFECTS.map((e) => (
          <Slider
            key={e.key} label={e.label} min={e.both ? -1 : 0} max={1} value={look[e.key]} show={e.both ? signed : percent} onDone={s.settle}
            onChange={(v) => s.change((d) => ({ ...d, look: { ...d.look, [e.key]: v }, lookPicked: true }), e.key)}
          />
        ))}
      </div>
    </>
  );
}

/* ---------- Background ---------- */

function BackgroundSwatch({ name }: { name: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = 112;
    c.height = 112;
    const x = ctx2d(c);
    x.scale(112 / 420, 112 / 420);
    BACKGROUNDS[name].draw(x, 420, 420);
  }, [name]);
  return <canvas ref={ref} aria-hidden="true" />;
}

const PAPERS = [
  { name: 'Ivory paper', hex: '#efe9dc' },
  { name: 'White paper', hex: '#fbf8f1' },
  { name: 'Black paper', hex: '#161514' },
  { name: 'Rose paper', hex: '#e7bfc0' },
  { name: 'Butter paper', hex: '#ebd28a' },
  { name: 'Booth green paper', hex: '#1f4d46' },
];

export function BackdropSheet({ s }: SheetProps) {
  const { doc } = s;
  const list = photosOf(s);
  const palette = useMemo(
    () => (list.length ? photoPalette(list) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [doc.order, s.photos],
  );
  const now = backgroundOf(doc);
  const pick = (b: BackgroundChoice, tag?: string) => s.change((d) => ({ ...d, background: b, edits: dropColours(d) }), tag);
  const strip = doc.format === 'strip';

  return (
    <div className="stack">
      <section>
        <h2>Print paper</h2>
        <Colours label="Print paper" value={doc.paper ?? undefined} colours={PAPERS} onChange={(paper) => s.change((d) => ({ ...d, paper }), 'paper')} />
      </section>
      {strip ? (
        <p className="note">A print strip is only paper. Choose another size to put a background behind it.</p>
      ) : (
        <>
          <section>
            <h2>Colours from your photos</h2>
            <Colours label="Background colour" value={now.hex} colours={palette.map((hex, i) => ({ hex, name: `Colour ${i + 1} from your photos` }))} onChange={(hex) => pick({ key: 'colour', hex }, 'bg')} />
          </section>
          {BACKGROUND_SETS.map((set) => (
            <section key={set.label}>
              <h2>{set.label}</h2>
              <div className="swatches">
                {set.keys.map((key) => (
                  <button key={key} type="button" className="swatch" aria-label={BACKGROUNDS[key].label} title={BACKGROUNDS[key].label} aria-pressed={now.key === key} onClick={() => pick({ key })}>
                    <BackgroundSwatch name={key} />
                  </button>
                ))}
              </div>
            </section>
          ))}
          <section>
            <h2>A photo, blurred</h2>
            <div className="swatches">
              {list.map((p, i) => (
                <button key={`${p.id}-${i}`} type="button" className="swatch" aria-label={`Photo ${i + 1} as the background`} aria-pressed={now.key === 'photo' && now.photoId === p.id} onClick={() => pick({ key: 'photo', photoId: p.id })}>
                  <CanvasCopy source={p.tiny} />
                </button>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

/* ---------- Text ---------- */

const ROLE_LABEL: Record<Role, string> = { title: 'Title', note: 'Note', place: 'Place', names: 'Names' };

const ADDITIONS: { label: string; text: (date: string) => string; font: FontKey; size: number; plate?: boolean }[] = [
  { label: 'Caption', text: () => 'Your words here', font: 'hand', size: 92 },
  { label: 'Letter', text: () => 'I would do it all again', font: 'letter', size: 56 },
  { label: 'Names', text: () => 'You & me', font: 'script', size: 130 },
  { label: 'Place', text: () => 'The usual place', font: 'type', size: 44, plate: true },
  { label: 'Quote', text: () => '“Stay a little longer.”', font: 'editorial', size: 84 },
  { label: 'Date stamp', text: (d) => longDate(d) || 'Today', font: 'type', size: 40 },
  { label: 'Anniversary', text: (d) => `Since ${longDate(d).split(' ').pop() || 'always'}`, font: 'marquee', size: 84 },
];

export function TextSheet({ s }: SheetProps) {
  const { doc, scene } = s;
  const strip = doc.format === 'strip';
  const defaults = strip ? { title: '' } : TEMPLATES[doc.template].words;
  const roles = Object.keys(defaults) as Role[];
  return (
    <>
      <div className="chips" role="group" aria-label="Add words">
        {ADDITIONS.map((a) => (
          <button
            key={a.label} type="button" className="chip"
            onClick={() => {
              tick();
              const onPaper = strip ? '#1b1a17' : scene.ink;
              const made = addText(doc, { text: a.text(doc.date), font: a.font, size: a.size, color: a.plate ? '#1b1a17' : onPaper, align: 'center', plate: a.plate ?? false, x: 0.5, y: strip ? 0.5 : 0.2, rot: 0, scale: 1 });
              s.change(() => made.doc);
              s.select({ id: made.id, mode: 'frame' });
            }}
          >
            <Icon name="plus" size={16} />
            {a.label}
          </button>
        ))}
      </div>
      <div className="fields">
        {roles.map((r) => (
          <label key={r} className="field">
            <span>{strip ? 'Caption' : ROLE_LABEL[r]}</span>
            <input
              type="text" maxLength={60} autoComplete="off" value={doc.words[r] ?? defaults[r] ?? ''} placeholder={r === 'names' ? 'Ada & Leo' : 'Leave empty to hide'}
              onChange={(e) => s.change((d) => ({ ...d, words: { ...d.words, [r]: e.target.value } }), `word-${r}`)} onBlur={s.settle}
            />
          </label>
        ))}
        <label className="field">
          <span>Date</span>
          <input type="date" value={doc.date} disabled={!doc.dateOn} onChange={(e) => s.change((d) => ({ ...d, date: e.target.value }))} />
        </label>
        <label className="check">
          <input type="checkbox" checked={doc.dateOn} onChange={(e) => s.change((d) => ({ ...d, dateOn: e.target.checked }))} />
          Show the date
        </label>
      </div>
    </>
  );
}

/* ---------- Stickers ---------- */

function StickerArt({ name }: { name: StickerKey }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const draw = () => {
      const c = ref.current;
      if (!c) return;
      const def = STICKERS[name];
      c.width = 128;
      c.height = 128;
      const x = ctx2d(c);
      x.translate(64, 64);
      const k = Math.min(104 / def.w, 104 / def.h);
      x.scale(k, k);
      drawSticker(x, name, undefined, k);
    };
    draw();
    void loadFaces(['hand', 'type']).then((more) => more && draw());
  }, [name]);
  return <canvas ref={ref} aria-hidden="true" />;
}

export function StickerSheet({ s }: SheetProps) {
  const place = (key: StickerKey) => {
    tick(12);
    // Spread new stickers out, so a second one never lands exactly on the first.
    const n = s.doc.stickers.length;
    const made = addSticker(s.doc, { sticker: key, x: 0.5 + Math.sin(n * 2.4) * 0.22, y: 0.45 + Math.cos(n * 2.4) * 0.16, rot: Math.sin(n * 5.1) * 0.16, scale: 1.25 });
    s.change(() => made.doc);
    s.select({ id: made.id, mode: 'frame' });
  };
  return (
    <div className="stack">
      {STICKER_SETS.map((set) => (
        <section key={set.label}>
          <h2>{set.label}</h2>
          <div className="stickers">
            {set.keys.map((key) => (
              <button key={key} type="button" className="sticker" aria-label={`Add ${STICKERS[key].label}`} title={STICKERS[key].label} onClick={() => place(key)}>
                <StickerArt name={key} />
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
