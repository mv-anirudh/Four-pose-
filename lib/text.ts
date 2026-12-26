import { ctx2d, makeCanvas } from './canvas';
import type { FontKey, Scene, TextEl } from './types';

interface Face {
  label: string;
  css: (px: number) => string;
  /** Line height that suits the face. */
  leading: number;
}

export const FONTS: Record<FontKey, Face> = {
  hand: { label: 'Handwritten', css: (px) => `600 ${px}px "Caveat", "Segoe Script", cursive`, leading: 0.95 },
  letter: { label: 'Love letter', css: (px) => `400 ${px}px "Homemade Apple", "Segoe Script", cursive`, leading: 1.55 },
  script: { label: 'Diner script', css: (px) => `400 ${px}px "Yellowtail", "Brush Script MT", cursive`, leading: 1.05 },
  type: { label: 'Typewriter', css: (px) => `400 ${px}px "Special Elite", "Courier New", monospace`, leading: 1.3 },
  editorial: { label: 'Magazine', css: (px) => `italic 400 ${px}px "Bodoni Moda", "Didot", "Times New Roman", serif`, leading: 1.0 },
  marquee: { label: 'Picture house', css: (px) => `400 ${px}px "Limelight", "Georgia", serif`, leading: 1.08 },
  sign: { label: 'Booth sign', css: (px) => `400 ${px}px "Bungee", "Arial Black", sans-serif`, leading: 1.02 },
  plain: { label: 'Plain', css: (px) => `600 ${px}px "Bricolage Grotesque", "Segoe UI", sans-serif`, leading: 1.15 },
};

export const FONT_KEYS = Object.keys(FONTS) as FontKey[];

export interface TextBlock {
  lines: string[];
  size: number;
  leading: number;
  w: number;
  h: number;
}

let measurer: CanvasRenderingContext2D | null = null;
function measure(): CanvasRenderingContext2D {
  measurer ??= ctx2d(makeCanvas(8, 8));
  return measurer;
}

/** Breaks words into lines no wider than max. Line breaks the person typed are kept. */
export function wrap(text: string, max: number, width: (s: string) => number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && width(next) > max) {
        out.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    out.push(line);
  }
  return out;
}

/** Fits text into its width and line count, shrinking it when it must. */
export function layoutText(el: Pick<TextEl, 'text' | 'font' | 'size' | 'maxW' | 'maxLines' | 'leading'>): TextBlock {
  const ctx = measure();
  const face = FONTS[el.font];
  let size = el.size;
  let lines: string[] = [];
  let w = 0;
  for (let i = 0; i < 40; i++) {
    ctx.font = face.css(size);
    lines = wrap(el.text, el.maxW, (s) => ctx.measureText(s).width);
    w = Math.max(1, ...lines.map((l) => ctx.measureText(l).width));
    if ((w <= el.maxW && lines.length <= el.maxLines) || size <= 14) break;
    size *= 0.94;
  }
  const leading = size * (el.leading ?? face.leading);
  return { lines, size, leading, w, h: leading * lines.length };
}

const ready = new Set<string>();

/** Loads every face a scene uses. Resolves true when something new arrived and the scene needs drawing again. */
export async function loadFonts(scenes: Scene[]): Promise<boolean> {
  const need = new Set<FontKey>();
  for (const s of scenes) {
    for (const el of s.els) {
      if (el.kind === 'text') need.add(el.font);
      if (el.kind === 'print') el.labels.forEach((l) => need.add(l.font));
      if (el.kind === 'sticker') {
        need.add('hand');
        if (el.sticker.startsWith('mark')) need.add('sign').add('type');
        if (el.sticker === 'stamp' || el.sticker === 'postmark' || el.sticker === 'ticket' || el.sticker === 'filmmark') need.add('type');
      }
    }
  }
  return loadFaces([...need]);
}

export async function loadFaces(keys: FontKey[]): Promise<boolean> {
  const missing = keys.filter((k) => !ready.has(k));
  if (!missing.length || !document.fonts) return false;
  await Promise.all(
    missing.map(async (k) => {
      try {
        await document.fonts.load(FONTS[k].css(40), 'Four Poses 1962');
      } catch {
        // The fallback face is still readable.
      }
      ready.add(k);
    }),
  );
  return true;
}
