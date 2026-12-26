/* Small helpers shared by the drawing code. No React in here. */

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export function ctx2d(c: HTMLCanvasElement, opts?: CanvasRenderingContext2DSettings): CanvasRenderingContext2D {
  const ctx = c.getContext('2d', opts);
  if (!ctx) throw new Error('Canvas is not available in this browser.');
  return ctx;
}

/** Gives a canvas's memory back right away. Safari otherwise holds on to it for a while. */
export function release(c: HTMLCanvasElement): void {
  c.width = 0;
  c.height = 0;
}

export function clamp(v: number, a: number, b: number): number {
  return Math.min(b, Math.max(a, v));
}

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** Repeatable random numbers, so the preview and the export get the same dust and confetti. */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

export function todayISO(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function dateParts(iso: string): { y: string; m: number; d: string } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return null;
  return { y: m[1], m: Number(m[2]) - 1, d: m[3] };
}

/** 14 FEB 2026 */
export function stampDate(iso: string): string {
  const p = dateParts(iso);
  return p ? `${p.d} ${MONTHS[p.m].slice(0, 3).toUpperCase()} ${p.y}` : '';
}

/** 14 February 2026 */
export function longDate(iso: string): string {
  const p = dateParts(iso);
  return p ? `${Number(p.d)} ${MONTHS[p.m]} ${p.y}` : '';
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const p = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${p(r)}${p(g)}${p(b)}`;
}

/** Moves a colour towards another by t. */
export function mix(a: string, b: string, t: number): string {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
}

export function luminance(hex: string): number {
  const f = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function contrast(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export function isDark(hex: string): boolean {
  return luminance(hex) < 0.22;
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: 'image/png' | 'image/jpeg' = 'image/png', quality = 0.93): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The image could not be made.'))), type, quality);
  });
}

let noise: HTMLCanvasElement | null = null;

/** One tile of film noise. Drawn as a pattern in scene units, it looks the same at every export size. */
export function noiseTile(): HTMLCanvasElement {
  if (noise) return noise;
  const c = makeCanvas(256, 256);
  const x = ctx2d(c);
  const img = x.createImageData(256, 256);
  const rand = rng(90210);
  for (let i = 0; i < img.data.length; i += 4) {
    // Two throws add up to a softer, more film-like spread than one.
    const v = 128 + (rand() + rand() - 1) * 127;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  noise = c;
  return c;
}
