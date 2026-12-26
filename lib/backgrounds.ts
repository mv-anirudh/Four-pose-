import { hexToRgb, isDark, luminance, mix, noiseTile, rgbToHex, rng } from './canvas';
import type { BackgroundChoice } from './types';

type Ctx = CanvasRenderingContext2D;

export interface Background {
  label: string;
  /** The main colour, used to pick readable ink. */
  base: string;
  ink: string;
  accent: string;
  draw: (ctx: Ctx, W: number, H: number) => void;
}

const INK = '#1b1a17';
const IVORY = '#f4eee1';
const RED = '#8e1f2b';
const AMBER = '#e9ae3f';

function fill(ctx: Ctx, W: number, H: number, c: string | CanvasGradient | CanvasPattern): void {
  ctx.fillStyle = c;
  ctx.fillRect(0, 0, W, H);
}

export function grainOver(ctx: Ctx, W: number, H: number, alpha: number, mode: GlobalCompositeOperation = 'overlay', size = 1.4): void {
  const p = ctx.createPattern(noiseTile(), 'repeat');
  if (!p) return;
  ctx.save();
  ctx.globalCompositeOperation = mode;
  ctx.globalAlpha = alpha;
  ctx.scale(size, size);
  ctx.fillStyle = p;
  ctx.fillRect(0, 0, W / size, H / size);
  ctx.restore();
}

function corners(ctx: Ctx, W: number, H: number, alpha: number): void {
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.56);
  g.addColorStop(0, 'rgba(20, 10, 4, 0)');
  g.addColorStop(1, `rgba(20, 10, 4, ${alpha})`);
  fill(ctx, W, H, g);
}

/** Paper: a flat colour, soft cloudy stains, fibres and a slightly aged edge. */
function paper(base: string, age = 0.12, fibre = 'rgba(80, 55, 25, 0.10)') {
  return (ctx: Ctx, W: number, H: number) => {
    fill(ctx, W, H, base);
    const rand = rng(77);
    const [r, g, b] = hexToRgb(mix(base, '#8a6233', 0.5));
    for (let i = 0; i < 7; i++) {
      const x = rand() * W;
      const y = rand() * H;
      const s = (0.25 + rand() * 0.4) * W;
      const q = ctx.createRadialGradient(x, y, 0, x, y, s);
      q.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${age * 0.55})`);
      q.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      fill(ctx, W, H, q);
    }
    ctx.strokeStyle = fibre;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const x = rand() * W;
      const y = rand() * H;
      const a = rand() * 6.3;
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(a) * 10, y + Math.sin(a) * 10, x + Math.cos(a + 0.6) * 24, y + Math.sin(a + 0.6) * 24);
    }
    ctx.stroke();
    grainOver(ctx, W, H, 0.22);
    corners(ctx, W, H, age);
  };
}

function flat(base: string) {
  return (ctx: Ctx, W: number, H: number) => fill(ctx, W, H, base);
}

function gradient(stops: [number, string][], slant = 0.25) {
  return (ctx: Ctx, W: number, H: number) => {
    const g = ctx.createLinearGradient(W * slant, 0, W * (1 - slant), H);
    stops.forEach(([o, c]) => g.addColorStop(o, c));
    fill(ctx, W, H, g);
    grainOver(ctx, W, H, 0.16);
  };
}

/** The booth's own curtain: soft pleats that widen and narrow, darker at the top. */
function curtain(base: string) {
  return (ctx: Ctx, W: number, H: number) => {
    fill(ctx, W, H, base);
    const rand = rng(41);
    const dark = mix(base, '#120406', 0.72);
    const light = mix(base, '#ffb9a0', 0.2);
    let x = -30;
    while (x < W + 40) {
      const w = 74 + rand() * 62;
      const g = ctx.createLinearGradient(x, 0, x + w, 0);
      const rgba = (c: string, a: number) => `rgba(${hexToRgb(c).join(', ')}, ${a})`;
      g.addColorStop(0, rgba(dark, 0.85));
      g.addColorStop(0.28, rgba(base, 0.1));
      g.addColorStop(0.5, rgba(light, 0.55));
      g.addColorStop(0.72, rgba(base, 0.1));
      g.addColorStop(1, rgba(dark, 0.85));
      ctx.fillStyle = g;
      const lean = (rand() - 0.5) * 30;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + w, 0);
      ctx.bezierCurveTo(x + w + lean, H * 0.35, x + w - lean, H * 0.7, x + w + 2, H);
      ctx.lineTo(x + 2, H);
      ctx.bezierCurveTo(x - lean, H * 0.7, x + lean, H * 0.35, x, 0);
      ctx.fill();
      x += w;
    }
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(10, 2, 4, 0.55)');
    g.addColorStop(0.35, 'rgba(10, 2, 4, 0.05)');
    g.addColorStop(1, 'rgba(10, 2, 4, 0.4)');
    fill(ctx, W, H, g);
    grainOver(ctx, W, H, 0.3);
  };
}

function gingham(base: string, line: string) {
  return (ctx: Ctx, W: number, H: number) => {
    fill(ctx, W, H, base);
    const s = 60;
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = line;
    for (let x = 0; x < W; x += s * 2) ctx.fillRect(x, 0, s, H);
    for (let y = 0; y < H; y += s * 2) ctx.fillRect(0, y, W, s);
    ctx.globalAlpha = 1;
    grainOver(ctx, W, H, 0.28, 'overlay', 1.1);
    corners(ctx, W, H, 0.14);
  };
}

function ruled(base: string, line: string, margin: string | null, gap: number, squares = false) {
  return (ctx: Ctx, W: number, H: number) => {
    paper(base, 0.08)(ctx, W, H);
    ctx.strokeStyle = line;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let y = squares ? gap / 2 : gap * 2; y < H; y += gap) {
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    if (squares) {
      for (let x = gap / 2; x < W; x += gap) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
      }
    }
    ctx.stroke();
    if (margin) {
      ctx.strokeStyle = margin;
      ctx.beginPath();
      ctx.moveTo(118, 0);
      ctx.lineTo(118, H);
      ctx.stroke();
    }
  };
}

function linen(base: string) {
  return (ctx: Ctx, W: number, H: number) => {
    fill(ctx, W, H, base);
    const thread = isDark(base) ? 'rgba(255, 240, 225, 0.05)' : 'rgba(70, 30, 20, 0.055)';
    ctx.strokeStyle = thread;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x < W; x += 5) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
    }
    for (let y = 0; y < H; y += 5) {
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    ctx.stroke();
    grainOver(ctx, W, H, 0.3);
    corners(ctx, W, H, 0.14);
  };
}

export const BACKGROUNDS: Record<string, Background> = {
  ivory: { label: 'Ivory paper', base: '#efe6d3', ink: INK, accent: RED, draw: paper('#efe6d3') },
  aged: { label: 'Aged paper', base: '#dfc99f', ink: '#2c2013', accent: RED, draw: paper('#dfc99f', 0.26) },
  kraft: { label: 'Kraft', base: '#b98d5e', ink: '#25180c', accent: '#6b1620', draw: paper('#b98d5e', 0.16, 'rgba(255, 235, 200, 0.16)') },
  cream: { label: 'Cream', base: '#f6eedd', ink: INK, accent: RED, draw: flat('#f6eedd') },
  oat: { label: 'Oat', base: '#dccfb8', ink: INK, accent: RED, draw: linen('#dccfb8') },
  blush: { label: 'Blush', base: '#f0cfc8', ink: '#3b1518', accent: RED, draw: linen('#f0cfc8') },
  rose: { label: 'Rose', base: '#d9979a', ink: '#33100f', accent: '#fff2ea', draw: paper('#d9979a', 0.1, 'rgba(255, 255, 255, 0.12)') },
  valentine: { label: 'Valentine red', base: '#a3232f', ink: '#fbe9dc', accent: '#f4b9ae', draw: paper('#a3232f', 0.1, 'rgba(255, 220, 200, 0.08)') },
  curtain: { label: 'Booth curtain', base: '#7a1822', ink: '#f8e8d2', accent: AMBER, draw: curtain('#8e1f2b') },
  wine: { label: 'Wine', base: '#4b0f1a', ink: '#f4e2cf', accent: '#e4a6a0', draw: linen('#4b0f1a') },
  greencurtain: { label: 'Green room', base: '#143b35', ink: IVORY, accent: AMBER, draw: curtain('#1a5047') },
  enamel: { label: 'Booth green', base: '#17463f', ink: IVORY, accent: AMBER, draw: (c, W, H) => { fill(c, W, H, '#17463f'); grainOver(c, W, H, 0.12); corners(c, W, H, 0.4); } },
  cinema: { label: 'Dark cinema', base: '#0f0e0d', ink: '#f0e9dc', accent: AMBER, draw: (c, W, H) => { fill(c, W, H, '#100f0e'); const g = c.createRadialGradient(W / 2, -H * 0.1, 0, W / 2, -H * 0.1, H * 0.9); g.addColorStop(0, 'rgba(233, 200, 150, 0.17)'); g.addColorStop(1, 'rgba(233, 200, 150, 0)'); fill(c, W, H, g); grainOver(c, W, H, 0.3); } },
  black: { label: 'Black', base: '#161514', ink: '#f0e9dc', accent: AMBER, draw: flat('#161514') },
  notebook: { label: 'Notebook', base: '#f5efe0', ink: '#23314a', accent: RED, draw: ruled('#f5efe0', 'rgba(70, 110, 150, 0.32)', 'rgba(176, 50, 60, 0.45)', 58) },
  graph: { label: 'Graph paper', base: '#eef0e6', ink: '#1f3a3a', accent: RED, draw: ruled('#eef0e6', 'rgba(40, 110, 100, 0.2)', null, 45, true) },
  ginghamred: { label: 'Red gingham', base: '#e6bdb4', ink: '#3b0d13', accent: RED, draw: gingham('#fbf3e8', '#b3303c') },
  ginghamgreen: { label: 'Green gingham', base: '#bccdbb', ink: '#0e302b', accent: RED, draw: gingham('#f6f3e4', '#2c6b5c') },
  white: { label: 'White', base: '#fbfaf6', ink: INK, accent: RED, draw: flat('#fbfaf6') },
  butter: { label: 'Butter', base: '#f0d687', ink: '#33230a', accent: RED, draw: paper('#f0d687', 0.08) },
  sky: { label: 'Airmail blue', base: '#b7cdd3', ink: '#152c38', accent: RED, draw: paper('#b7cdd3', 0.07) },
  dusk: { label: 'Dusk', base: '#a5636a', ink: '#fff1e2', accent: '#ffd79a', draw: gradient([[0, '#4c2f4d'], [0.5, '#a5636a'], [1, '#e9a878']]) },
  peach: { label: 'Peach', base: '#f3cfb4', ink: '#40190f', accent: RED, draw: gradient([[0, '#f8e3cb'], [0.55, '#f3c9ae'], [1, '#e3a096']]) },
  mint: { label: 'Mint soda', base: '#cfe0d0', ink: '#12382f', accent: RED, draw: gradient([[0, '#f0f1de'], [1, '#a9cbbd']]) },
};

export const BACKGROUND_SETS: { label: string; keys: string[] }[] = [
  { label: 'Paper', keys: ['ivory', 'aged', 'kraft', 'notebook', 'graph'] },
  { label: 'Cream', keys: ['cream', 'oat', 'white', 'butter'] },
  { label: 'Pink', keys: ['blush', 'rose', 'peach'] },
  { label: 'Burgundy', keys: ['curtain', 'wine', 'valentine'] },
  { label: 'Dark', keys: ['cinema', 'black', 'greencurtain', 'enamel'] },
  { label: 'Fresh', keys: ['ginghamred', 'ginghamgreen', 'sky', 'mint', 'dusk'] },
];

/** The ink and accent that read well on a background. */
export function inkFor(choice: BackgroundChoice, photoTone?: string): { ink: string; accent: string; base: string } {
  const b = BACKGROUNDS[choice.key];
  if (b) return { ink: b.ink, accent: b.accent, base: b.base };
  if (choice.key === 'photo') {
    // Photo backgrounds are darkened when drawn, so light ink always reads.
    return { ink: '#fbf3e6', accent: '#f2c46a', base: photoTone ?? '#3a3330' };
  }
  const base = choice.hex ?? '#efe6d3';
  const light = luminance(base) < 0.3;
  return { base, ink: light ? '#fbf3e6' : INK, accent: light ? '#f2c46a' : luminance(base) > 0.4 ? RED : '#5a0f18' };
}

function toHsl(r: number, g: number, b: number): [number, number, number] {
  const R = r / 255;
  const G = g / 255;
  const B = b / 255;
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === R ? ((G - B) / d + 6) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [h * 60, s, l];
}

function fromHsl(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => 255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))));
  return rgbToHex(f(0), f(8), f(4));
}

/**
 * Finds the leading hues in some pixels and turns them into background colours:
 * a pale paper, a mid tone, a deep tone and a contrasting one.
 */
export function paletteFrom(pixels: Uint8ClampedArray): string[] {
  const bins = Array.from({ length: 12 }, () => ({ weight: 0, x: 0, y: 0, s: 0 }));
  for (let i = 0; i < pixels.length; i += 16) {
    const [h, s, l] = toHsl(pixels[i], pixels[i + 1], pixels[i + 2]);
    const weight = s * (1 - Math.abs(2 * l - 1));
    const bin = bins[Math.floor(h / 30) % 12];
    bin.weight += weight;
    bin.x += Math.cos((h * Math.PI) / 180) * weight;
    bin.y += Math.sin((h * Math.PI) / 180) * weight;
    bin.s += s * weight;
  }
  const top = bins.filter((b) => b.weight > 0).sort((a, b) => b.weight - a.weight);
  const hue = (b: (typeof bins)[number]) => ((Math.atan2(b.y, b.x) * 180) / Math.PI + 360) % 360;
  const first = top[0];
  if (!first || first.weight < pixels.length / 16000) return ['#efe6d3', '#cfc6b6', '#8a837a', '#2b2926', RED];
  const h1 = hue(first);
  const s1 = Math.min(0.6, first.s / first.weight);
  const h2 = top[1] ? hue(top[1]) : (h1 + 40) % 360;
  return [
    fromHsl(h1, s1 * 0.7, 0.9),
    fromHsl(h1, s1 * 0.75, 0.74),
    fromHsl(h2, s1 * 0.8, 0.62),
    fromHsl(h1, Math.min(0.55, s1), 0.2),
    fromHsl((h1 + 180) % 360, 0.38, 0.3),
  ];
}
