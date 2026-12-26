import { canvasToBlob, ctx2d, makeCanvas, release, todayISO } from './canvas';
import { grade } from './films';
import { paintScene, type PaintSource } from './paint';
import { openImage } from './photos';
import { buildScene, cropFor, photoAt, placePhoto } from './scene';
import { loadFonts } from './text';
import type { Doc, Photo, Scene } from './types';

export type FileKind = 'png' | 'jpeg';
/** image: the whole picture. cutout: the prints on a see-through ground. sheet: two strips on 4 by 6 paper. */
export type OutputKind = 'image' | 'cutout' | 'sheet';

export interface Output {
  blob: Blob;
  name: string;
  w: number;
  h: number;
}

/** Canvas pixels per scene unit. Social images are already at Instagram's size; a strip prints at 600 dpi. */
export function exportScale(doc: Doc): number {
  return doc.format === 'strip' ? 2 : 1;
}

/** Opens and develops each photo at the size this picture needs, one after another. */
async function fullSource(scene: Scene, doc: Doc, photos: ReadonlyMap<string, Photo>, px: number): Promise<PaintSource & { free: () => void }> {
  const need = new Map<string, number>();
  for (const el of scene.els) {
    if (el.kind !== 'print') continue;
    for (const win of el.windows) {
      const id = photoAt(doc, win.slot);
      const p = id ? photos.get(id) : undefined;
      if (!id || !p) continue;
      const crop = cropFor(doc, win.slot, p);
      const placed = placePhoto(win, p, crop);
      const longest = Math.max(placed.dw, placed.dh) * el.scale * px;
      need.set(id, Math.max(need.get(id) ?? 0, longest));
    }
  }
  if (scene.background.photoId && !need.has(scene.background.photoId)) need.set(scene.background.photoId, 400);

  const made = new Map<string, HTMLCanvasElement>();
  for (const [id, longest] of need) {
    const p = photos.get(id);
    if (!p) continue;
    const k = Math.min(1, longest / Math.max(p.w, p.h));
    const img = await openImage(p.blob);
    made.set(id, grade(img, p.w * k, p.h * k, doc.look));
  }
  return {
    photo: (id) => made.get(id) ?? null,
    size: (id) => photos.get(id) ?? null,
    free: () => made.forEach(release),
  };
}

async function paintDoc(doc: Doc, photos: ReadonlyMap<string, Photo>, px: number, bare: boolean): Promise<HTMLCanvasElement> {
  const scene = buildScene(doc);
  await loadFonts([scene]);
  const src = await fullSource(scene, doc, photos, px);
  try {
    // A cut-out strip gets a little room, so stickers that hang over its edge stay whole.
    const room = bare && doc.format === 'strip' ? 60 : 0;
    const c = makeCanvas((scene.W + room * 2) * px, (scene.H + room * 2) * px);
    const ctx = ctx2d(c);
    if (!room) {
      paintScene(ctx, scene, doc, doc.look, src, px, { bare, once: true });
      return c;
    }
    const moved: Scene = { ...scene, els: scene.els.map((el) => ({ ...el, x: el.x + room, y: el.y + room })) };
    paintScene(ctx, moved, doc, doc.look, src, px, { bare, once: true });
    return c;
  } finally {
    src.free();
  }
}

/** Two copies side by side on 4 by 6 inch paper at 300 dpi, the way a booth prints them. */
function sheet(strip: HTMLCanvasElement): HTMLCanvasElement {
  const c = makeCanvas(1200, 1800);
  const x = ctx2d(c);
  x.fillStyle = '#ffffff';
  x.fillRect(0, 0, 1200, 1800);
  x.imageSmoothingQuality = 'high';
  const narrow = strip.width / strip.height < 0.5;
  const boxes = narrow ? [0, 600] : [0];
  const bw = narrow ? 600 : 1200;
  for (const bx of boxes) {
    const k = Math.min((bw - 24) / strip.width, 1776 / strip.height);
    const w = strip.width * k;
    const h = strip.height * k;
    x.drawImage(strip, bx + (bw - w) / 2, (1800 - h) / 2, w, h);
  }
  if (narrow) {
    x.strokeStyle = '#c9c3b4';
    x.lineWidth = 2;
    x.setLineDash([10, 12]);
    x.beginPath();
    x.moveTo(600, 0);
    x.lineTo(600, 1800);
    x.stroke();
  }
  return c;
}

export async function makeOutput(doc: Doc, photos: ReadonlyMap<string, Photo>, kind: OutputKind, file: FileKind, index = 0): Promise<Output> {
  const type: FileKind = kind === 'cutout' ? 'png' : file;
  let c = await paintDoc(doc, photos, exportScale(doc), kind === 'cutout');
  if (kind === 'sheet') {
    const s = sheet(c);
    release(c);
    c = s;
  }
  try {
    const blob = await canvasToBlob(c, type === 'png' ? 'image/png' : 'image/jpeg');
    const what = kind === 'image' ? doc.format : kind;
    return { blob, w: c.width, h: c.height, name: `four-poses-${what}-${todayISO()}${index ? `-${index + 1}` : ''}.${type === 'png' ? 'png' : 'jpg'}` };
  } finally {
    release(c);
  }
}
