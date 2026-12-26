import { newId, todayISO } from './canvas';
import { layoutForCount } from './formats';
import { lookFor } from './films';
import { TEMPLATES } from './templates';
import type { Doc, TemplateKey } from './types';

/** Everything the person is working on: one or more compositions made from the same photos. */
export interface Project {
  docs: Doc[];
  active: number;
}

export interface History {
  past: Project[];
  present: Project;
  future: Project[];
  /** Names the change in progress. Steps with the same name fold into one undo. */
  tag: string | null;
}

const MAX_UNDO = 60;

export function newDoc(template: TemplateKey, order: string[], date = todayISO()): Doc {
  return {
    id: newId(),
    template,
    format: 'story',
    strip: layoutForCount(order.length),
    order,
    crops: {},
    look: lookFor(TEMPLATES[template].film),
    lookPicked: false,
    background: null,
    paper: null,
    words: {},
    date,
    dateOn: true,
    texts: [],
    stickers: [],
    edits: {},
    signature: 'auto',
  };
}

export function startHistory(present: Project): History {
  return { past: [], present, future: [], tag: null };
}

/** Records a change. Pass a tag for drags, sliders and typing, so one undo takes back the whole gesture. */
export function record(h: History, present: Project, tag: string | null = null): History {
  if (present === h.present) return h;
  if (tag && tag === h.tag) return { ...h, present, future: [] };
  return { past: [...h.past, h.present].slice(-MAX_UNDO), present, future: [], tag };
}

export function settle(h: History): History {
  return h.tag ? { ...h, tag: null } : h;
}

export function undo(h: History): History {
  const last = h.past[h.past.length - 1];
  if (!last) return h;
  return { past: h.past.slice(0, -1), present: last, future: [h.present, ...h.future], tag: null };
}

export function redo(h: History): History {
  const next = h.future[0];
  if (!next) return h;
  return { past: [...h.past, h.present], present: next, future: h.future.slice(1), tag: null };
}

/** Changes the composition on screen. */
export function patchDoc(p: Project, change: (d: Doc) => Doc): Project {
  const doc = p.docs[p.active];
  const next = change(doc);
  if (next === doc) return p;
  return { ...p, docs: p.docs.map((d, i) => (i === p.active ? next : d)) };
}

/** A new template brings its own film and background, unless the person has chosen theirs. */
export function withTemplate(d: Doc, template: TemplateKey): Doc {
  if (d.template === template && d.format !== 'strip') return d;
  return {
    ...d,
    template,
    format: d.format === 'strip' ? 'story' : d.format,
    look: d.lookPicked ? d.look : lookFor(TEMPLATES[template].film),
  };
}

export function duplicateDoc(p: Project): Project {
  const doc = p.docs[p.active];
  const copy: Doc = { ...structuredClone(doc), id: newId() };
  const docs = [...p.docs.slice(0, p.active + 1), copy, ...p.docs.slice(p.active + 1)];
  return { docs, active: p.active + 1 };
}

export function removeDoc(p: Project, index: number): Project {
  if (p.docs.length < 2) return p;
  const docs = p.docs.filter((_, i) => i !== index);
  return { docs, active: Math.min(p.active > index ? p.active - 1 : p.active, docs.length - 1) };
}

/** Adds photos to every composition, since they all share one tray. */
export function addPhotos(p: Project, ids: string[]): Project {
  return { ...p, docs: p.docs.map((d) => ({ ...d, order: [...d.order, ...ids], strip: d.order.length ? d.strip : layoutForCount(ids.length) })) };
}

export function replacePhoto(d: Doc, slot: number, id: string): Doc {
  if (!d.order.length) return { ...d, order: [id] };
  // A slot showing a repeat has no photo of its own yet, so the new one joins the end.
  if (slot >= d.order.length) return { ...d, order: [...d.order, id] };
  return { ...d, order: d.order.map((p, i) => (i === slot ? id : p)) };
}

export function removePhoto(d: Doc, index: number): Doc {
  return d.order.length < 2 ? d : { ...d, order: d.order.filter((_, i) => i !== index) };
}

export function movePhoto(d: Doc, from: number, to: number): Doc {
  if (from === to) return d;
  const order = [...d.order];
  const [id] = order.splice(from, 1);
  order.splice(to, 0, id);
  return { ...d, order };
}

export function swapPhotos(d: Doc, a: number, b: number): Doc {
  const n = d.order.length;
  if (!n || a % n === b % n) return d;
  const order = [...d.order];
  [order[a % n], order[b % n]] = [order[b % n], order[a % n]];
  return { ...d, order };
}

/** A new order that is never the same as the old one. Crops belong to photos, so they come along. */
export function shufflePhotos(d: Doc, random: () => number = Math.random): Doc {
  if (d.order.length < 2) return d;
  const order = [...d.order];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (order.every((id, i) => id === d.order[i])) order.push(order.shift() as string);
  return { ...d, order };
}

/** Every photo any composition, or any step of undo, still needs. */
export function photosInUse(h: History): Set<string> {
  const ids = new Set<string>();
  for (const p of [...h.past, h.present, ...h.future]) {
    for (const d of p.docs) {
      d.order.forEach((id) => ids.add(id));
      if (d.background?.photoId) ids.add(d.background.photoId);
    }
  }
  return ids;
}
