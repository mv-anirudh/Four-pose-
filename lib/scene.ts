import { clamp, isDark, stampDate } from './canvas';
import { inkFor } from './backgrounds';
import { FORMATS, LAYOUTS, stripGeometry } from './formats';
import { MARKS, STICKERS } from './stickers';
import { Page, slotsFor, stripPrint, TEMPLATES } from './templates';
import { layoutText } from './text';
import type { BackgroundChoice, Crop, Doc, Edit, El, MarkKey, Photo, PhotoWindow, PickableEl, PrintEl, Scene, StickerEl, TemplateKey, TextStyle } from './types';

/* Turns a Doc into a Scene: the template's layout, then the person's changes, then what they added. */

export const FREE = 'free:';
/** The id of the booth mark. */
export const MARK = 'signature';

/** Moves belong to one template in one format; words and styling follow the template everywhere. */
export function moveKey(doc: Doc, id: string): string {
  return `${doc.template}/${doc.format}/${id}`;
}
export function styleKey(doc: Doc, id: string): string {
  return `${doc.template}/${id}`;
}

export function photoAt(doc: Doc, slot: number): string | null {
  return doc.order.length ? doc.order[slot % doc.order.length] : null;
}

/** Crops belong to photos, so shuffling never loses them. A repeated photo gets its own crop. */
export function cropKey(doc: Doc, slot: number): string {
  const id = photoAt(doc, slot) ?? '';
  const turn = doc.order.length ? Math.floor(slot / doc.order.length) : 0;
  return turn ? `${id}#${turn}` : id;
}

export function cropFor(doc: Doc, slot: number, photo?: Pick<Photo, 'w' | 'h'>): Crop {
  const own = doc.crops[cropKey(doc, slot)];
  if (own) return own;
  const repeat = doc.order.length > 0 && slot >= doc.order.length;
  // Faces sit in the top half of most portrait photos, so lean the crop that way.
  const tall = photo ? photo.h > photo.w * 1.1 : false;
  return { ox: 0, oy: tall ? 0.35 : 0.1, zoom: repeat ? 1.3 : 1, turn: 0 };
}

/** Where a photo's image lands in its window: size, and centre offset from the window's centre. */
export function placePhoto(win: { w: number; h: number }, photo: { w: number; h: number }, c: Crop): { dw: number; dh: number; x: number; y: number; ex: number; ey: number } {
  const odd = c.turn % 2 === 1;
  const pw = odd ? photo.h : photo.w;
  const ph = odd ? photo.w : photo.h;
  const fit = Math.max(win.w / pw, win.h / ph) * c.zoom;
  const dw = pw * fit;
  const dh = ph * fit;
  const ex = (dw - win.w) / 2;
  const ey = (dh - win.h) / 2;
  return { dw, dh, x: c.ox * ex, y: c.oy * ey, ex, ey };
}

export function backgroundOf(doc: Doc): BackgroundChoice {
  return doc.background ?? { key: TEMPLATES[doc.template].background };
}

/** The mark that suits each template: never a second ticket beside a ticket, or a stamp beside a postmark. */
const SUITS: Partial<Record<TemplateKey, MarkKey>> = {
  twostrips: 'sign', classic: 'sign', friends: 'sign', cinema: 'ticket', travel: 'ticket', birthday: 'ticket', photodump: 'ticket', weekend: 'ticket',
};

export function markOf(doc: Doc): MarkKey | null {
  if (!doc.signature) return null;
  if (doc.signature !== 'auto') return doc.signature;
  return doc.format === 'strip' ? 'stamp' : (SUITS[doc.template] ?? 'stamp');
}

/** The booth's keepsake sits in room kept for it under the layout, or in the corner of a strip's foot. */
function boothMark(doc: Doc, mark: MarkKey, W: number, H: number, ink: string, note: string): StickerEl {
  const sticker = MARKS[mark].sticker;
  const { w, h } = STICKERS[sticker];
  const strip = doc.format === 'strip';
  const { safe } = FORMATS[doc.format];
  const scale = strip ? 0.56 : 1;
  const paperInk = isDark(doc.paper ?? '#efe9dc') ? '#efe9dc' : '#1b1a17';
  return {
    kind: 'sticker', id: MARK, sticker, note, scale, rot: mark === 'sign' ? 0 : -0.025,
    x: strip ? W - 26 - (w * scale) / 2 : W / 2,
    y: strip ? H - 18 - (h * scale) / 2 : Math.min(H - 50, safe.y + safe.h + 88),
    color: mark === 'stamp' ? (strip ? paperInk : ink) : undefined,
  };
}

export function buildScene(doc: Doc): Scene {
  const f = FORMATS[doc.format];
  const date = doc.dateOn ? doc.date : '';
  const background = backgroundOf(doc);
  const { ink, accent } = inkFor(background);
  let els: El[];
  let W = f.w;
  let H = f.h;

  if (doc.format === 'strip') {
    const g = stripGeometry(LAYOUTS[doc.strip]);
    W = g.W;
    H = g.H;
    const strip = stripPrint('strip', 0, doc.strip, W / 2, H / 2, H, 0, doc.words.title ?? '', stampDate(date));
    strip.shadow = 0;
    els = [strip];
  } else {
    const t = TEMPLATES[doc.template];
    const page = new Page(doc.format, slotsFor(doc.template, doc.order.length), ink, accent, date, doc.words, t.words);
    t.build(page);
    els = page.els;
  }

  const mark = markOf(doc);
  if (mark) els.push(boothMark(doc, mark, W, H, ink, stampDate(date)));

  els = els.flatMap((el): El[] => {
    if (el.kind === 'decor') return [el];
    const move: Edit = doc.edits[moveKey(doc, el.id)] ?? {};
    const style: Edit = doc.edits[styleKey(doc, el.id)] ?? {};
    if (style.hidden) return [];
    const next = { ...el } as PickableEl;
    if (!(doc.format === 'strip' && el.id === 'strip')) {
      next.x = el.x + (move.dx ?? 0) * W;
      next.y = el.y + (move.dy ?? 0) * H;
      next.rot = el.rot + (move.rot ?? 0);
      next.scale = el.scale * (move.scale ?? 1);
      next.z = move.z;
    }
    if (next.kind === 'text') {
      Object.assign(next, pickStyle(style));
      if (style.text !== undefined) next.text = style.text;
      if (!next.text.trim()) return [];
    }
    if (next.kind === 'sticker' && style.color) next.color = style.color;
    if (next.kind === 'print' && doc.paper && next.style !== 'film' && next.style !== 'bare') next.paper = doc.paper;
    return [next];
  });

  for (const s of doc.stickers) {
    const move = doc.edits[moveKey(doc, FREE + s.id)];
    els.push({ kind: 'sticker', id: FREE + s.id, sticker: s.sticker, x: clamp(s.x, 0, 1) * W, y: clamp(s.y, 0, 1) * H, rot: s.rot, scale: s.scale * unit(W), color: s.color, z: move?.z });
  }
  for (const t of doc.texts) {
    if (!t.text.trim()) continue;
    const move = doc.edits[moveKey(doc, FREE + t.id)];
    els.push({
      kind: 'text', id: FREE + t.id, text: t.text, x: clamp(t.x, 0, 1) * W, y: clamp(t.y, 0, 1) * H, rot: t.rot, scale: t.scale, font: t.font, size: t.size * unit(W),
      color: t.color, align: t.align, plate: t.plate, maxW: W * 0.86, maxLines: 8, z: move?.z,
    });
  }

  // Sorting is stable, so anything never brought forward keeps the template's order.
  els = els.map((el, i) => ({ el, i })).sort((a, b) => (a.el.z ?? 0) - (b.el.z ?? 0) || a.i - b.i).map(({ el }) => el);

  const slots = Math.max(0, ...els.flatMap((el) => (el.kind === 'print' ? el.windows.map((w) => w.slot + 1) : [])));
  return { W, H, background, ink, accent, els, slots };
}

/** Stickers and added words are sized for a 1080-wide image; the print strip is narrower. */
function unit(W: number): number {
  return W < 900 ? 0.72 : 1;
}

function pickStyle(e: Edit): Partial<TextStyle> {
  const out: Partial<TextStyle> = {};
  if (e.font) out.font = e.font;
  if (e.size) out.size = e.size;
  if (e.color) out.color = e.color;
  if (e.align) out.align = e.align;
  if (e.plate !== undefined) out.plate = e.plate;
  return out;
}

/** An element's size before its own scale. */
export function sizeOf(el: PickableEl): { w: number; h: number } {
  if (el.kind === 'print') return { w: el.w, h: el.h };
  if (el.kind === 'sticker') return { w: STICKERS[el.sticker].w, h: STICKERS[el.sticker].h };
  const t = layoutText(el);
  const w = el.role && el.align !== 'center' && !el.plate ? el.maxW : t.w;
  return { w: w + (el.plate ? t.size * 0.9 : 0), h: t.h + (el.plate ? t.size * 0.35 : 0) };
}

export interface Hit {
  el: PickableEl;
  /** Set when the point is on a photo rather than on the paper around it. */
  window?: PhotoWindow;
}

/** What is under a point, top first. `slack` widens small things so a fingertip can find them. */
export function hitTest(scene: Scene, x: number, y: number, slack = 0): Hit | null {
  for (let i = scene.els.length - 1; i >= 0; i--) {
    const el = scene.els[i];
    if (el.kind === 'decor') continue;
    const p = toLocal(el, x, y);
    const { w, h } = sizeOf(el);
    const pad = el.kind === 'print' ? 0 : slack / el.scale;
    if (Math.abs(p.x) > w / 2 + pad || Math.abs(p.y) > h / 2 + pad) continue;
    if (el.kind !== 'print') return { el };
    return { el, window: windowAt(el, p.x + w / 2, p.y + h / 2) };
  }
  return null;
}

/** The photo under a point, looking through words and stickers. Used when dropping one photo on another. */
export function slotAt(scene: Scene, x: number, y: number): number | null {
  for (let i = scene.els.length - 1; i >= 0; i--) {
    const el = scene.els[i];
    if (el.kind !== 'print') continue;
    const p = toLocal(el, x, y);
    if (Math.abs(p.x) > el.w / 2 || Math.abs(p.y) > el.h / 2) continue;
    const win = windowAt(el, p.x + el.w / 2, p.y + el.h / 2);
    if (win) return win.slot;
  }
  return null;
}

export function toLocal(el: { x: number; y: number; rot: number; scale: number }, x: number, y: number): { x: number; y: number } {
  const dx = x - el.x;
  const dy = y - el.y;
  const c = Math.cos(-el.rot);
  const s = Math.sin(-el.rot);
  return { x: (dx * c - dy * s) / el.scale, y: (dx * s + dy * c) / el.scale };
}

function windowAt(el: PrintEl, x: number, y: number): PhotoWindow | undefined {
  return el.windows.find((w) => x >= w.x && x <= w.x + w.w && y >= w.y && y <= w.y + w.h);
}

/** The print and window that show a slot. */
export function findSlot(scene: Scene, slot: number): { el: PrintEl; window: PhotoWindow } | null {
  for (const el of scene.els) {
    if (el.kind !== 'print') continue;
    const window = el.windows.find((w) => w.slot === slot);
    if (window) return { el, window };
  }
  return null;
}
