import { BACKGROUNDS, grainOver } from './backgrounds';
import { ctx2d, isDark, makeCanvas, noiseTile, release, rng } from './canvas';
import { cropFor, photoAt, placePhoto } from './scene';
import { drawSticker } from './stickers';
import { FONTS, layoutText } from './text';
import type { Doc, Look, PhotoWindow, PrintEl, Scene, StickerEl, TextEl } from './types';

/* Draws a scene. The editor, the thumbnails and every export all come through paintScene(). */

type Ctx = CanvasRenderingContext2D;

export interface PaintSource {
  /** The developed photo, at whatever size suits this drawing. */
  photo: (id: string) => HTMLCanvasElement | null;
  /** The photo as it was added, for a photo background. */
  size: (id: string) => { w: number; h: number } | null;
}

export interface PaintOptions {
  /** Leave the background out, for a cut-out with a see-through ground. */
  bare?: boolean;
  /** Skip caching, for one-off large drawings. */
  once?: boolean;
  /** Draw as if this slot were lifted out, while it is being dragged. */
  lifted?: number | null;
}

/** Draws at `px` canvas pixels per scene unit. The context must not be transformed. */
export function paintScene(ctx: Ctx, scene: Scene, doc: Doc, look: Look, src: PaintSource, px: number, opts: PaintOptions = {}): void {
  ctx.save();
  ctx.scale(px, px);
  ctx.imageSmoothingQuality = 'high';
  if (!opts.bare) paintBackground(ctx, scene, src, px, opts.once ?? false);
  for (const el of scene.els) {
    ctx.save();
    if (el.kind === 'decor') el.draw(ctx);
    else {
      ctx.translate(el.x, el.y);
      ctx.rotate(el.rot);
      ctx.scale(el.scale, el.scale);
      if (el.kind === 'print') paintPrint(ctx, el, doc, look, src, px, opts.lifted ?? null);
      else if (el.kind === 'text') paintText(ctx, el, px);
      else paintSticker(ctx, el, px);
    }
    ctx.restore();
  }
  ctx.restore();
}

/* ---------- Background ---------- */

const bgCache = new Map<string, HTMLCanvasElement>();

function paintBackground(ctx: Ctx, scene: Scene, src: PaintSource, px: number, once: boolean): void {
  const { background: b, W, H } = scene;
  if (b.key === 'photo' && b.photoId) {
    const img = src.photo(b.photoId);
    if (img) {
      paintPhotoGround(ctx, img, W, H);
      return;
    }
  }
  const def = BACKGROUNDS[b.key];
  if (!def) {
    ctx.fillStyle = b.hex ?? '#efe6d3';
    ctx.fillRect(0, 0, W, H);
    grainOver(ctx, W, H, 0.16);
    return;
  }
  if (once) {
    ctx.save();
    def.draw(ctx, W, H);
    ctx.restore();
    return;
  }
  const w = Math.round(W * px);
  const h = Math.round(H * px);
  const key = `${b.key}|${w}|${h}`;
  let c = bgCache.get(key);
  if (!c) {
    c = makeCanvas(w, h);
    const x = ctx2d(c);
    x.scale(px, px);
    def.draw(x, W, H);
    bgCache.set(key, c);
    if (bgCache.size > 24) {
      const [old, canvas] = bgCache.entries().next().value as [string, HTMLCanvasElement];
      bgCache.delete(old);
      release(canvas);
    }
  }
  ctx.drawImage(c, 0, 0, W, H);
}

/** A photo as the ground: blurred by shrinking it, then darkened so words and prints stand out. */
function paintPhotoGround(ctx: Ctx, img: HTMLCanvasElement, W: number, H: number): void {
  const tiny = makeCanvas(28, Math.round((28 * H) / W));
  const t = ctx2d(tiny);
  const fit = Math.max(tiny.width / img.width, tiny.height / img.height) * 1.1;
  const w = img.width * fit;
  const h = img.height * fit;
  t.imageSmoothingQuality = 'high';
  t.drawImage(img, (tiny.width - w) / 2, (tiny.height - h) / 2, w, h);
  const mid = makeCanvas(tiny.width * 5, tiny.height * 5);
  const m = ctx2d(mid);
  m.imageSmoothingQuality = 'high';
  m.drawImage(tiny, 0, 0, mid.width, mid.height);
  ctx.drawImage(mid, 0, 0, W, H);
  ctx.fillStyle = 'rgba(24, 14, 10, 0.42)';
  ctx.fillRect(0, 0, W, H);
  grainOver(ctx, W, H, 0.25);
}

/* ---------- Prints ---------- */

/** Traces a window or its paper. `grow` pushes the outline outwards. */
function shapePath(ctx: Ctx, w: PhotoWindow, grow = 0): void {
  const x = w.x - grow;
  const y = w.y - grow;
  const W = w.w + grow * 2;
  const H = w.h + grow * 2;
  ctx.beginPath();
  if (w.shape === 'oval') {
    ctx.ellipse(x + W / 2, y + H / 2, W / 2, H / 2, 0, 0, Math.PI * 2);
  } else if (w.shape === 'arch') {
    const r = Math.min(W / 2, H);
    ctx.moveTo(x, y + H);
    ctx.lineTo(x, y + r);
    ctx.arc(x + W / 2, y + r, W / 2, Math.PI, 0);
    ctx.lineTo(x + W, y + H);
    ctx.closePath();
  } else if (w.shape === 'heart') {
    const p = (px: number, py: number): [number, number] => [x + px * W, y + py * H];
    ctx.moveTo(...p(0.5, 1));
    ctx.bezierCurveTo(...p(0.36, 0.86), ...p(0, 0.62), ...p(0, 0.3));
    ctx.bezierCurveTo(...p(0, 0.1), ...p(0.14, 0), ...p(0.27, 0));
    ctx.bezierCurveTo(...p(0.38, 0), ...p(0.47, 0.07), ...p(0.5, 0.18));
    ctx.bezierCurveTo(...p(0.53, 0.07), ...p(0.62, 0), ...p(0.73, 0));
    ctx.bezierCurveTo(...p(0.86, 0), ...p(1, 0.1), ...p(1, 0.3));
    ctx.bezierCurveTo(...p(1, 0.62), ...p(0.64, 0.86), ...p(0.5, 1));
    ctx.closePath();
  } else {
    ctx.rect(x, y, W, H);
  }
}

/** The wavy cut edge of a 1950s snapshot. */
function deckle(ctx: Ctx, w: number, h: number): void {
  const step = 13;
  const d = 2.6;
  ctx.beginPath();
  const side = (x0: number, y0: number, x1: number, y1: number, nx: number, ny: number, first: boolean) => {
    const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const o = Math.sin(i * 2.1) * d * 0.5 + (i % 2 ? d : 0);
      const x = x0 + (x1 - x0) * t + nx * o;
      const y = y0 + (y1 - y0) * t + ny * o;
      if (first && i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  };
  side(0, 0, w, 0, 0, 1, true);
  side(w, 0, w, h, -1, 0, false);
  side(w, h, 0, h, 0, -1, false);
  side(0, h, 0, 0, 1, 0, false);
  ctx.closePath();
}

function paintPrint(ctx: Ctx, el: PrintEl, doc: Doc, look: Look, src: PaintSource, px: number, lifted: number | null): void {
  ctx.translate(-el.w / 2, -el.h / 2);

  if (el.style !== 'bare') {
    ctx.save();
    if (el.shadow) {
      ctx.shadowColor = `rgba(18, 8, 4, ${0.36 * el.shadow})`;
      ctx.shadowBlur = 26 * px * el.scale;
      ctx.shadowOffsetY = 10 * px * el.scale;
    }
    ctx.fillStyle = el.paper;
    if (el.style === 'scallop') {
      // Round dots spaced along the outline make a paper-lace edge on any shape.
      const win = el.windows[0];
      const border = win.x;
      const r = border * 0.8;
      shapePath(ctx, win, border * 0.45);
      ctx.fill();
      ctx.strokeStyle = el.paper;
      ctx.lineCap = 'round';
      ctx.lineWidth = r * 1.5;
      ctx.setLineDash([0.01, r * 1.28]);
      ctx.shadowBlur *= 0.5;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.shadowColor = 'transparent';
      ctx.fill();
      ctx.lineCap = 'butt';
      ctx.lineWidth = 2;
      ctx.strokeStyle = isDark(el.paper) ? 'rgba(255,255,255,.35)' : 'rgba(142,31,43,.35)';
      shapePath(ctx, win, border * 0.5);
      ctx.setLineDash([7, 8]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (el.style === 'deckle') {
      deckle(ctx, el.w, el.h);
      ctx.fill();
    } else {
      ctx.fillRect(0, 0, el.w, el.h);
    }
    ctx.restore();
  }

  if (el.style === 'film') paintSprockets(ctx, el);

  for (const win of el.windows) paintWindow(ctx, win, doc, look, src, px * el.scale, win.slot === lifted);

  const dark = isDark(el.paper);
  for (const l of el.labels) {
    const block = layoutText({ text: l.text, font: l.font, size: l.size, maxW: l.maxW, maxLines: 1 });
    ctx.font = FONTS[l.font].css(block.size);
    ctx.fillStyle = l.color ?? (dark ? '#efe9dc' : '#1b1a17');
    ctx.globalAlpha = l.alpha ?? 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    block.lines.forEach((line, i) => ctx.fillText(line, l.x, l.y + (i - (block.lines.length - 1) / 2) * block.leading));
    ctx.globalAlpha = 1;
  }
}

function paintSprockets(ctx: Ctx, el: PrintEl): void {
  const band = el.windows[0].y;
  const hw = band * 0.62;
  const hh = band * 0.42;
  ctx.fillStyle = '#e9e2d2';
  ctx.beginPath();
  for (let x = band * 0.4; x < el.w - hw; x += band * 1.12) {
    for (const y of [band * 0.2, el.h - band * 0.2 - hh]) {
      ctx.moveTo(x + 3, y);
      ctx.arcTo(x + hw, y, x + hw, y + hh, 3);
      ctx.arcTo(x + hw, y + hh, x, y + hh, 3);
      ctx.arcTo(x, y + hh, x, y, 3);
      ctx.arcTo(x, y, x + hw, y, 3);
    }
  }
  ctx.fill();
  ctx.fillStyle = '#d99a3a';
  ctx.font = FONTS.type.css(band * 0.34);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  el.windows.forEach((w) => {
    ctx.fillText(String(w.slot + 1), w.x + 4, band * 0.82);
    ctx.fillText(`${w.slot + 1}A`, w.x + w.w * 0.5, band * 0.82);
  });
}

function paintWindow(ctx: Ctx, win: PhotoWindow, doc: Doc, look: Look, src: PaintSource, px: number, lifted: boolean): void {
  const { x, y, w, h, slot } = win;
  const id = photoAt(doc, slot);
  const img = id ? src.photo(id) : null;
  const dims = id ? src.size(id) : null;
  ctx.save();
  shapePath(ctx, win);
  ctx.clip();
  if (!img || !dims || !id) {
    ctx.fillStyle = '#cdc4b2';
    ctx.fillRect(x, y, w, h);
    ctx.restore();
    return;
  }

  const crop = cropFor(doc, slot, dims);
  const place = placePhoto(win, dims, crop);
  ctx.save();
  if (lifted) ctx.globalAlpha = 0.35;
  ctx.translate(x + w / 2 + place.x, y + h / 2 + place.y);
  ctx.rotate((crop.turn * Math.PI) / 2);
  const odd = crop.turn % 2 === 1;
  const dw = odd ? place.dh : place.dw;
  const dh = odd ? place.dw : place.dh;
  ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();

  if (look.vignette > 0) {
    const g = ctx.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * 0.3, x + w / 2, y + h / 2, Math.hypot(w, h) * 0.54);
    g.addColorStop(0, 'rgba(10, 5, 2, 0)');
    g.addColorStop(1, `rgba(10, 5, 2, ${look.vignette * 0.85})`);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
  }
  if (look.leak > 0) {
    const gx = slot % 2 ? x + w : x;
    const gy = slot % 3 ? y + h : y;
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, Math.max(w, h) * 0.75);
    g.addColorStop(0, `rgba(255, 128, 48, ${0.85 * look.leak})`);
    g.addColorStop(0.45, `rgba(255, 70, 50, ${0.32 * look.leak})`);
    g.addColorStop(1, 'rgba(255, 60, 60, 0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.globalCompositeOperation = 'source-over';
  }
  if (look.grain > 0) {
    const p = ctx.createPattern(noiseTile(), 'repeat');
    if (p) {
      ctx.save();
      const k = 1.5;
      ctx.translate(x - ((slot * 53) % 200), y - ((slot * 97) % 200));
      ctx.scale(k, k);
      ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = look.grain * 0.62;
      ctx.fillStyle = p;
      ctx.fillRect(0, 0, (w + 200) / k, (h + 200) / k);
      ctx.restore();
    }
  }
  if (look.wear > 0) paintWear(ctx, win, look.wear);
  ctx.restore();
}

function paintWear(ctx: Ctx, { x, y, w, h, slot }: PhotoWindow, wear: number): void {
  const rand = rng((slot + 3) * 4409);
  ctx.fillStyle = 'rgba(255, 252, 244, 0.6)';
  ctx.beginPath();
  for (let i = 0; i < Math.round(wear * 46); i++) {
    const px = x + rand() * w;
    const py = y + rand() * h;
    const r = 0.8 + rand() * 1.7;
    ctx.moveTo(px + r, py);
    ctx.arc(px, py, r, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 252, 244, 0.32)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let i = 0; i < Math.round(wear * 5); i++) {
    const sx = x + rand() * w;
    const sy = y + rand() * h * 0.5;
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (rand() - 0.5) * 9, sy + h * (0.2 + rand() * 0.6));
  }
  ctx.stroke();
}

/* ---------- Words and stickers ---------- */

function paintText(ctx: Ctx, el: TextEl, px: number): void {
  const t = layoutText(el);
  ctx.font = FONTS[el.font].css(t.size);
  if (el.plate) {
    const w = t.w + t.size * 0.9;
    const h = t.h + t.size * 0.35;
    ctx.save();
    ctx.shadowColor = 'rgba(18, 8, 4, 0.28)';
    ctx.shadowBlur = 9 * px * el.scale;
    ctx.shadowOffsetY = 4 * px * el.scale;
    ctx.fillStyle = isDark(el.color) ? '#fbf6ea' : '#1d1b18';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }
  if (el.lift) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
    ctx.shadowBlur = 9 * px * el.scale;
    ctx.shadowOffsetY = 2 * px * el.scale;
    // Film subtitles carry a dark edge, because the photo behind them can be any colour.
    ctx.strokeStyle = 'rgba(14, 11, 10, 0.88)';
    ctx.lineWidth = t.size * 0.15;
    ctx.lineJoin = 'round';
  }
  ctx.fillStyle = el.color;
  ctx.textAlign = el.align;
  ctx.textBaseline = 'middle';
  const edge = (el.plate ? t.w : boxWidth(el, t.w)) / 2;
  const x = el.align === 'left' ? -edge : el.align === 'right' ? edge : 0;
  t.lines.forEach((line, i) => {
    const y = (i - (t.lines.length - 1) / 2) * t.leading;
    if (el.lift) ctx.strokeText(line, x, y);
    ctx.shadowColor = 'transparent';
    ctx.fillText(line, x, y);
  });
}

/** Template words that hang from a left or right edge keep that edge, however long they are. */
function boxWidth(el: TextEl, w: number): number {
  return el.role ? el.maxW : w;
}

function paintSticker(ctx: Ctx, el: StickerEl, px: number): void {
  drawSticker(ctx, el.sticker, el.color, px * el.scale, el.note);
}
