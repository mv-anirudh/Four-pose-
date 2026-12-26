import type { Box, FormatKey, LayoutKey, StripLayout } from './types';

export const MAX_PHOTOS = 12;

export interface Format {
  label: string;
  ratio: string;
  w: number;
  h: number;
  /** Where photos and words belong: clear of Instagram's own controls, or of a lock screen's clock. */
  safe: Box;
}

export const FORMATS: Record<FormatKey, Format> = {
  story: { label: 'Story', ratio: '9:16', w: 1080, h: 1920, safe: { x: 70, y: 250, w: 940, h: 1330 } },
  post: { label: 'Portrait', ratio: '4:5', w: 1080, h: 1350, safe: { x: 64, y: 70, w: 952, h: 1166 } },
  square: { label: 'Square', ratio: '1:1', w: 1080, h: 1080, safe: { x: 56, y: 56, w: 968, h: 924 } },
  wallpaper: { label: 'Wallpaper', ratio: '9:16', w: 1080, h: 1920, safe: { x: 80, y: 500, w: 920, h: 1220 } },
  strip: { label: 'Print strip', ratio: '2 × 6 in', w: 640, h: 1950, safe: { x: 0, y: 0, w: 640, h: 1950 } },
};

export const FORMAT_KEYS: FormatKey[] = ['story', 'post', 'square', 'wallpaper', 'strip'];

export const LAYOUTS: Record<LayoutKey, StripLayout> = {
  strip4: { label: '4 poses', cols: 1, rows: 4, fw: 568, fh: 426 },
  strip3: { label: '3 poses', cols: 1, rows: 3, fw: 568, fh: 426 },
  strip2: { label: '2 poses', cols: 1, rows: 2, fw: 568, fh: 568 },
  grid4: { label: '2 by 2', cols: 2, rows: 2, fw: 420, fh: 420 },
  single: { label: 'Single', cols: 1, rows: 1, fw: 640, fh: 640 },
};

const MARGIN = 36;
const GAP = 20;
export const FOOT = 150;

/** The strip's own measurements: outer size and one box per photo. */
export function stripGeometry(l: StripLayout): { W: number; H: number; frames: Box[] } {
  const W = MARGIN * 2 + l.cols * l.fw + (l.cols - 1) * GAP;
  const H = MARGIN + l.rows * l.fh + (l.rows - 1) * GAP + FOOT;
  const frames: Box[] = [];
  for (let r = 0; r < l.rows; r++) {
    for (let c = 0; c < l.cols; c++) {
      frames.push({ x: MARGIN + c * (l.fw + GAP), y: MARGIN + r * (l.fh + GAP), w: l.fw, h: l.fh });
    }
  }
  return { W, H, frames };
}

/** The strip with the right number of poses for a set of photos. */
export function layoutForCount(n: number): LayoutKey {
  return n <= 1 ? 'single' : n === 2 ? 'strip2' : n === 3 ? 'strip3' : 'strip4';
}
