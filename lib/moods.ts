import { paletteFrom } from './backgrounds';
import { ctx2d, luminance } from './canvas';
import { lookFor } from './films';
import { shufflePhotos } from './project';
import { TEMPLATE_KEYS, TEMPLATES } from './templates';
import type { Doc, Edit, FilmKey, Photo, TemplateKey } from './types';

/** A mood sets film, background and paper together, over whichever template is in use. */
export interface Mood {
  key: string;
  label: string;
  film: FilmKey;
  background: string;
  paper: string;
}

export const MOODS: Mood[] = [
  { key: 'loveletter', label: 'Love letter', film: 'rosewater', background: 'blush', paper: '#fbf8f1' },
  { key: 'lobby', label: 'Lobby, 1962', film: 'silver', background: 'curtain', paper: '#efe9dc' },
  { key: 'lateshow', label: 'Late show', film: 'lateshow', background: 'cinema', paper: '#efe9dc' },
  { key: 'summer', label: "Summer '74", film: 'faded', background: 'butter', paper: '#fbf8f1' },
  { key: 'sunday', label: 'Sunday paper', film: 'sepia', background: 'aged', paper: '#f4ead4' },
  { key: 'icecream', label: 'Ice cream', film: 'sugar', background: 'peach', paper: '#fffaf3' },
  { key: 'garden', label: 'Garden party', film: 'glasshouse', background: 'ginghamgreen', paper: '#fbf8f1' },
  { key: 'redwine', label: 'Red wine', film: 'flashbulb', background: 'wine', paper: '#f4e8d8' },
];

/** Colours picked for the old background may vanish on the new one, so let them go. */
export function dropColours(d: Doc): Doc['edits'] {
  const next: Record<string, Edit> = {};
  for (const [k, e] of Object.entries(d.edits)) {
    if (!e.color) {
      next[k] = e;
      continue;
    }
    const rest = { ...e };
    delete rest.color;
    next[k] = rest;
  }
  return next;
}

export function applyMood(d: Doc, m: Mood): Doc {
  return { ...d, look: lookFor(m.film), lookPicked: true, background: { key: m.background }, paper: m.paper, edits: dropColours(d) };
}

function suits(t: TemplateKey, n: number): boolean {
  return TEMPLATES[t].min <= Math.max(n, 1) && TEMPLATES[t].max >= Math.min(n, 3);
}

function pick<T>(list: T[], random: () => number): T {
  return list[Math.floor(random() * list.length)];
}

/** A different template that fits the photo count, half the time in a fresh mood, with the photos shuffled. */
export function surprise(d: Doc, random: () => number = Math.random): Doc {
  const fits = TEMPLATE_KEYS.filter((t) => t !== d.template && suits(t, d.order.length));
  const template = pick(fits.length ? fits : TEMPLATE_KEYS, random);
  const fresh: Doc = {
    ...d,
    template,
    format: d.format === 'strip' ? 'story' : d.format,
    look: lookFor(TEMPLATES[template].film),
    lookPicked: false,
    background: null,
    paper: null,
  };
  const shuffled = shufflePhotos(fresh, random);
  return random() < 0.5 ? shuffled : { ...applyMood(shuffled, pick(MOODS, random)), lookPicked: false };
}

export function photoPalette(photos: Photo[]): string[] {
  const all: number[] = [];
  for (const p of photos.slice(0, 6)) {
    const c = p.tiny;
    const d = ctx2d(c).getImageData(0, 0, c.width, c.height).data;
    for (let i = 0; i < d.length; i += 4 * 7) all.push(d[i], d[i + 1], d[i + 2], 255);
  }
  return paletteFrom(new Uint8ClampedArray(all));
}

export interface Reading {
  light: number;
  colour: number;
  warmth: number;
  green: number;
}

/** A rough reading of a set of photos: how bright, how colourful, how warm. */
export function readPhotos(pixels: Uint8ClampedArray): Reading {
  let light = 0;
  let colour = 0;
  let warmth = 0;
  let green = 0;
  let n = 0;
  for (let i = 0; i < pixels.length; i += 28) {
    const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
    light += 0.299 * r + 0.587 * g + 0.114 * b;
    colour += Math.max(r, g, b) - Math.min(r, g, b);
    warmth += r - b;
    green += g - (r + b) / 2;
    n++;
  }
  n = Math.max(1, n) * 255;
  return { light: light / n, colour: colour / n, warmth: warmth / n, green: green / n };
}

export function filmFor(r: Reading): FilmKey {
  if (r.colour < 0.08) return 'silver';
  if (r.light < 0.3) return 'flashbulb';
  if (r.green > 0.04) return 'glasshouse';
  if (r.warmth > 0.12) return 'golden';
  if (r.warmth < -0.03) return 'drugstore';
  return 'rosewater';
}

/** Chooses a film and a background colour that suit the photos themselves. */
export function matchPhotos(d: Doc, photos: Photo[]): Doc {
  if (!photos.length) return d;
  const px: number[] = [];
  for (const p of photos.slice(0, 6)) {
    const data = ctx2d(p.tiny).getImageData(0, 0, p.tiny.width, p.tiny.height).data;
    for (let i = 0; i < data.length; i += 28) px.push(data[i], data[i + 1], data[i + 2], 255);
  }
  const reading = readPhotos(new Uint8ClampedArray(px));
  const colours = photoPalette(photos);
  // Dark photos sit well on a deep tone, bright ones on a pale paper.
  const hex = reading.light < 0.36 ? colours[3] : colours[0];
  return {
    ...d,
    look: lookFor(filmFor(reading)),
    lookPicked: true,
    background: { key: 'colour', hex },
    paper: luminance(hex) > 0.6 ? '#fffdf8' : '#f4ead9',
    edits: dropColours(d),
  };
}
