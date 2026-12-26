'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Studio } from './useStudio';
import { ctx2d } from '@/lib/canvas';
import { bringToFront, getTransform, panCrop, removeEl, setCrop, setTransform, snap, snapAngle, type Guide, type Selection, type Transform } from '@/lib/edit';
import { tick } from '@/lib/feedback';
import { lookFor } from '@/lib/films';
import { paintScene } from '@/lib/paint';
import { screenSource } from '@/lib/photos';
import { swapPhotos } from '@/lib/project';
import { MARK, cropFor, findSlot, hitTest, photoAt, sizeOf, slotAt } from '@/lib/scene';
import { loadFonts } from '@/lib/text';
import type { Crop, PhotoWindow, PickableEl, PrintEl } from '@/lib/types';

interface Props {
  s: Studio;
  /** Shows the photos as they were taken. */
  compare: boolean;
  /** Plays the print animation once when this changes. */
  printKey: number;
  onEditText: () => void;
}

const HOLD_MS = 380;
const SLOP = 7;
const DOUBLE_MS = 320;

interface Pt {
  x: number;
  y: number;
}

interface Gesture {
  kind: 'wait' | 'photo' | 'move' | 'pinch' | 'swap' | 'handle';
  start: Pt;
  pick: Selection | null;
  from: Transform;
  crop: Crop | null;
  win: PhotoWindow | null;
  el: PickableEl | null;
  span: number;
  angle: number;
  mid: Pt;
}

const WHAT: Record<PickableEl['kind'], string> = { print: 'Print', text: 'Words', sticker: 'Sticker' };

export default function Stage({ s, compare, printKey, onEditText }: Props) {
  const { doc, scene, photos, selection, select, change, settle } = s;
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [guides, setGuides] = useState<Guide[]>([]);
  const [lift, setLift] = useState<{ slot: number; x: number; y: number } | null>(null);
  const [fontsAt, setFontsAt] = useState(0);
  const pointers = useRef(new Map<number, Pt>());
  const gesture = useRef<Gesture | null>(null);
  const hold = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastTap = useRef({ at: 0, id: '' });
  const live = useRef({ doc, scene, selection });
  useEffect(() => {
    live.current = { doc, scene, selection };
  });

  // Fit the page inside whatever room the sheet leaves.
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const fit = () => {
      const { width, height } = el.getBoundingClientRect();
      const k = Math.min(width / scene.W, height / scene.H);
      setBox({ w: Math.max(1, Math.floor(scene.W * k)), h: Math.max(1, Math.floor(scene.H * k)) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [scene.W, scene.H]);

  const k = box.w / scene.W || 1;

  useEffect(() => {
    let gone = false;
    void loadFonts([scene]).then((more) => {
      if (more && !gone) setFontsAt((n) => n + 1);
    });
    return () => {
      gone = true;
    };
  }, [scene]);

  // While the sheet slides, the page changes size every frame. Stretch the last drawing until it settles.
  const drawn = useRef({ w: 0, H: 0 });
  useEffect(() => {
    const c = canvas.current;
    if (!c || box.w < 2) return;
    const paint = () => {
      const px = Math.min(1080, box.w * Math.min(2, devicePixelRatio || 1)) / scene.W;
      const w = Math.round(scene.W * px);
      const h = Math.round(scene.H * px);
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
      const look = compare ? lookFor('none') : doc.look;
      const x = ctx2d(c);
      x.clearRect(0, 0, w, h);
      paintScene(x, scene, doc, look, screenSource(photos, look, 'preview'), px, { lifted: lift?.slot ?? null });
      drawn.current = { w: box.w, H: scene.H };
    };
    if (drawn.current.w && drawn.current.w !== box.w && drawn.current.H === scene.H) {
      const t = setTimeout(paint, 90);
      return () => clearTimeout(t);
    }
    const id = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(id);
    // `lift` moves with the finger; only the lifted slot changes the drawing.
  }, [box, scene, doc, photos, compare, lift?.slot, fontsAt, printKey]);

  const toScene = useCallback(
    (e: { clientX: number; clientY: number }): Pt => {
      const r = canvas.current?.getBoundingClientRect();
      return r && r.width ? { x: ((e.clientX - r.left) / r.width) * scene.W, y: ((e.clientY - r.top) / r.height) * scene.H } : { x: 0, y: 0 };
    },
    [scene.W, scene.H],
  );

  /** What a touch at this point would pick up. */
  const pickAt = (p: Pt): { pick: Selection; el: PickableEl; win: PhotoWindow | null } | null => {
    const now = live.current;
    const hit = hitTest(now.scene, p.x, p.y, 20 / k);
    if (!hit) return null;
    if (hit.window) {
      const same = now.selection?.id === hit.el.id && now.selection.slot === hit.window.slot;
      return { pick: { id: hit.el.id, slot: hit.window.slot, mode: same ? (now.selection?.mode ?? 'photo') : 'photo' }, el: hit.el, win: hit.window };
    }
    // The strip on its own is the whole page, so there is nothing to move it against.
    if (hit.el.id === 'strip' && now.doc.format === 'strip') return null;
    return { pick: { id: hit.el.id, mode: 'frame' }, el: hit.el, win: null };
  };

  const begin = (kind: Gesture['kind'], start: Pt, pick: Selection | null): Gesture => {
    const now = live.current;
    const el = (pick && (now.scene.els.find((e) => e.id === pick.id && e.kind !== 'decor') as PickableEl | undefined)) || null;
    const slot = pick?.slot;
    const win = slot !== undefined ? (findSlot(now.scene, slot)?.window ?? null) : null;
    const id = slot !== undefined ? photoAt(now.doc, slot) : null;
    const photo = id ? photos.get(id) : undefined;
    return {
      kind, start, pick, el, win,
      from: pick ? getTransform(now.doc, pick.id) : { x: 0, y: 0, rot: 0, scale: 1 },
      crop: slot !== undefined && photo ? cropFor(now.doc, slot, photo) : null,
      span: 1, angle: 0, mid: start,
    };
  };

  const photoOf = (slot: number) => {
    const id = photoAt(live.current.doc, slot);
    return id ? photos.get(id) : undefined;
  };

  const onDown = (e: React.PointerEvent) => {
    if (e.button > 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = toScene(e);
    pointers.current.set(e.pointerId, p);
    clearTimeout(hold.current);

    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      // Pinch whatever is selected; otherwise whatever is between the fingers.
      const pick = live.current.selection ?? gesture.current?.pick ?? pickAt(mid)?.pick ?? null;
      if (!pick) return;
      select(pick);
      settle();
      const g = begin('pinch', mid, pick);
      g.span = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      g.angle = Math.atan2(b.y - a.y, b.x - a.x);
      gesture.current = g;
      setLift(null);
      return;
    }
    if (pointers.current.size > 2) return;

    const hit = pickAt(p);
    gesture.current = begin('wait', p, hit?.pick ?? null);
    const slot = hit?.pick.slot;
    if (slot !== undefined && doc.order.length > 1) {
      hold.current = setTimeout(() => {
        const g = gesture.current;
        if (!g || g.kind !== 'wait') return;
        g.kind = 'swap';
        tick(14);
        select(null);
        setLift({ slot, x: p.x, y: p.y });
      }, HOLD_MS);
    }
  };

  const onMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    const p = toScene(e);
    pointers.current.set(e.pointerId, p);
    const g = gesture.current;
    if (!g) return;

    if (g.kind === 'wait') {
      if (Math.hypot(p.x - g.start.x, p.y - g.start.y) * k < SLOP) return;
      clearTimeout(hold.current);
      if (!g.pick) return;
      settle();
      select(g.pick);
      g.kind = g.pick.mode === 'photo' ? 'photo' : 'move';
    }

    if (g.kind === 'swap') {
      setLift((l) => l && { ...l, x: p.x, y: p.y });
      return;
    }
    if (g.kind === 'photo') return panTo(g, p);
    if (g.kind === 'move') return moveTo(g, p);
    if (g.kind === 'pinch') return pinch(g);
  };

  const panTo = (g: Gesture, p: Pt) => {
    const { win, crop, el } = g;
    const slot = g.pick?.slot;
    if (slot === undefined || !win || !crop || !el) return;
    const photo = photoOf(slot);
    if (!photo) return;
    const dx = (p.x - g.start.x) / el.scale;
    const dy = (p.y - g.start.y) / el.scale;
    const c = Math.cos(-el.rot);
    const n = Math.sin(-el.rot);
    change((d) => panCrop(d, slot, win, photo, crop, dx * c - dy * n, dx * n + dy * c), 'gesture');
  };

  const moveTo = (g: Gesture, p: Pt) => {
    const { el, pick, from } = g;
    if (!el || !pick) return;
    const to = snap(live.current.scene, pick.id, el.x + p.x - g.start.x, el.y + p.y - g.start.y, 9 / k);
    setGuides((old) => {
      if (to.guides.length > old.length) tick();
      return to.guides.length || old.length ? to.guides : old;
    });
    change((d) => setTransform(d, pick.id, { x: from.x + (to.x - el.x) / scene.W, y: from.y + (to.y - el.y) / scene.H }), 'gesture');
  };

  const pinch = (g: Gesture) => {
    const [a, b] = [...pointers.current.values()];
    if (!a || !b || !g.pick) return;
    const ratio = Math.hypot(a.x - b.x, a.y - b.y) / g.span;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const { pick, crop, el, from } = g;
    if (pick.mode === 'photo' && pick.slot !== undefined && crop) {
      const slot = pick.slot;
      const photo = photoOf(slot);
      if (photo) change((d) => setCrop(d, slot, photo, { zoom: crop.zoom * ratio }), 'gesture');
      return;
    }
    if (!el) return;
    const twist = Math.atan2(b.y - a.y, b.x - a.x) - g.angle;
    const rot = snapAngle(el.rot + twist) - el.rot;
    change(
      (d) => setTransform(d, pick.id, { x: from.x + (mid.x - g.mid.x) / scene.W, y: from.y + (mid.y - g.mid.y) / scene.H, rot: from.rot + rot, scale: from.scale * ratio }),
      'gesture',
    );
  };

  const finish = (e: React.PointerEvent, cancelled = false) => {
    if (!pointers.current.delete(e.pointerId)) return;
    clearTimeout(hold.current);
    const g = gesture.current;
    if (g?.kind === 'pinch' && pointers.current.size) {
      // One finger is still down; let it rest rather than drag from here.
      gesture.current = null;
      settle();
      return;
    }
    gesture.current = null;
    setGuides([]);
    if (!g) return;
    if (g.kind === 'swap') {
      const to = slotAt(scene, toScene(e).x, toScene(e).y);
      const from = g.pick?.slot;
      setLift(null);
      if (!cancelled && to !== null && from !== undefined && to !== from) {
        tick();
        change((d) => swapPhotos(d, from, to));
      }
      return;
    }
    if (g.kind === 'wait' && !cancelled) {
      const now = performance.now();
      select(g.pick);
      if (g.el?.kind === 'text' && lastTap.current.id === g.el.id && now - lastTap.current.at < DOUBLE_MS) onEditText();
      lastTap.current = { at: now, id: g.pick?.id ?? '' };
    }
    settle();
  };

  const onWheel = (e: React.WheelEvent) => {
    const sel = selection;
    if (!sel) return;
    const f = Math.exp(-e.deltaY * 0.0015);
    zoomBy(sel, f, 'wheel');
  };

  const zoomBy = (sel: Selection, f: number, tag?: string) => {
    if (sel.mode === 'photo' && sel.slot !== undefined) {
      const slot = sel.slot;
      const photo = photoOf(slot);
      if (photo) change((d) => setCrop(d, slot, photo, { zoom: cropFor(d, slot, photo).zoom * f }), tag);
    } else change((d) => setTransform(d, sel.id, { scale: getTransform(d, sel.id).scale * f }), tag);
  };

  /* The corner handle sizes and turns with one finger or a mouse. */
  const onHandleDown = (e: React.PointerEvent) => {
    if (!selection) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const g = begin('handle', toScene(e), selection);
    if (!g.el) return;
    g.span = Math.max(1, Math.hypot(g.start.x - g.el.x, g.start.y - g.el.y));
    g.angle = Math.atan2(g.start.y - g.el.y, g.start.x - g.el.x);
    gesture.current = g;
    settle();
  };
  const onHandleMove = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (g?.kind !== 'handle' || !g.el || !g.pick) return;
    const p = toScene(e);
    const { el, from, pick } = g;
    const rot = snapAngle(el.rot + Math.atan2(p.y - el.y, p.x - el.x) - g.angle) - el.rot;
    const scale = from.scale * (Math.hypot(p.x - el.x, p.y - el.y) / g.span);
    change((d) => setTransform(d, pick.id, { rot: from.rot + rot, scale }), 'gesture');
  };
  const onHandleUp = () => {
    gesture.current = null;
    settle();
  };

  const onKey = (e: React.KeyboardEvent, sel: Selection) => {
    const step = (e.shiftKey ? 40 : 8) / scene.W;
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const a = arrows[e.key];
    if (a) {
      e.preventDefault();
      if (sel.mode === 'photo' && sel.slot !== undefined) {
        const slot = sel.slot;
        const photo = photoOf(slot);
        if (photo) {
          const by = e.shiftKey ? 0.25 : 0.06;
          change((d) => {
            const c = cropFor(d, slot, photo);
            return setCrop(d, slot, photo, { ox: c.ox + a[0] * by, oy: c.oy + a[1] * by });
          }, `key-${sel.id}`);
        }
      } else {
        change((d) => {
          const t = getTransform(d, sel.id);
          return setTransform(d, sel.id, { x: t.x + a[0] * step, y: t.y + (a[1] * step * scene.W) / scene.H });
        }, `key-${sel.id}`);
      }
    } else if (e.key === '+' || e.key === '=') zoomBy(sel, 1.06, `key-${sel.id}`);
    else if (e.key === '-') zoomBy(sel, 1 / 1.06, `key-${sel.id}`);
    else if ((e.key === '[' || e.key === ']') && sel.mode === 'frame') {
      const by = e.key === '[' ? -0.05 : 0.05;
      change((d) => setTransform(d, sel.id, { rot: getTransform(d, sel.id).rot + by }), `key-${sel.id}`);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && sel.slot === undefined) {
      e.preventDefault();
      change((d) => removeEl(d, sel.id));
      select(null);
    } else if (e.key === 'f' && sel.mode === 'frame') change((d) => bringToFront(d, scene, sel.id));
    else if (e.key === 'Escape') select(null);
    else if (e.key === 'Enter' && scene.els.find((el) => el.id === sel.id)?.kind === 'text') {
      e.preventDefault();
      onEditText();
    }
  };

  const picked = useMemo(() => {
    if (!selection) return null;
    const el = scene.els.find((e) => e.id === selection.id && e.kind !== 'decor') as PickableEl | undefined;
    if (!el) return null;
    const { w, h } = sizeOf(el);
    const win = selection.mode === 'photo' && el.kind === 'print' ? el.windows.find((x) => x.slot === selection.slot) : undefined;
    return { el, w, h, win };
  }, [selection, scene]);

  const targets = useMemo(() => {
    const list: { key: string; label: string; sel: Selection; el: PickableEl; win?: PhotoWindow }[] = [];
    for (const el of scene.els) {
      if (el.kind === 'decor') continue;
      if (el.kind === 'print') {
        for (const win of (el as PrintEl).windows) {
          list.push({ key: `${el.id}-${win.slot}`, label: `Photo ${win.slot + 1}. Arrow keys re-centre it, plus and minus zoom.`, sel: { id: el.id, slot: win.slot, mode: 'photo' }, el, win });
        }
        if (doc.format !== 'strip') {
          list.push({ key: `${el.id}-frame`, label: `${WHAT.print} with photo ${el.windows[0].slot + 1}. Arrow keys move it, square brackets tilt it, F brings it forward.`, sel: { id: el.id, mode: 'frame' }, el });
        }
      } else {
        const name = el.kind === 'text' ? `Words: ${el.text}` : el.id === MARK ? 'Booth mark' : WHAT.sticker;
        list.push({ key: el.id, label: `${name}. Arrow keys move, square brackets tilt, Delete removes.`, sel: { id: el.id, mode: 'frame' }, el });
      }
    }
    return list;
  }, [scene, doc.format]);

  const outline = (el: PickableEl, w: number, h: number, win?: PhotoWindow): React.CSSProperties => {
    const sc = el.scale * k;
    const bw = (win ? win.w : w) * sc;
    const bh = (win ? win.h : h) * sc;
    // A window's centre, measured from the print's centre and turned with the print.
    const ox = win ? (win.x + win.w / 2 - w / 2) * sc : 0;
    const oy = win ? (win.y + win.h / 2 - h / 2) * sc : 0;
    return { width: bw, height: bh, transform: `translate(${el.x * k}px, ${el.y * k}px) rotate(${el.rot}rad) translate(${ox - bw / 2}px, ${oy - bh / 2}px)` };
  };

  const liftedPhoto = lift ? photoOf(lift.slot) : undefined;

  return (
    <div className="stage" ref={wrap}>
      <div className={printKey ? 'page is-printing' : 'page'} key={printKey} style={{ width: box.w, height: box.h }}>
        <canvas
          ref={canvas}
          className="page-canvas"
          role="img"
          aria-label={`Your ${doc.format === 'strip' ? 'photo strip' : 'composition'}, with ${scene.slots} photo ${scene.slots === 1 ? 'frame' : 'frames'}`}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={(e) => finish(e)}
          onPointerCancel={(e) => finish(e, true)}
          onWheel={onWheel}
          onContextMenu={(e) => e.preventDefault()}
        />
        {guides.map((g) => (
          <i key={g.axis} className={`guide guide-${g.axis}`} style={g.axis === 'x' ? { left: g.at * k } : { top: g.at * k }} />
        ))}
        {picked && !lift && (
          <div className={picked.win ? 'pick pick-photo' : 'pick'} style={outline(picked.el, picked.w, picked.h, picked.win)}>
            {!picked.win && (
              <span className="pick-handle" onPointerDown={onHandleDown} onPointerMove={onHandleMove} onPointerUp={onHandleUp} onPointerCancel={onHandleUp} />
            )}
          </div>
        )}
        {lift && liftedPhoto && (
          <div className="lifted" style={{ transform: `translate(${lift.x * k}px, ${lift.y * k}px)` }}>
            <CanvasCopy source={liftedPhoto.tiny} />
          </div>
        )}
        <div className="keys">
          {targets.map((t) => {
            const size = sizeOf(t.el);
            return (
              <button
                key={t.key}
                type="button"
                className="el-key"
                aria-label={t.label}
                style={outline(t.el, size.w, size.h, t.win)}
                onFocus={(e) => e.currentTarget.matches(':focus-visible') && select(t.sel)}
                onKeyDown={(e) => onKey(e, t.sel)}
                onBlur={settle}
                onClick={() => select(t.sel)}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function CanvasCopy({ source }: { source: HTMLCanvasElement }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = source.width;
    c.height = source.height;
    ctx2d(c).drawImage(source, 0, 0);
  }, [source]);
  return <canvas ref={ref} aria-hidden="true" />;
}
