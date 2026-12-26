import { describe, expect, it } from 'vitest';
import { addSticker, bringToFront, duplicateEl, getTransform, hasEdits, removeEl, resetTemplate, setCrop, setTransform, snap, snapAngle } from '../lib/edit';
import { curves, FILM_KEYS, lookFor } from '../lib/films';
import { FORMAT_KEYS, FORMATS, LAYOUTS, stripGeometry } from '../lib/formats';
import { applyMood, MOODS, surprise } from '../lib/moods';
import { addPhotos, duplicateDoc, movePhoto, newDoc, patchDoc, record, redo, removePhoto, replacePhoto, settle, shufflePhotos, startHistory, swapPhotos, undo, withTemplate } from '../lib/project';
import { buildScene, cropFor, MARK, markOf, photoAt, placePhoto } from '../lib/scene';
import { TEMPLATE_KEYS, TEMPLATES } from '../lib/templates';
import type { Crop, Doc, LayoutKey, TemplateKey } from '../lib/types';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
const doc = (t: TemplateKey = 'scrapbook', n = 4) => newDoc(t, ids(n), '2026-02-14');
const wide = { w: 1600, h: 1200 };

describe('templates', () => {
  it.each(TEMPLATE_KEYS)('%s fits every size with 1 to 12 photos', (t) => {
    for (const format of FORMAT_KEYS) {
      for (let n = 1; n <= 12; n++) {
        const s = buildScene({ ...doc(t, n), format });
        const slots = s.els.flatMap((e) => (e.kind === 'print' ? e.windows.map((w) => w.slot) : []));
        expect(slots.length).toBeGreaterThan(0);
        expect([...slots].sort((a, b) => a - b)).toEqual(slots.map((_, i) => i));
        expect(new Set(s.els.map((e) => e.id)).size).toBe(s.els.length);
        for (const e of s.els) {
          if (e.kind === 'decor') continue;
          expect(Number.isFinite(e.x + e.y + e.rot + e.scale)).toBe(true);
          expect(e.x).toBeGreaterThanOrEqual(0);
          expect(e.x).toBeLessThanOrEqual(s.W);
          expect(e.y).toBeGreaterThanOrEqual(0);
          expect(e.y).toBeLessThanOrEqual(s.H);
        }
      }
    }
  });

  it('keeps Story prints clear of the parts Instagram covers', () => {
    for (const t of TEMPLATE_KEYS) {
      const s = buildScene(doc(t, 6));
      for (const e of s.els) if (e.kind === 'text') expect(e.y, `${t} ${e.id}`).toBeGreaterThan(FORMATS.story.safe.y * 0.9);
    }
  });

  it('changes size by laying the page out again, and gives back the first layout', () => {
    const d = doc('travel', 5);
    const before = JSON.stringify(buildScene(d).els);
    expect(JSON.stringify(buildScene({ ...d, format: 'square' }).els)).not.toBe(before);
    expect(JSON.stringify(buildScene({ ...d, format: 'story' }).els)).toBe(before);
  });
});

describe('photos', () => {
  it('always covers the window, whatever the zoom, turn and offset', () => {
    for (const win of [{ w: 400, h: 300 }, { w: 300, h: 500 }]) {
      for (const p of [wide, { w: 900, h: 1600 }]) {
        for (const turn of [0, 1, 2, 3] as const) {
          for (const zoom of [1, 2.5]) {
            for (const o of [-1, 0, 1]) {
              const c: Crop = { ox: o, oy: -o, zoom, turn };
              const { dw, dh, x, y } = placePhoto(win, p, c);
              expect(dw / 2 - Math.abs(x)).toBeGreaterThanOrEqual(win.w / 2 - 0.01);
              expect(dh / 2 - Math.abs(y)).toBeGreaterThanOrEqual(win.h / 2 - 0.01);
            }
          }
        }
      }
    }
  });

  it('keeps a crop with its photo when the photos are shuffled or swapped', () => {
    let d: Doc = setCrop(doc(), 0, wide, { zoom: 2 });
    d = swapPhotos(d, 0, 2);
    expect(photoAt(d, 2)).toBe('p0');
    expect(cropFor(d, 2, wide).zoom).toBe(2);
    expect(cropFor(d, 0, wide).zoom).not.toBe(2);
    const mixed = shufflePhotos(d, () => 0.3);
    expect([...mixed.order].sort()).toEqual([...d.order].sort());
    expect(cropFor(mixed, mixed.order.indexOf('p0'), wide).zoom).toBe(2);
  });

  it('moves, replaces, removes and limits photos', () => {
    expect(movePhoto(doc(), 0, 2).order).toEqual(['p1', 'p2', 'p0', 'p3']);
    expect(replacePhoto(doc(), 1, 'x').order[1]).toBe('x');
    expect(removePhoto(doc(), 1).order).toEqual(['p0', 'p2', 'p3']);
    const p = addPhotos({ docs: [doc()], active: 0 }, ['a', 'b']);
    expect(p.docs[0].order).toHaveLength(6);
  });

  it('does not record a slide that goes nowhere', () => {
    const d = setCrop(doc(), 0, wide, { zoom: 2 });
    expect(setCrop(d, 0, wide, { zoom: 2 })).toBe(d);
  });
});

describe('undo', () => {
  const step = (h: ReturnType<typeof startHistory>, title: string, tag?: string) => record(h, patchDoc(h.present, (d) => ({ ...d, words: { title } })), tag);
  const title = (h: ReturnType<typeof startHistory>) => h.present.docs[0].words.title;

  it('takes back a whole gesture at once, and redoes it', () => {
    let h = startHistory({ docs: [doc()], active: 0 });
    h = step(h, 'a');
    h = step(h, 'ab', 'typing');
    h = step(h, 'abc', 'typing');
    h = settle(h);
    h = step(h, 'abcd', 'typing');
    expect(title((h = undo(h)))).toBe('abc');
    expect(title((h = undo(h)))).toBe('a');
    expect(title((h = redo(h)))).toBe('abc');
    h = step(h, 'new');
    expect(h.future).toHaveLength(0);
  });
});

describe('editing', () => {
  it('keeps moves apart for each template and size, and can undo them all', () => {
    const d = doc();
    const id = buildScene(d).els.find((e) => e.kind === 'print')!.id;
    const moved = setTransform(d, id, { x: 0.1, rot: 0.2 });
    expect(getTransform(moved, id).x).toBeCloseTo(0.1);
    expect(getTransform({ ...moved, format: 'square' }, id).x).toBe(0);
    expect(hasEdits(moved)).toBe(true);
    expect(hasEdits(resetTemplate(moved))).toBe(false);
  });

  it('adds, copies, raises and removes stickers', () => {
    const a = addSticker(doc(), { sticker: 'heart', x: 0.5, y: 0.5, rot: 0, scale: 1 });
    const b = duplicateEl(a.doc, a.id)!;
    expect(b.doc.stickers).toHaveLength(2);
    expect(buildScene(bringToFront(b.doc, buildScene(b.doc), a.id)).els.filter((e) => e.id !== 'signature').at(-1)!.id).toBe(a.id);
    expect(removeEl(b.doc, a.id).stickers).toHaveLength(1);
  });

  it('snaps to the middle and to right angles', () => {
    const s = buildScene(doc());
    const at = snap(s, 'none', s.W / 2 + 4, 5, 9);
    expect(at.x).toBe(s.W / 2);
    expect(at.guides.some((g) => g.axis === 'x')).toBe(true);
    expect(snapAngle(0.01)).toBe(0);
    expect(snapAngle(0.4)).toBe(0.4);
  });

  it('gives a duplicate its own identity', () => {
    const p = duplicateDoc({ docs: [doc()], active: 0 });
    expect(p.docs).toHaveLength(2);
    expect(p.active).toBe(1);
    expect(p.docs[0].id).not.toBe(p.docs[1].id);
  });
});

describe('looks', () => {
  it('leaves colours alone at no strength', () => {
    for (const film of FILM_KEYS) {
      const c = curves({ ...lookFor(film), amount: 0 });
      expect(c.sat).toBe(1);
      for (const i of [0, 64, 128, 255]) expect(Math.abs(c.r[i] - i)).toBeLessThanOrEqual(1);
    }
  });

  it('keeps a chosen film when the template changes, and follows the template otherwise', () => {
    const d = doc('scrapbook');
    expect(withTemplate(d, 'cinema').look.film).toBe(TEMPLATES.cinema.film);
    const chosen = { ...d, look: lookFor('sepia'), lookPicked: true };
    expect(withTemplate(chosen, 'cinema').look.film).toBe('sepia');
  });

  it('makes valid pages from every mood and from Surprise me', () => {
    for (const m of MOODS) expect(buildScene(applyMood(doc(), m)).els.length).toBeGreaterThan(0);
    for (let i = 0; i < 60; i++) {
      const d = surprise(doc('scrapbook', 5));
      expect(TEMPLATES[d.template]).toBeDefined();
      expect(d.order).toHaveLength(5);
      expect(buildScene(d).els.length).toBeGreaterThan(0);
    }
  });
});

describe('strip', () => {
  it('keeps every frame on the paper', () => {
    for (const key of Object.keys(LAYOUTS) as LayoutKey[]) {
      const { W, H, frames } = stripGeometry(LAYOUTS[key]);
      expect(frames).toHaveLength(LAYOUTS[key].cols * LAYOUTS[key].rows);
      for (const f of frames) {
        expect(f.x).toBeGreaterThan(0);
        expect(f.x + f.w).toBeLessThan(W);
        expect(f.y + f.h).toBeLessThan(H);
      }
    }
  });
});

describe('watermark', () => {
  it('is on for new creations in every size, and can be turned off', () => {
    for (const format of FORMAT_KEYS) {
      const d = { ...doc(), format };
      const s = buildScene(d);
      const mark = s.els.find((e) => e.id === 'signature')!;
      expect(mark.y).toBeLessThan(s.H);
      expect(buildScene({ ...d, signature: false }).els.some((e) => e.id === 'signature')).toBe(false);
    }
  });

  it('changes with the template until one is picked, and removing it turns it off', () => {
    const d = doc();
    expect(markOf({ ...d, format: 'story', template: 'travel' })).toBe('ticket');
    expect(markOf({ ...d, format: 'story', template: 'twostrips' })).toBe('sign');
    expect(markOf({ ...d, template: 'travel', signature: 'stamp' })).toBe('stamp');
    expect(markOf(removeEl(d, MARK))).toBeNull();
  });

  it('can be moved like anything else', () => {
    const d = { ...doc(), format: 'story' as const };
    const at = (x: Doc) => buildScene(x).els.find((e) => e.id === MARK)!.y;
    expect(at(setTransform(d, MARK, { y: -0.1 }))).toBeLessThan(at(d));
  });
});
