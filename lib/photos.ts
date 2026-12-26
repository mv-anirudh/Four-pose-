import { canvasToBlob, ctx2d, makeCanvas, newId, release } from './canvas';
import { grade, gradeKey } from './films';
import type { PaintSource } from './paint';
import type { Look, Photo, Quality } from './types';

/**
 * Photos are kept as compressed blobs with small canvases for the screen. Only an export opens
 * the full-size image, one at a time, so twelve phone photos don't fill the browser's memory.
 */
const FULL = 2400;
const PREVIEW = 960;
const TINY = 220;

export async function photoFromSource(source: CanvasImageSource, w: number, h: number, id = newId()): Promise<Photo> {
  const k = Math.min(1, FULL / Math.max(w, h));
  const full = makeCanvas(w * k, h * k);
  const x = ctx2d(full);
  x.imageSmoothingQuality = 'high';
  // JPEG has no transparency, so see-through images get paper behind them instead of black.
  x.fillStyle = '#fbf8f1';
  x.fillRect(0, 0, full.width, full.height);
  x.drawImage(source, 0, 0, full.width, full.height);
  try {
    const blob = await canvasToBlob(full, 'image/jpeg', 0.92);
    return fromCanvas(id, blob, full);
  } finally {
    release(full);
  }
}

function fromCanvas(id: string, blob: Blob, source: CanvasImageSource & { width: number; height: number }): Photo {
  const { width: w, height: h } = source;
  return { id, blob, w, h, preview: shrink(source, w, h, PREVIEW), tiny: shrink(source, w, h, TINY) };
}

function shrink(source: CanvasImageSource, w: number, h: number, side: number): HTMLCanvasElement {
  const k = Math.min(1, side / Math.max(w, h));
  const c = makeCanvas(w * k, h * k);
  const x = ctx2d(c);
  x.imageSmoothingQuality = 'high';
  x.drawImage(source, 0, 0, c.width, c.height);
  return c;
}

export function openImage(blob: Blob | string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = typeof blob === 'string' ? blob : URL.createObjectURL(blob);
    const done = () => {
      if (typeof blob !== 'string') URL.revokeObjectURL(url);
    };
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      // Decode before drawing, so a large photo doesn't freeze the page.
      const ready = img.decode ? img.decode().catch(() => undefined) : Promise.resolve();
      void ready.then(() => {
        done();
        resolve(img);
      });
    };
    img.onerror = () => {
      done();
      reject(new Error('unreadable'));
    };
    img.src = url;
  });
}

export async function loadFile(file: Blob): Promise<Photo> {
  const img = await openImage(file);
  if (!img.naturalWidth) throw new Error('unreadable');
  return photoFromSource(img, img.naturalWidth, img.naturalHeight);
}

/** Rebuilds a saved photo from its blob. */
export async function restorePhoto(id: string, blob: Blob): Promise<Photo> {
  const img = await openImage(blob);
  return fromCanvas(id, blob, Object.assign(img, { width: img.naturalWidth, height: img.naturalHeight }));
}

/* ---------- Developed photos for the screen ---------- */

const developed = new Map<string, HTMLCanvasElement>();
const KEEP = 150;

function develop(photo: Photo, look: Look, quality: Quality): HTMLCanvasElement {
  const key = `${photo.id}|${quality}|${gradeKey(look)}`;
  const hit = developed.get(key);
  if (hit) {
    developed.delete(key);
    developed.set(key, hit);
    return hit;
  }
  const from = quality === 'tiny' ? photo.tiny : photo.preview;
  const made = grade(from, from.width, from.height, look);
  developed.set(key, made);
  trim(quality);
  return made;
}

/** Keeps the newest prints: many small ones, but only two sets of large ones. */
function trim(quality: Quality): void {
  const mark = `|${quality}|`;
  const keys = [...developed.keys()].filter((k) => k.includes(mark));
  const max = quality === 'tiny' ? KEEP : 26;
  for (const k of keys.slice(0, Math.max(0, keys.length - max))) {
    const c = developed.get(k);
    developed.delete(k);
    if (c) release(c);
  }
}

export function forget(ids: Iterable<string>): void {
  for (const id of ids) {
    for (const k of developed.keys()) {
      if (!k.startsWith(`${id}|`)) continue;
      const c = developed.get(k);
      developed.delete(k);
      if (c) release(c);
    }
  }
}

export function screenSource(photos: ReadonlyMap<string, Photo>, look: Look, quality: Quality): PaintSource {
  return {
    photo: (id) => {
      const p = photos.get(id);
      return p ? develop(p, look, quality) : null;
    },
    size: (id) => photos.get(id) ?? null,
  };
}
