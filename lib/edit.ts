import { clamp, newId } from './canvas';
import { cropFor, cropKey, FREE, MARK, moveKey, placePhoto, styleKey } from './scene';
import type { Crop, Doc, Edit, FreeSticker, FreeText, Photo, PhotoWindow, Scene, TextStyle } from './types';

/* Changes to a single thing on the page. All pure: a Doc in, a Doc out. */

export interface Selection {
  id: string;
  /** Set when a photo is picked, rather than words, a sticker or a whole print. */
  slot?: number;
  /** 'photo' moves the picture inside its frame; 'frame' moves the print itself. */
  mode: 'photo' | 'frame';
}

/**
 * Position, tilt and size. For something a template placed these are offsets from the template;
 * for something added by hand they are its own values. Either way, adding to them moves it.
 */
export interface Transform {
  x: number;
  y: number;
  rot: number;
  scale: number;
}

export function isFree(id: string): boolean {
  return id.startsWith(FREE);
}

export function getTransform(d: Doc, id: string): Transform {
  if (isFree(id)) {
    const own = [...d.stickers, ...d.texts].find((i) => FREE + i.id === id);
    return own ? { x: own.x, y: own.y, rot: own.rot, scale: own.scale } : { x: 0, y: 0, rot: 0, scale: 1 };
  }
  const e = d.edits[moveKey(d, id)];
  return { x: e?.dx ?? 0, y: e?.dy ?? 0, rot: e?.rot ?? 0, scale: e?.scale ?? 1 };
}

export function setTransform(d: Doc, id: string, t: Partial<Transform>): Doc {
  const next = { ...getTransform(d, id), ...t };
  next.scale = clamp(next.scale, 0.2, 6);
  if (isFree(id)) {
    next.x = clamp(next.x, 0, 1);
    next.y = clamp(next.y, 0, 1);
    const put = <T extends FreeSticker | FreeText>(list: T[]): T[] => list.map((i) => (FREE + i.id === id ? { ...i, ...next } : i));
    return { ...d, stickers: put(d.stickers), texts: put(d.texts) };
  }
  return patchEdit(d, moveKey(d, id), { dx: next.x, dy: next.y, rot: next.rot, scale: next.scale });
}

function patchEdit(d: Doc, key: string, e: Edit): Doc {
  return { ...d, edits: { ...d.edits, [key]: { ...d.edits[key], ...e } } };
}

export function setStyle(d: Doc, id: string, style: Partial<TextStyle> & { text?: string }): Doc {
  if (!isFree(id)) return patchEdit(d, styleKey(d, id), style);
  return {
    ...d,
    texts: d.texts.map((t) => (FREE + t.id === id ? { ...t, ...style } : t)),
    stickers: d.stickers.map((s) => (FREE + s.id === id && style.color ? { ...s, color: style.color } : s)),
  };
}

export function removeEl(d: Doc, id: string): Doc {
  if (id === MARK) return { ...d, signature: false };
  if (!isFree(id)) return patchEdit(d, styleKey(d, id), { hidden: true });
  return { ...d, texts: d.texts.filter((t) => FREE + t.id !== id), stickers: d.stickers.filter((s) => FREE + s.id !== id) };
}

export function bringToFront(d: Doc, scene: Scene, id: string): Doc {
  const top = Math.max(0, ...scene.els.map((e) => e.z ?? 0));
  return patchEdit(d, moveKey(d, id), { z: top + 1 });
}

/** Puts a template's own piece back where the template had it. */
export function resetEl(d: Doc, id: string): Doc {
  if (isFree(id)) return setTransform(d, id, { rot: 0, scale: 1 });
  const edits = { ...d.edits };
  delete edits[moveKey(d, id)];
  return { ...d, edits };
}

export function hasEdits(d: Doc): boolean {
  return Object.keys(d.edits).some((k) => k.startsWith(`${d.template}/`));
}

/** Clears every move and restyle on this template, and brings back anything removed. */
export function resetTemplate(d: Doc): Doc {
  return { ...d, edits: Object.fromEntries(Object.entries(d.edits).filter(([k]) => !k.startsWith(`${d.template}/`))) };
}

export function setCrop(d: Doc, slot: number, photo: Pick<Photo, 'w' | 'h'>, c: Partial<Crop>): Doc {
  const now = cropFor(d, slot, photo);
  const next: Crop = { ...now, ...c };
  next.ox = clamp(next.ox, -1, 1);
  next.oy = clamp(next.oy, -1, 1);
  next.zoom = clamp(next.zoom, 1, 4);
  // A photo that already fills its frame edge to edge has nowhere to slide: that is not a change.
  if (next.ox === now.ox && next.oy === now.oy && next.zoom === now.zoom && next.turn === now.turn) return d;
  return { ...d, crops: { ...d.crops, [cropKey(d, slot)]: next } };
}

/** Slides a photo inside its window by a distance in the print's own units. */
export function panCrop(d: Doc, slot: number, win: PhotoWindow, photo: Pick<Photo, 'w' | 'h'>, from: Crop, dx: number, dy: number): Doc {
  const { ex, ey } = placePhoto(win, photo, from);
  return setCrop(d, slot, photo, {
    ox: ex > 0.5 ? from.ox + dx / ex : from.ox,
    oy: ey > 0.5 ? from.oy + dy / ey : from.oy,
  });
}

export function addSticker(d: Doc, s: Omit<FreeSticker, 'id'>): { doc: Doc; id: string } {
  const id = newId();
  return { doc: { ...d, stickers: [...d.stickers, { ...s, id }] }, id: FREE + id };
}

export function addText(d: Doc, t: Omit<FreeText, 'id'>): { doc: Doc; id: string } {
  const id = newId();
  return { doc: { ...d, texts: [...d.texts, { ...t, id }] }, id: FREE + id };
}

export function duplicateEl(d: Doc, id: string): { doc: Doc; id: string } | null {
  const s = d.stickers.find((i) => FREE + i.id === id);
  if (s) return addSticker(d, { ...s, x: clamp(s.x + 0.06, 0, 1), y: clamp(s.y + 0.04, 0, 1) });
  const t = d.texts.find((i) => FREE + i.id === id);
  if (t) return addText(d, { ...t, x: clamp(t.x + 0.04, 0, 1), y: clamp(t.y + 0.05, 0, 1) });
  return null;
}

export interface Guide {
  axis: 'x' | 'y';
  at: number;
}

/** Pulls a centre point onto the page's middle, or into line with other things, when it is close. */
export function snap(scene: Scene, id: string, x: number, y: number, reach: number): { x: number; y: number; guides: Guide[] } {
  const others = scene.els.filter((e) => e.kind !== 'decor' && e.id !== id);
  const near = (v: number, lines: number[]): number | null => {
    let best: number | null = null;
    for (const l of lines) if (Math.abs(l - v) < reach && (best === null || Math.abs(l - v) < Math.abs(best - v))) best = l;
    return best;
  };
  const middleX = near(x, [scene.W / 2]);
  const middleY = near(y, [scene.H / 2]);
  const sx = middleX ?? near(x, others.map((e) => e.x));
  const sy = middleY ?? near(y, others.map((e) => e.y));
  const guides: Guide[] = [];
  if (sx !== null) guides.push({ axis: 'x', at: sx });
  if (sy !== null) guides.push({ axis: 'y', at: sy });
  return { x: sx ?? x, y: sy ?? y, guides };
}

/** Straightens a tilt that is almost level or almost upright. */
export function snapAngle(rot: number): number {
  const quarter = Math.PI / 2;
  const near = Math.round(rot / quarter) * quarter;
  return Math.abs(rot - near) < 0.045 ? near : rot;
}
