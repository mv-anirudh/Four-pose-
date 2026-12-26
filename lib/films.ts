import { clamp, ctx2d, makeCanvas } from './canvas';
import type { FilmKey, Look } from './types';

/**
 * A film is a set of numbers for a chemical print: colour, contrast, a lifted black (fade),
 * separate tints for shadows and highlights, and bloom, the glow bright areas leave on cheap film.
 */
export interface Film {
  label: string;
  sat: number;
  con: number;
  bri: number;
  fade: number;
  shadow: [number, number, number];
  light: [number, number, number];
  bloom: number;
  /** The grain, dark corners and light leak this film comes with. */
  grain: number;
  vignette: number;
  leak: number;
}

const ONE: [number, number, number] = [1, 1, 1];

export const FILMS: Record<FilmKey, Film> = {
  none: { label: 'As shot', sat: 1, con: 1, bri: 1, fade: 0, shadow: ONE, light: ONE, bloom: 0, grain: 0, vignette: 0, leak: 0 },
  golden: { label: 'Golden hour', sat: 1.08, con: 1.06, bri: 1.04, fade: 0.05, shadow: [1.04, 0.98, 0.88], light: [1.07, 1.01, 0.86], bloom: 0.12, grain: 0.25, vignette: 0.2, leak: 0.1 },
  glasshouse: { label: 'Glasshouse', sat: 0.86, con: 0.98, bri: 1.03, fade: 0.08, shadow: [0.9, 1.05, 1.0], light: [0.99, 1.03, 0.94], bloom: 0.08, grain: 0.22, vignette: 0.12, leak: 0 },
  silver: { label: 'Silver', sat: 0, con: 1.25, bri: 1.02, fade: 0.04, shadow: ONE, light: [1.01, 1, 0.97], bloom: 0.08, grain: 0.4, vignette: 0.35, leak: 0 },
  disposable: { label: 'Disposable', sat: 1.2, con: 1.18, bri: 1.06, fade: 0.06, shadow: [0.92, 1.0, 1.1], light: [1.05, 1.01, 0.9], bloom: 0.1, grain: 0.5, vignette: 0.4, leak: 0.35 },
  flashbulb: { label: 'Flashbulb', sat: 0.92, con: 1.34, bri: 1.13, fade: 0.02, shadow: [0.94, 0.97, 1.08], light: [1.02, 1.02, 0.98], bloom: 0.26, grain: 0.35, vignette: 0.6, leak: 0 },
  faded: { label: "Faded '74", sat: 0.7, con: 0.92, bri: 1.04, fade: 0.14, shadow: [1.08, 0.98, 0.9], light: [1.05, 1, 0.87], bloom: 0.1, grain: 0.3, vignette: 0.2, leak: 0.25 },
  sepia: { label: 'Sepia', sat: 0, con: 1.1, bri: 1.04, fade: 0.08, shadow: [1.14, 0.95, 0.74], light: [1.07, 0.97, 0.8], bloom: 0.08, grain: 0.35, vignette: 0.4, leak: 0 },
  sugar: { label: 'Sugar', sat: 0.82, con: 0.84, bri: 1.13, fade: 0.12, shadow: [1.06, 0.98, 1.1], light: [1.04, 0.99, 1.01], bloom: 0.34, grain: 0.12, vignette: 0, leak: 0.12 },
  lateshow: { label: 'Late show', sat: 0.88, con: 1.22, bri: 0.92, fade: 0.03, shadow: [0.78, 1.0, 1.16], light: [1.1, 1.0, 0.84], bloom: 0.24, grain: 0.3, vignette: 0.5, leak: 0 },
  rosewater: { label: 'Rosewater', sat: 0.88, con: 0.95, bri: 1.06, fade: 0.08, shadow: [1.1, 0.95, 1.0], light: [1.05, 0.98, 0.95], bloom: 0.28, grain: 0.18, vignette: 0.12, leak: 0.1 },
  drugstore: { label: 'Drugstore', sat: 0.8, con: 1, bri: 1, fade: 0.1, shadow: [0.92, 1.04, 1.06], light: [0.98, 1.03, 0.98], bloom: 0.05, grain: 0.35, vignette: 0.3, leak: 0.15 },
  carnival: { label: 'Carnival', sat: 1.35, con: 1.15, bri: 1, fade: 0.02, shadow: [1.04, 0.97, 1.0], light: [1.04, 1.01, 0.94], bloom: 0.08, grain: 0.25, vignette: 0.25, leak: 0.2 },
};

export const FILM_KEYS: FilmKey[] = [
  'silver', 'golden', 'rosewater', 'faded', 'glasshouse', 'disposable', 'flashbulb', 'sepia', 'sugar', 'lateshow', 'drugstore', 'carnival', 'none',
];

/** A film with its own grain, corners and leak, and everything else at rest. */
export function lookFor(film: FilmKey): Look {
  const f = FILMS[film];
  return { film, amount: 1, brightness: 0, contrast: 0, warmth: 0, fade: 0, grain: f.grain, vignette: f.vignette, leak: f.leak, wear: 0 };
}

export function gradeKey(l: Look): string {
  return [l.film, l.amount, l.brightness, l.contrast, l.warmth, l.fade].join(',');
}

function isPlain(l: Look): boolean {
  return (l.film === 'none' || l.amount === 0) && !l.brightness && !l.contrast && !l.warmth && !l.fade;
}

/** One lookup curve per colour channel, so the per-pixel loop stays a few table reads. */
export function curves(l: Look): { sat: number; r: Uint8ClampedArray; g: Uint8ClampedArray; b: Uint8ClampedArray } {
  const f = FILMS[l.film];
  const a = l.amount;
  const lerp = (from: number, to: number) => from + (to - from) * a;
  const con = lerp(1, f.con) * (1 + l.contrast * 0.45);
  const bri = lerp(1, f.bri) * (1 + l.brightness * 0.4);
  const fade = clamp(lerp(0, f.fade) + l.fade * 0.28, 0, 0.6);
  const warm = [1 + l.warmth * 0.12, 1 + l.warmth * 0.015, 1 - l.warmth * 0.14];
  const make = (ch: 0 | 1 | 2) => {
    const t = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i++) {
      const u = i / 255;
      const tint = lerp(1, f.shadow[ch] + (f.light[ch] - f.shadow[ch]) * u);
      const v = ((i - 128) * con + 128) * bri * tint * warm[ch];
      // Lifting the blacks by channel tint keeps faded shadows coloured, as on an old print.
      t[i] = v * (1 - fade) + 140 * fade * (0.5 + tint * 0.5);
    }
    return t;
  };
  return { sat: lerp(1, f.sat), r: make(0), g: make(1), b: make(2) };
}

/**
 * Develops a whole photo at the given size. The result does not depend on the size,
 * so the small preview and the large export come out the same colour.
 */
export function grade(source: CanvasImageSource, w: number, h: number, look: Look): HTMLCanvasElement {
  const c = makeCanvas(w, h);
  const x = ctx2d(c, { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  x.drawImage(source, 0, 0, c.width, c.height);
  if (isPlain(look)) return c;

  const img = x.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const { sat, r: R, g: G, b: B } = curves(look);
  const clip = new Uint8ClampedArray(3);
  for (let i = 0; i < d.length; i += 4) {
    const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    clip[0] = l + (d[i] - l) * sat;
    clip[1] = l + (d[i + 1] - l) * sat;
    clip[2] = l + (d[i + 2] - l) * sat;
    d[i] = R[clip[0]];
    d[i + 1] = G[clip[1]];
    d[i + 2] = B[clip[2]];
  }
  x.putImageData(img, 0, 0);

  const bloom = FILMS[look.film].bloom * look.amount;
  if (bloom > 0) {
    // Shrinking to a few pixels and growing back is a blur that works in every browser.
    const s = 36 / Math.max(c.width, c.height);
    const step = makeCanvas(c.width * s * 4, c.height * s * 4);
    const sx = ctx2d(step);
    sx.drawImage(c, 0, 0, step.width, step.height);
    const small = makeCanvas(c.width * s, c.height * s);
    const mx = ctx2d(small);
    mx.drawImage(step, 0, 0, small.width, small.height);
    sx.imageSmoothingQuality = 'high';
    sx.drawImage(small, 0, 0, step.width, step.height);
    x.globalCompositeOperation = 'soft-light';
    x.globalAlpha = Math.min(1, bloom * 1.6);
    x.drawImage(step, 0, 0, c.width, c.height);
    x.globalCompositeOperation = 'screen';
    x.globalAlpha = bloom * 0.55;
    x.drawImage(step, 0, 0, c.width, c.height);
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-over';
  }
  return c;
}
