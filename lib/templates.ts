import { clamp, longDate, rng, stampDate } from './canvas';
import { FOOT, FORMATS, LAYOUTS, layoutForCount, stripGeometry } from './formats';
import type { El, FilmKey, FontKey, FormatKey, LayoutKey, PrintEl, PrintLabel, Role, StickerKey, TemplateKey, TextEl, WindowShape } from './types';

/**
 * Templates place things in their own units: a 940 by 1310 page for tall formats and a
 * 1000 by 1000 page for the square. Each page is fitted into the format's safe area, and each
 * template arranges the two pages separately, so a new format is a new layout and not a crop.
 */

const CUT = '#fbf8f1';
const IVORY = '#efe9dc';

interface PrintOpts {
  rot?: number;
  style?: PrintEl['style'];
  border?: number;
  foot?: number;
  shape?: WindowShape;
  paper?: string;
  label?: { text: string; font?: FontKey; size?: number };
  shadow?: number;
}

interface TextOpts {
  role?: TextEl['role'];
  font: FontKey;
  size: number;
  maxW: number;
  maxLines?: number;
  color?: string;
  align?: TextEl['align'];
  rot?: number;
  plate?: boolean;
  leading?: number;
  lift?: boolean;
}

export class Page {
  readonly els: El[] = [];
  readonly W: number;
  readonly H: number;
  readonly sq: boolean;
  readonly u: number;
  private readonly x0: number;
  private readonly y0: number;

  constructor(
    readonly format: FormatKey,
    /** How many photos the template should show. */
    readonly n: number,
    readonly ink: string,
    readonly accent: string,
    readonly date: string,
    private readonly words: Partial<Record<Role, string>>,
    private readonly defaults: Partial<Record<Role, string>>,
  ) {
    const f = FORMATS[format];
    this.W = f.w;
    this.H = f.h;
    this.sq = f.w === f.h;
    const vw = this.sq ? 1000 : 940;
    const vh = this.sq ? 1000 : 1310;
    this.u = Math.min(f.safe.w / vw, f.safe.h / vh);
    this.x0 = f.safe.x + (f.safe.w - vw * this.u) / 2;
    this.y0 = f.safe.y + (f.safe.h - vh * this.u) / 2;
  }

  X(x: number): number {
    return this.x0 + x * this.u;
  }
  Y(y: number): number {
    return this.y0 + y * this.u;
  }
  word(role: Role): string {
    return this.words[role] ?? this.defaults[role] ?? '';
  }

  /** One photo in a frame. x and y are the centre; w and h are the photo itself. */
  print(slot: number, x: number, y: number, w: number, h: number, o: PrintOpts = {}): void {
    const style = o.style ?? 'paper';
    const b = (o.border ?? (style === 'bare' ? 0 : 18)) * this.u;
    const foot = (o.foot ?? 0) * this.u;
    const pw = w * this.u;
    const ph = h * this.u;
    const W = pw + b * 2;
    const H = ph + b * 2 + foot;
    const labels: PrintLabel[] = [];
    if (o.label?.text) {
      labels.push({
        text: o.label.text,
        font: o.label.font ?? 'hand',
        size: (o.label.size ?? 60) * this.u,
        x: W / 2,
        y: ph + b + (foot + b) / 2,
        maxW: pw * 0.94,
      });
    }
    this.els.push({
      kind: 'print', id: `p${slot}`, x: this.X(x), y: this.Y(y), rot: o.rot ?? 0, scale: 1, w: W, h: H, style,
      paper: o.paper ?? CUT, shadow: o.shadow ?? (style === 'bare' ? 0 : 1), labels,
      windows: [{ slot, x: b, y: b, w: pw, h: ph, shape: o.shape }],
    });
  }

  /** A booth strip of the given height, showing photos from `first` on. */
  strip(id: string, first: number, layout: LayoutKey, x: number, y: number, h: number, rot: number, caption: string, stamp: string): void {
    this.els.push(stripPrint(id, first, layout, this.X(x), this.Y(y), h * this.u, rot, caption, stamp));
  }

  text(id: string, text: string, x: number, y: number, o: TextOpts): void {
    if (!text.trim()) return;
    this.els.push({
      kind: 'text', id, role: o.role, text, x: this.X(x), y: this.Y(y), rot: o.rot ?? 0, scale: 1, font: o.font, size: o.size * this.u,
      color: o.color ?? this.ink, align: o.align ?? 'center', plate: o.plate ?? false, maxW: o.maxW * this.u, maxLines: o.maxLines ?? 2, leading: o.leading, lift: o.lift,
    });
  }

  say(role: Role, x: number, y: number, o: TextOpts): void {
    this.text(role, this.word(role), x, y, { ...o, role });
  }

  sticker(id: string, sticker: StickerKey, x: number, y: number, rot = 0, scale = 1, color?: string): void {
    this.els.push({ kind: 'sticker', id, sticker, x: this.X(x), y: this.Y(y), rot, scale: scale * this.u, color });
  }

  decor(id: string, draw: (ctx: CanvasRenderingContext2D) => void): void {
    this.els.push({ kind: 'decor', id, x: 0, y: 0, rot: 0, scale: 1, draw });
  }
}

export function stripPrint(id: string, first: number, layout: LayoutKey, x: number, y: number, h: number, rot: number, caption: string, stamp: string): PrintEl {
  const g = stripGeometry(LAYOUTS[layout]);
  const k = h / g.H;
  const foot = g.H - FOOT;
  const labels: PrintLabel[] = [];
  if (caption) labels.push({ text: caption, font: 'hand', size: 58 * k, x: (g.W * k) / 2, y: (foot + (stamp ? 58 : 74)) * k, maxW: (g.W - 72) * k });
  if (stamp) labels.push({ text: stamp, font: 'type', size: 32 * k, x: (g.W * k) / 2, y: (foot + (caption ? 114 : 78)) * k, maxW: (g.W - 72) * k, alpha: 0.8 });
  return {
    kind: 'print', id, x, y, rot, scale: 1, w: g.W * k, h: h, style: 'paper', paper: IVORY, shadow: 1, labels,
    windows: g.frames.map((f, i) => ({ slot: first + i, x: f.x * k, y: f.y * k, w: f.w * k, h: f.h * k })),
  };
}

export interface Template {
  label: string;
  /** How many photos it can show. Fewer photos repeat; spare ones wait in the tray. */
  min: number;
  max: number;
  film: FilmKey;
  background: string;
  words: Partial<Record<Role, string>>;
  build: (p: Page) => void;
}

export const TEMPLATES: Record<TemplateKey, Template> = {
  classic: {
    label: 'Booth strip', min: 3, max: 4, film: 'silver', background: 'greencurtain',
    words: { title: 'we look good here' },
    build(p) {
      const four = p.n >= 4;
      const layout: LayoutKey = four ? 'strip4' : 'strip3';
      const stamp = stampDate(p.date);
      if (p.sq) {
        p.strip('strip', 0, layout, 270, 500, four ? 990 : 960, -0.035, '', stamp);
        p.say('title', 725, 440, { font: 'hand', size: 138, maxW: 470, maxLines: 4, rot: -0.05 });
        p.sticker('arrow', 'arrow', 610, 745, 2.75, 1, p.accent);
      } else {
        p.strip('strip', 0, layout, four ? 285 : 315, 655, four ? 1340 : 1240, -0.04, '', stamp);
        p.say('title', 745, 480, { font: 'hand', size: 128, maxW: 370, maxLines: 5, rot: -0.05 });
        p.sticker('arrow', 'arrow', four ? 660 : 725, 850, 2.75, 1.05, p.accent);
      }
    },
  },

  twostrips: {
    label: 'Two strips', min: 4, max: 8, film: 'faded', background: 'curtain',
    words: { title: 'one for you, one for me' },
    build(p) {
      const stamp = stampDate(p.date);
      const h = p.sq ? 985 : 1220;
      const cx = p.sq ? 500 : 470;
      const cy = p.sq ? 500 : 622;
      const off = p.sq ? 205 : 208;
      p.strip('strip2', 4, 'strip4', cx + off, cy + 24, h, 0.075, '', stamp);
      p.strip('strip1', 0, 'strip4', cx - off + 24, cy - 14, h, -0.065, p.sq ? p.word('title') : '', '');
      if (!p.sq) p.say('title', 470, 1300, { font: 'hand', size: 78, maxW: 860, maxLines: 1, rot: -0.02 });
      p.sticker('glint', 'sparkles', p.sq ? 930 : 872, p.sq ? 90 : 20, 0.2, 0.9, p.accent);
    },
  },

  scrapbook: {
    label: 'Scrapbook', min: 3, max: 4, film: 'rosewater', background: 'ivory',
    words: { title: 'love, always', note: 'keep this one forever' },
    build(p) {
      const four = p.n >= 4;
      if (p.sq) {
        p.print(0, 270, 330, 440, 540, { rot: -0.045, style: 'deckle' });
        p.print(1, 720, 300, 380, 300, { rot: 0.05, style: 'deckle' });
        p.print(2, 690, 710, 400, 400, { rot: -0.03, style: 'deckle' });
        if (four) p.print(3, 235, 800, 270, 270, { rot: 0.06, style: 'deckle' });
        else p.say('title', 245, 800, { font: 'letter', size: 62, maxW: 400, rot: -0.06 });
        p.sticker('tape1', 'tapecheck', 270, 42, -0.06);
        p.sticker('tape2', 'tape', 725, 130, 0.09);
        p.sticker('daisy', 'daisy', 480, 545, 0.2, 0.95);
        return;
      }
      p.sticker('sprig', 'sprig', four ? 890 : 868, four ? 660 : 560, 0.5, 1.15);
      p.print(0, 318, 372, 520, 650, { rot: -0.045, style: 'deckle' });
      p.print(1, 668, 880, 440, 440, { rot: 0.05, style: 'deckle' });
      p.print(2, 222, 1010, 330, 400, { rot: -0.03, style: 'deckle' });
      if (four) p.print(3, 780, 300, 250, 320, { rot: 0.07, style: 'deckle' });
      else p.say('title', 772, 260, { font: 'letter', size: 78, maxW: 330, maxLines: 3, rot: -0.07 });
      p.say('note', 655, 1235, { font: 'hand', size: 74, maxW: 520, rot: -0.03 });
      p.sticker('tape1', 'tapecheck', 330, 36, -0.08, 1.05);
      p.sticker('tape2', 'tape', 690, 648, 0.12, 0.95);
      p.sticker('tape3', 'tapestripe', 205, 800, -0.1, 0.8);
      p.sticker('daisy', 'daisy', 440, 752, 0.2, 1.05);
    },
  },

  instant: {
    label: 'Instant prints', min: 3, max: 4, film: 'golden', background: 'blush',
    words: { title: 'hello, you', note: 'again soon?' },
    build(p) {
      const words = [p.word('title'), stampDate(p.date), p.word('note'), ''];
      const four = p.n >= 4;
      const spots: [number, number, number][] = p.sq
        ? four
          ? [[262, 255, -0.06], [735, 250, 0.05], [258, 745, 0.045], [740, 750, -0.05]]
          : [[275, 290, -0.08], [735, 335, 0.07], [480, 715, -0.02]]
        : four
          ? [[232, 330, -0.07], [704, 380, 0.055], [240, 905, 0.05], [702, 950, -0.06]]
          : [[300, 285, -0.09], [655, 660, 0.065], [318, 1035, -0.04]];
      const s = p.sq ? (four ? 375 : 380) : four ? 385 : 475;
      spots.forEach(([x, y, rot], i) => {
        p.print(i, x, y, s, s, { rot, border: s * 0.055, foot: s * 0.17, label: { text: words[i], font: i === 1 ? 'type' : 'hand', size: i === 1 ? 32 : s * 0.155 } });
      });
      if (p.sq) p.sticker('heart', 'heartline', 500, 505, 0.12, 0.75);
      else if (four) p.sticker('heart', 'heartline', 468, 640, 0.15, 1);
      else {
        p.sticker('heart', 'heartline', 790, 215, 0.18, 1.5);
        p.sticker('loop', 'loop', 780, 1180, -0.1, 1.15);
      }
    },
  },

  contact: {
    label: 'Contact sheet', min: 4, max: 12, film: 'silver', background: 'black',
    words: { title: 'Roll no. 4', note: 'this one!' },
    build(p) {
      const many = p.n > 6;
      const cols = many ? 3 : 2;
      const rows = p.sq ? (many ? 3 : 2) : many ? 4 : 3;
      const vw = p.sq ? 1000 : 940;
      const top = p.sq ? 90 : 95;
      const room = (p.sq ? 1000 : 1310) - top;
      const band = many ? 34 : 42;
      const gap = 14;
      const rowGap = p.sq ? 14 : 20;
      const fh = Math.min((room - rowGap * (rows - 1)) / rows - band * 2, ((vw - gap * (cols + 1)) / cols) * 0.76);
      const fw = (vw - gap * (cols + 1)) / cols;
      const rowH = fh + band * 2;
      const total = rows * rowH + (rows - 1) * rowGap;
      const start = top + (room - total) / 2;
      for (let r = 0; r < rows; r++) {
        p.els.push({
          kind: 'print', id: `film${r}`, x: p.X(vw / 2), y: p.Y(start + r * (rowH + rowGap) + rowH / 2), rot: [0.004, -0.006, 0.003, -0.003][r], scale: 1,
          w: vw * p.u, h: rowH * p.u, style: 'film', paper: '#070606', shadow: 0, labels: [],
          windows: Array.from({ length: cols }, (_, c) => ({
            slot: r * cols + c, x: (gap + c * (fw + gap)) * p.u, y: band * p.u, w: fw * p.u, h: fh * p.u,
          })),
        });
      }
      const pick = { c: many ? 1 : 1, r: 1 };
      const px = gap + pick.c * (fw + gap) + fw / 2;
      const py = start + pick.r * (rowH + rowGap) + rowH / 2;
      p.sticker('pick', 'circle', px, py, -0.04, (fw * 1.12) / 330, '#d9423f');
      p.text('note', p.word('note'), px + fw * (many ? 0.62 : -0.62), py + fh * 0.56, { role: 'note', font: 'hand', size: many ? 96 : 110, maxW: 400, maxLines: 1, color: '#ff7a6b', rot: -0.09, lift: true });
      p.say('title', 215, 42, { font: 'type', size: 40, maxW: 430, maxLines: 1, align: 'left' });
      p.text('date', stampDate(p.date), vw - 215, 42, { role: 'date', font: 'type', size: 40, maxW: 430, maxLines: 1, align: 'right', color: p.accent });
    },
  },

  editorial: {
    label: 'Quiet page', min: 2, max: 3, film: 'glasshouse', background: 'white',
    words: { title: 'Nothing planned', note: 'The best kind of afternoon.' },
    build(p) {
      if (p.sq) {
        p.print(0, 690, 400, 620, 800, { style: 'bare' });
        p.print(1, 178, 640, 300, 320, { style: 'bare' });
        p.say('title', 178, 230, { font: 'editorial', size: 118, maxW: 330, maxLines: 3, align: 'left', leading: 0.98 });
        p.say('note', 178, 880, { font: 'plain', size: 32, maxW: 320, maxLines: 3, align: 'left' });
        return;
      }
      p.print(0, 625, 410, 630, 860, { style: 'bare' });
      p.print(1, 145, 665, 290, 350, { style: 'bare' });
      p.say('title', 300, 1025, { font: 'editorial', size: 168, maxW: 600, maxLines: 2, align: 'left', leading: 0.96 });
      if (p.n >= 3) p.print(2, 785, 1065, 310, 390, { style: 'bare' });
      p.say('note', 300, 1232, { font: 'plain', size: 36, maxW: 600, maxLines: 2, align: 'left' });
    },
  },

  datenight: {
    label: 'Date night', min: 2, max: 3, film: 'flashbulb', background: 'wine',
    words: { title: 'Date night', note: 'table for two' },
    build(p) {
      if (p.sq) {
        p.print(0, 330, 410, 520, 640, { rot: -0.035 });
        p.print(1, 755, 330, 370, 440, { rot: 0.055 });
        if (p.n >= 3) p.print(2, 760, 740, 300, 240, { rot: -0.04 });
        p.say('title', 305, 885, { font: 'script', size: 176, maxW: p.n >= 3 ? 530 : 640, maxLines: 1, rot: -0.05, color: p.accent });
        p.sticker('ticket', 'ticket', 830, 70, 0.14, 0.9);
        return;
      }
      p.print(0, 400, 385, 640, 780, { rot: -0.03 });
      p.print(1, 690, 875, 400, 480, { rot: 0.06 });
      if (p.n >= 3) p.print(2, 222, 955, 330, 330, { rot: -0.055 });
      else p.say('note', 225, 960, { font: 'type', size: 50, maxW: 330, rot: -0.04 });
      p.sticker('ticket', 'ticket', 790, 70, 0.15, 1.1);
      p.say('title', 470, 1245, { font: 'script', size: 210, maxW: 900, maxLines: 1, rot: -0.04, color: p.accent });
    },
  },

  birthday: {
    label: 'Birthday', min: 1, max: 3, film: 'golden', background: 'butter',
    words: { title: 'Happy birthday', note: 'make a wish' },
    build(p) {
      const colors = ['#8e1f2b', '#17463f', '#d9777a', '#fbf8f1', '#3f6275'];
      p.decor('party', (c) => {
        const rand = rng(1962);
        for (let i = 0; i < 90; i++) {
          c.save();
          c.translate(rand() * p.W, rand() * p.H);
          c.rotate(rand() * 6.3);
          c.fillStyle = colors[i % colors.length];
          c.globalAlpha = 0.85;
          if (i % 3) c.fillRect(-9, -4, 18, 8);
          else {
            c.beginPath();
            c.arc(0, 0, 6.5, 0, 7);
            c.fill();
          }
          c.restore();
        }
        // Bunting on a sagging string, across the full width.
        const y0 = Math.max(26, p.Y(p.sq ? -10 : -70));
        const sag = 74;
        const at = (t: number): [number, number] => [t * p.W, y0 + sag * 4 * t * (1 - t)];
        for (let i = 0; i < 9; i++) {
          const [x1, y1] = at((i + 0.08) / 9);
          const [x2, y2] = at((i + 0.92) / 9);
          c.fillStyle = colors[i % colors.length];
          c.beginPath();
          c.moveTo(x1, y1);
          c.lineTo(x2, y2);
          c.lineTo((x1 + x2) / 2, (y1 + y2) / 2 + 92);
          c.fill();
        }
        c.strokeStyle = '#33230a';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(-5, y0);
        c.quadraticCurveTo(p.W / 2, y0 + sag * 2, p.W + 5, y0);
        c.stroke();
      });
      if (p.sq) {
        p.print(0, 500, 600, 480, 480, { style: 'scallop', shape: 'oval', border: 34 });
        if (p.n >= 2) p.print(1, 160, 760, 250, 300, { rot: -0.09 });
        if (p.n >= 3) p.print(2, 842, 770, 250, 300, { rot: 0.08 });
        p.say('title', 500, 222, { font: 'script', size: 150, maxW: 940, maxLines: 1, rot: -0.035, color: p.accent });
        p.say('note', 500, 940, { font: 'hand', size: 74, maxW: 420, maxLines: 1 });
        return;
      }
      p.print(0, 470, 640, 660, 660, { style: 'scallop', shape: 'oval', border: 42 });
      if (p.n >= 2) p.print(1, 188, 1060, 290, 340, { rot: -0.09 });
      if (p.n >= 3) p.print(2, 752, 1075, 290, 340, { rot: 0.075 });
      p.say('title', 470, 175, { font: 'script', size: 188, maxW: 930, maxLines: 1, rot: -0.04, color: p.accent });
      p.say('note', 470, p.n >= 2 ? 1300 : 1130, { font: 'hand', size: 86, maxW: 560, maxLines: 1 });
    },
  },

  travel: {
    label: 'Travel diary', min: 2, max: 4, film: 'faded', background: 'ivory',
    words: { title: 'wish you were here', place: 'Somewhere warm' },
    build(p) {
      p.decor('airmail', (c) => {
        const b = 34;
        c.save();
        c.beginPath();
        c.rect(0, 0, p.W, p.H);
        c.rect(b, b, p.W - b * 2, p.H - b * 2);
        c.clip('evenodd');
        for (let i = -p.H; i < p.W + p.H; i += 76) {
          c.fillStyle = Math.round((i + p.H) / 76) % 2 ? '#a3232f' : '#3f6275';
          c.beginPath();
          c.moveTo(i, 0);
          c.lineTo(i + 40, 0);
          c.lineTo(i + 40 - p.H * 0.6, p.H);
          c.lineTo(i - p.H * 0.6, p.H);
          c.fill();
        }
        c.restore();
      });
      const many = p.n >= 3;
      if (p.sq) {
        p.print(0, 395, 285, 640, 430, { rot: -0.025 });
        p.print(1, 260, 725, 360, 380, { rot: 0.035 });
        if (many) p.print(2, 690, 675, 400, 300, { rot: -0.04 });
        p.sticker('stamp', 'stamp', 850, 150, 0.06, 1.05);
        p.sticker('mark', 'postmark', 735, 150, -0.1, 0.95);
        p.say('title', 700, 905, { font: 'letter', size: 50, maxW: 480, maxLines: 1, rot: -0.03 });
        return;
      }
      p.print(0, 430, 345, 740, 520, { rot: -0.025 });
      p.print(1, 252, 880, 400, 520, { rot: 0.035 });
      if (many) p.print(2, 712, 850, 390, 300, { rot: -0.045 });
      if (p.n >= 4) p.print(3, 730, 1130, 320, 230, { rot: 0.05 });
      p.sticker('stamp', 'stamp', 838, 92, 0.07, 1.1);
      p.sticker('mark', 'postmark', 690, 88, -0.1, 1.15);
      p.say('place', 700, 655, { font: 'type', size: 42, maxW: 440, maxLines: 1, plate: true, rot: 0.02, color: '#1b1a17' });
      if (p.n < 4) p.say('title', 700, many ? 1130 : 940, { font: 'letter', size: 64, maxW: 440, maxLines: 3, rot: -0.05 });
      p.text('date', longDate(p.date), 252, 1235, { role: 'date', font: 'hand', size: 60, maxW: 420, maxLines: 1, rot: 0.02 });
    },
  },

  friends: {
    label: 'Best friends', min: 4, max: 6, film: 'disposable', background: 'ginghamgreen',
    words: { title: 'Best friends', note: 'since forever' },
    build(p) {
      const six = p.n >= 6;
      const tilt = [-0.035, 0.03, 0.025, -0.03, -0.02, 0.035];
      if (p.sq) {
        const cols = six ? 3 : 2;
        for (let i = 0; i < (six ? 6 : 4); i++) {
          const w = six ? 280 : 400;
          p.print(i, 500 + ((i % cols) - (cols - 1) / 2) * (w + 46), 400 + Math.floor(i / cols) * 390, w, 330, { rot: tilt[i] });
        }
        p.say('title', 500, 108, { font: 'sign', size: 92, maxW: 900, maxLines: 1, plate: true, color: '#8e1f2b' });
        p.sticker('star', 'star', 500, 600, 0.15, 1);
        return;
      }
      const rows = six ? 3 : 2;
      const h = six ? 285 : 440;
      for (let i = 0; i < rows * 2; i++) {
        p.print(i, i % 2 ? 704 : 236, 215 + h / 2 + Math.floor(i / 2) * (h + 48), 410, h, { rot: tilt[i] });
      }
      p.say('title', 470, 88, { font: 'sign', size: 100, maxW: 860, maxLines: 1, plate: true, color: '#8e1f2b', rot: -0.015 });
      p.sticker('star', 'star', 470, 215 + h + 24, 0.15, 1.15);
      p.sticker('daisy', 'daisy', 905, 1190, 0.3, 0.95);
      p.say('note', 470, 1275, { font: 'hand', size: 92, maxW: 620, maxLines: 1, plate: true, color: '#1b1a17', rot: 0.015 });
    },
  },

  anniversary: {
    label: 'Anniversary', min: 1, max: 3, film: 'sepia', background: 'oat',
    words: { title: 'Still you', names: '' },
    build(p) {
      const arch = (cx: number, cy: number, w: number, h: number) =>
        p.decor('line', (c) => {
          const x = p.X(cx - w / 2 - 20);
          const y = p.Y(cy - h / 2 - 20);
          const W = (w + 40) * p.u;
          const H = (h + 40) * p.u;
          c.strokeStyle = p.ink;
          c.lineWidth = 2.5;
          c.beginPath();
          c.moveTo(x, y + H);
          c.lineTo(x, y + W / 2);
          c.arc(x + W / 2, y + W / 2, W / 2, Math.PI, 0);
          c.lineTo(x + W, y + H);
          c.closePath();
          c.stroke();
        });
      const more = p.n >= 3;
      if (p.sq) {
        arch(300, 500, 500, 860);
        p.print(0, 300, 500, 500, 860, { style: 'bare', shape: 'arch' });
        p.say('title', 785, more ? 560 : 420, { font: 'editorial', size: 132, maxW: 380, maxLines: 2 });
        p.say('names', 785, more ? 700 : 590, { font: 'letter', size: 46, maxW: 380, maxLines: 2 });
        p.text('date', longDate(p.date), 785, more ? 800 : 700, { role: 'date', font: 'type', size: 32, maxW: 380, maxLines: 1 });
        if (more) {
          p.print(1, 690, 235, 180, 240, { style: 'bare', shape: 'oval' });
          p.print(2, 885, 235, 180, 240, { style: 'bare', shape: 'oval' });
        } else p.sticker('sprig', 'sprig', 785, 200, 0.1, 0.9);
        return;
      }
      arch(470, 435, 600, 830);
      p.print(0, 470, 435, 600, 830, { style: 'bare', shape: 'arch' });
      if (more) {
        p.print(1, 118, 1060, 215, 285, { style: 'bare', shape: 'oval' });
        p.print(2, 822, 1060, 215, 285, { style: 'bare', shape: 'oval' });
      } else {
        p.sticker('sprig1', 'sprig', 118, 1050, -0.35, 1.05);
        p.sticker('sprig2', 'sprig', 822, 1050, 0.35, 1.05);
      }
      p.say('title', 470, 1015, { font: 'editorial', size: 150, maxW: more ? 470 : 560, maxLines: 1 });
      p.say('names', 470, 1135, { font: 'letter', size: 54, maxW: 470, maxLines: 1 });
      p.text('date', longDate(p.date), 470, p.word('names') ? 1230 : 1135, { role: 'date', font: 'type', size: 38, maxW: 470, maxLines: 1 });
    },
  },

  valentine: {
    label: 'Valentine', min: 1, max: 3, film: 'rosewater', background: 'valentine',
    words: { title: 'be mine', note: 'yes or yes?' },
    build(p) {
      if (p.sq) {
        p.print(0, 500, 400, 740, 690, { style: 'scallop', shape: 'heart', border: 40, paper: '#fbeee6' });
        if (p.n >= 2) p.print(1, 140, 815, 230, 280, { rot: -0.1 });
        if (p.n >= 3) p.print(2, 862, 815, 230, 280, { rot: 0.09 });
        p.say('title', 500, 868, { font: 'script', size: 190, maxW: p.n >= 3 ? 400 : 640, maxLines: 1, rot: -0.05 });
        return;
      }
      p.print(0, 470, 440, 880, 820, { style: 'scallop', shape: 'heart', border: 46, paper: '#fbeee6' });
      if (p.n >= 2) p.print(1, 158, 1070, 270, 340, { rot: -0.1 });
      if (p.n >= 3) p.print(2, 786, 1078, 270, 340, { rot: 0.085 });
      p.say('title', 470, 1020, { font: 'script', size: p.n >= 3 ? 158 : 220, maxW: p.n >= 3 ? 300 : 620, maxLines: p.n >= 3 ? 2 : 1, rot: -0.05, leading: 0.78 });
      p.say('note', 470, 1262, { font: 'hand', size: 78, maxW: 500, maxLines: 1, color: p.accent });
      p.sticker('hearts', 'hearts', 850, 80, 0.2, 0.9, p.accent);
    },
  },

  photodump: {
    label: 'Photo dump', min: 4, max: 9, film: 'golden', background: 'cream',
    words: { title: 'photo dump' },
    build(p) {
      // Each cell is x, y, width, height on a 940 by 1220 page.
      const grids: Record<number, [number, number, number, number][]> = {
        4: [[0, 0, 560, 706], [574, 0, 366, 346], [574, 360, 366, 346], [0, 720, 940, 500]],
        5: [[0, 0, 560, 706], [574, 0, 366, 346], [574, 360, 366, 346], [0, 720, 400, 500], [414, 720, 526, 500]],
        6: [[0, 0, 560, 706], [574, 0, 366, 346], [574, 360, 366, 346], [0, 720, 304, 500], [318, 720, 304, 500], [636, 720, 304, 500]],
        7: [[0, 0, 460, 580], [474, 0, 466, 320], [474, 334, 226, 246], [714, 334, 226, 246], [0, 594, 304, 400], [318, 594, 622, 400], [0, 1008, 940, 212]],
        9: [[0, 0, 304, 397], [318, 0, 304, 397], [636, 0, 304, 397], [0, 411, 304, 397], [318, 411, 304, 397], [636, 411, 304, 397], [0, 822, 304, 397], [318, 822, 304, 397], [636, 822, 304, 397]],
      };
      const n = p.n >= 9 ? 9 : Math.min(p.n, 7);
      const kx = p.sq ? 1000 / 940 : 1;
      const ky = p.sq ? 930 / 1220 : 1;
      (grids[n] ?? grids[4]).forEach(([x, y, w, h], i) => p.print(i, (x + w / 2) * kx, (y + h / 2) * ky, w * kx, h * ky, { style: 'bare' }));
      const y = p.sq ? 972 : 1272;
      p.say('title', p.sq ? 250 : 235, y, { font: 'type', size: 44, maxW: 470, maxLines: 1, align: 'left' });
      p.text('date', stampDate(p.date), p.sq ? 760 : 715, y, { role: 'date', font: 'type', size: 44, maxW: 450, maxLines: 1, align: 'right' });
    },
  },

  weekend: {
    label: 'Weekend recap', min: 3, max: 6, film: 'drugstore', background: 'mint',
    words: { note: 'back to work, sadly' },
    build(p) {
      const two = p.n >= 6;
      const days = ['Fri', 'Sat', 'Sun'];
      const rowH = p.sq ? 262 : 356;
      days.forEach((d, r) => {
        const y = (p.sq ? 150 : 190) + r * (rowH + (p.sq ? 50 : 54));
        const tilt = [-0.012, 0.014, -0.01][r];
        if (two) {
          p.print(r * 2, p.sq ? 445 : 440, y, p.sq ? 315 : 290, rowH - 30, { rot: tilt });
          p.print(r * 2 + 1, p.sq ? 824 : 786, y + 6, p.sq ? 315 : 290, rowH - 30, { rot: -tilt * 1.6 });
        } else p.print(r, p.sq ? 625 : 610, y, p.sq ? 680 : 630, rowH - 30, { rot: tilt });
        p.text(`day${r}`, d, p.sq ? 125 : 118, y, { font: 'script', size: p.sq ? 150 : 158, maxW: 260, maxLines: 1, rot: -0.09, color: r === 1 ? p.accent : p.ink });
      });
      if (!p.sq) p.say('note', 520, 1282, { font: 'hand', size: 78, maxW: 760, maxLines: 1, rot: -0.01 });
    },
  },

  cinema: {
    label: 'Picture house', min: 2, max: 3, film: 'silver', background: 'cinema',
    words: { title: 'The end', note: 'Stay a little longer.' },
    build(p) {
      const three = p.n >= 3;
      const w = p.sq ? p.W / p.u : 1080 / p.u;
      const cx = p.sq ? 500 : 470;
      const h = p.sq ? (three ? 268 : 400) : three ? 372 : 520;
      const top = p.sq ? 0 : 20;
      const gap = 16;
      const count = three ? 3 : 2;
      for (let i = 0; i < count; i++) p.print(i, cx, top + h / 2 + i * (h + gap), w, h, { style: 'bare' });
      const subY = top + (count - 1) * (h + gap) + h - 50;
      p.say('note', cx, subY, { font: 'editorial', size: p.sq ? 48 : 58, maxW: 820, maxLines: 1, color: '#f6e7ae', lift: true });
      const end = top + count * (h + gap);
      p.say('title', cx, clamp(end + (p.sq ? 68 : 82), 0, p.sq ? 960 : 1300), { font: 'marquee', size: p.sq ? 96 : 132, maxW: 860, maxLines: 1, color: '#f0e9dc' });
    },
  },
};

export const TEMPLATE_KEYS: TemplateKey[] = [
  'twostrips', 'scrapbook', 'datenight', 'classic', 'instant', 'contact', 'valentine', 'editorial', 'photodump', 'cinema', 'travel', 'friends', 'birthday', 'anniversary', 'weekend',
];

/** How many photos a template will use when it has `have` to choose from. */
export function slotsFor(t: TemplateKey, have: number): number {
  return clamp(have, TEMPLATES[t].min, TEMPLATES[t].max);
}

/** The template that suits a first set of photos. */
export function templateForCount(n: number): TemplateKey {
  if (n <= 1) return 'anniversary';
  if (n === 2) return 'datenight';
  if (n === 3) return 'scrapbook';
  if (n <= 5) return 'twostrips';
  return n <= 8 ? 'twostrips' : 'photodump';
}

export { layoutForCount };
