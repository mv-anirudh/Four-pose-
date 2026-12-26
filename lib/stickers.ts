import { isDark } from './canvas';
import { FONTS } from './text';
import type { MarkKey, StickerKey } from './types';

/* Every sticker is drawn here, in the booth palette, so it looks the same on every device. */

const INK = '#1b1a17';
const CUT = '#fbf8f1';
const RED = '#8e1f2b';
const AMBER = '#e9ae3f';
const GREEN = '#17463f';
const ROSE = '#d98f92';
const BLUE = '#3f6275';

type Draw = (c: CanvasRenderingContext2D, color: string, note?: string) => void;

interface StickerDef {
  label: string;
  /** Width and height in scene units at scale 1. */
  w: number;
  h: number;
  /** The colour it comes in; stickers without one keep their own colours. */
  color?: string;
  /** Drawn in a box from -0.5 to 0.5 across the width. */
  draw: Draw;
}

/** Path2D objects are made once, on first use, because the server has no Path2D. */
const paths = new Map<string, Path2D>();
function P(d: string): Path2D {
  let p = paths.get(d);
  if (!p) {
    p = new Path2D(d);
    paths.set(d, p);
  }
  return p;
}

const HEART = 'M0 .4C-.56 .04-.46-.42-.2-.4-.08-.39-.02-.29 0-.2 .02-.29 .08-.39 .2-.4 .46-.42 .56 .04 0 .4Z';
const SPARK = 'M0-.5Q.06-.06 .5 0 .06 .06 0 .5-.06 .06-.5 0-.06-.06 0-.5Z';
const STAR = 'M0-.47 .125-.13 .485-.115 .2 .11 .3 .46 0 .255-.3 .46-.2 .11-.485-.115-.125-.13Z';

/** A cut-out: white paper edge, soft shadow, printed colour, thin ink line. */
function cutout(c: CanvasRenderingContext2D, d: string, color: string): void {
  const p = P(d);
  c.save();
  c.strokeStyle = CUT;
  c.fillStyle = CUT;
  c.lineWidth = 0.13;
  c.stroke(p);
  c.fill(p);
  c.restore();
  c.save();
  c.shadowColor = 'transparent';
  c.fillStyle = color;
  c.fill(p);
  c.strokeStyle = INK;
  c.lineWidth = 0.02;
  c.stroke(p);
  c.restore();
}

function pen(c: CanvasRenderingContext2D, d: string, color: string, width = 0.05): void {
  c.shadowColor = 'transparent';
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke(P(d));
}

function words(c: CanvasRenderingContext2D, text: string, color: string, px: number, y = 0, font: 'hand' | 'type' | 'sign' = 'hand'): void {
  // Text below 1px is unreliable, so set it large and scale the context down.
  c.save();
  c.scale(0.01, 0.01);
  c.font = FONTS[font].css(px * 100);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = color;
  c.fillText(text, 0, y * 100);
  c.restore();
}

function tape(paint: Draw): Draw {
  return (c, color) => {
    // Torn ends: a small zigzag down each short side.
    const p = P('M-.5-.12-.475-.095-.5-.07-.475-.045-.5-.02-.475 .005-.5 .03-.475 .055-.5 .08-.48 .12 .48 .12 .5 .095 .475 .07 .5 .045 .475 .02 .5-.005 .475-.03 .5-.055 .475-.08 .5-.12Z');
    c.save();
    c.globalAlpha *= 0.86;
    c.fillStyle = color;
    c.fill(p);
    c.shadowColor = 'transparent';
    c.clip(p);
    paint(c, color);
    c.fillStyle = 'rgba(255,255,255,.14)';
    c.fillRect(-0.5, -0.12, 1, 0.05);
    c.restore();
  };
}

function perforated(c: CanvasRenderingContext2D, w: number, h: number, r: number, color: string): void {
  const key = `perf${w}${h}`;
  let p = paths.get(key);
  if (!p) {
    p = new Path2D();
    const nx = Math.round(w / (r * 3));
    const ny = Math.round(h / (r * 3));
    p.moveTo(-w / 2, -h / 2);
    const edge = (x0: number, y0: number, x1: number, y1: number, n: number, a: number) => {
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        p?.arc(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r, a + Math.PI, a, true);
      }
      p?.lineTo(x1, y1);
    };
    edge(-w / 2, -h / 2, w / 2, -h / 2, nx, 0);
    edge(w / 2, -h / 2, w / 2, h / 2, ny, Math.PI / 2);
    edge(w / 2, h / 2, -w / 2, h / 2, nx, Math.PI);
    edge(-w / 2, h / 2, -w / 2, -h / 2, ny, -Math.PI / 2);
    p.closePath();
    paths.set(key, p);
  }
  c.fillStyle = color;
  c.fill(p);
}

const petal = 'M0 0C-.13-.1-.14-.36 0-.4 .14-.36 .13-.1 0 0Z';

export const STICKERS: Record<StickerKey, StickerDef> = {
  heart: { label: 'Heart', w: 130, h: 120, color: RED, draw: (c, k) => cutout(c, HEART, k) },
  heartline: {
    label: 'Drawn heart', w: 130, h: 120, color: RED,
    draw: (c, k) => pen(c, 'M.02 .4C-.2 .24-.5 0-.44-.24-.39-.45-.1-.42 0-.16 .06-.42 .38-.46 .44-.24 .5 .02 .16 .28-.04 .43', k, 0.055),
  },
  hearts: {
    label: 'Little hearts', w: 190, h: 130, color: RED,
    draw: (c, k) => {
      for (const [x, y, s, r] of [[-0.27, 0.08, 0.42, -0.25], [0.08, -0.12, 0.3, 0.15], [0.33, 0.12, 0.24, 0.3]]) {
        c.save();
        c.translate(x, y);
        c.rotate(r);
        c.scale(s, s);
        c.shadowColor = 'transparent';
        c.fillStyle = k;
        c.fill(P(HEART));
        c.restore();
      }
    },
  },
  star: { label: 'Star', w: 130, h: 130, color: AMBER, draw: (c, k) => cutout(c, STAR, k) },
  starline: {
    label: 'Drawn star', w: 120, h: 120, color: AMBER,
    draw: (c, k) => pen(c, 'M-.29 .45C-.18 .1-.1-.2 .03-.46 .1-.2 .2 .14 .31 .43 .08 .26-.22 .06-.46-.1-.16-.11 .18-.12 .47-.13 .2 .07-.06 .27-.29 .45', k, 0.05),
  },
  sparkle: { label: 'Sparkle', w: 110, h: 110, color: GREEN, draw: (c, k) => cutout(c, SPARK, k) },
  sparkles: {
    label: 'Glints', w: 150, h: 150, color: AMBER,
    draw: (c, k) => {
      for (const [x, y, s] of [[-0.12, 0.08, 0.66], [0.3, -0.28, 0.34], [0.33, 0.3, 0.22]]) {
        c.save();
        c.translate(x, y);
        c.scale(s, s);
        c.shadowColor = 'transparent';
        c.fillStyle = k;
        c.fill(P(SPARK));
        c.restore();
      }
    },
  },
  flash: { label: 'Flash', w: 110, h: 130, color: AMBER, draw: (c, k) => cutout(c, 'M-.05-.5 .25-.5 .06-.1 .3-.1-.15 .5 0 .02-.25 .02Z', k) },
  crown: { label: 'Crown', w: 140, h: 110, color: AMBER, draw: (c, k) => cutout(c, 'M-.42 .3-.46-.24-.2 0 0-.36 .2 0 .46-.24 .42 .3Z', k) },
  cherries: {
    label: 'Cherries', w: 130, h: 130, color: RED,
    draw: (c, k) => {
      const stems = 'M-.17 .1Q-.08-.22 .12-.42M.19 .04Q.12-.2 .12-.42';
      const l = 'M-.35 .26A.17 .17 0 1 0-.01 .26 .17 .17 0 1 0-.35 .26Z';
      const r = 'M.03 .2A.17 .17 0 1 0 .37 .2 .17 .17 0 1 0 .03 .2Z';
      c.strokeStyle = CUT;
      c.lineWidth = 0.17;
      c.stroke(P(stems));
      pen(c, stems, GREEN, 0.05);
      cutout(c, l, k);
      cutout(c, r, k);
      pen(c, 'M-.26 .19Q-.24 .15-.2 .14M.12 .13Q.14 .09 .18 .08', CUT, 0.035);
    },
  },
  daisy: {
    label: 'Daisy', w: 150, h: 150, color: '#fbf8f1',
    draw: (c, k) => {
      for (let i = 0; i < 11; i++) {
        c.save();
        c.rotate((i / 11) * Math.PI * 2 + (i % 2) * 0.05);
        c.scale(1, i % 3 === 0 ? 1.12 : 1.2);
        c.fillStyle = k;
        c.fill(P(petal));
        c.shadowColor = 'transparent';
        c.strokeStyle = 'rgba(27,26,23,.28)';
        c.lineWidth = 0.01;
        c.stroke(P(petal));
        c.restore();
      }
      c.shadowColor = 'transparent';
      c.fillStyle = AMBER;
      c.beginPath();
      c.arc(0, 0, 0.13, 0, 7);
      c.fill();
      c.fillStyle = 'rgba(142,75,20,.45)';
      for (let i = 0; i < 14; i++) {
        c.beginPath();
        c.arc(Math.cos(i * 2.4) * 0.028 * Math.sqrt(i), Math.sin(i * 2.4) * 0.028 * Math.sqrt(i), 0.012, 0, 7);
        c.fill();
      }
    },
  },
  rose: {
    label: 'Rose', w: 140, h: 220, color: RED,
    draw: (c, k) => {
      c.shadowColor = 'transparent';
      pen(c, 'M0-.3C.05 0-.06 .3 .02 .76', '#3d5b41', 0.035);
      c.fillStyle = '#3d5b41';
      c.fill(P('M0 .16C.1 0 .3-.02 .4 .02 .34 .16 .16 .24 0 .2ZM-.01 .42C-.1 .26-.28 .22-.38 .26-.34 .4-.16 .5-.01 .46Z'));
      c.fillStyle = k;
      c.fill(P('M0-.76C.2-.8 .36-.64 .32-.44 .29-.27 .14-.2 0-.2-.16-.2-.3-.28-.32-.46-.34-.66-.2-.78 0-.76Z'));
      pen(c, 'M-.3-.52C-.2-.36 .1-.32 .3-.52M-.2-.68C-.16-.48 .12-.46 .2-.66M-.08-.66C-.1-.74 .06-.76 .08-.68 .1-.58-.04-.56-.02-.64M-.22-.32C-.08-.24 .1-.24 .22-.33', 'rgba(255,225,215,.55)', 0.018);
    },
  },
  sprig: {
    label: 'Pressed leaf', w: 130, h: 230, color: '#5d7355',
    draw: (c, k) => {
      pen(c, 'M.04 .86C-.06 .4 .08-.2 0-.8', k, 0.02);
      c.fillStyle = k;
      for (let i = 0; i < 6; i++) {
        for (const side of [-1, 1]) {
          c.save();
          c.translate(0, 0.52 - i * 0.24);
          c.rotate(side * (0.85 - i * 0.05));
          c.scale(0.92 - i * 0.09, 0.92 - i * 0.09);
          c.globalAlpha *= side < 0 ? 0.9 : 0.78;
          c.fill(P(petal));
          c.restore();
        }
      }
      c.save();
      c.translate(0, -0.72);
      c.scale(0.4, 0.4);
      c.fill(P(petal));
      c.restore();
    },
  },
  tape: { label: 'Paper tape', w: 230, h: 56, color: '#e3cf9d', draw: tape(() => undefined) },
  tapecheck: {
    label: 'Gingham tape', w: 230, h: 56, color: '#f3e4dc',
    draw: tape((c) => {
      c.fillStyle = 'rgba(142,31,43,.42)';
      for (let i = 0; i < 13; i++) c.fillRect(-0.5 + i * 0.08, -0.12, 0.04, 0.24);
      for (let i = 0; i < 3; i++) c.fillRect(-0.5, -0.12 + i * 0.08, 1, 0.04);
    }),
  },
  tapestripe: {
    label: 'Striped tape', w: 230, h: 56, color: '#8fae9f',
    draw: tape((c) => {
      c.strokeStyle = 'rgba(251,248,241,.6)';
      c.lineWidth = 0.028;
      c.beginPath();
      for (let i = -8; i < 9; i++) {
        c.moveTo(i * 0.075, 0.13);
        c.lineTo(i * 0.075 + 0.12, -0.13);
      }
      c.stroke();
    }),
  },
  clip: {
    label: 'Paper clip', w: 54, h: 150,
    draw: (c) => {
      const d = 'M-.32-.7V.75A.33 .33 0 0 0 .34 .75V-1A.24 .24 0 0 0-.14-1V.6A.12 .12 0 0 0 .13 .6V-.6';
      c.strokeStyle = '#7d8783';
      c.lineWidth = 0.13;
      c.stroke(P(d));
      pen(c, d, '#dfe3de', 0.05);
    },
  },
  stamp: {
    label: 'Postage stamp', w: 150, h: 185, color: GREEN,
    draw: (c, k) => {
      perforated(c, 0.98, 1.21, 0.026, CUT);
      c.shadowColor = 'transparent';
      c.fillStyle = k;
      c.fillRect(-0.39, -0.505, 0.78, 1.01);
      // The booth: roof sign, curtain, stool.
      c.fillStyle = CUT;
      c.fillRect(-0.26, -0.24, 0.52, 0.56);
      c.fillStyle = AMBER;
      c.fillRect(-0.3, -0.33, 0.6, 0.12);
      c.fillStyle = RED;
      c.fill(P('M-.22-.17H.1C.08-.02 .12 .1 .08 .2H-.22Z'));
      pen(c, 'M-.14-.17V.2M-.06-.17V.2M.02-.17V.2', 'rgba(0,0,0,.28)', 0.012);
      pen(c, 'M.02 .22H.2M.11 .22V.32', INK, 0.025);
      words(c, 'FOUR POSES', CUT, 0.088, 0.42, 'type');
      words(c, '5c', CUT, 0.12, -0.42, 'type');
    },
  },
  postmark: {
    label: 'Postmark', w: 260, h: 130, color: INK,
    draw: (c, k) => {
      c.globalAlpha *= 0.62;
      pen(c, 'M-.46 0A.2 .2 0 1 0-.06 0 .2 .2 0 1 0-.46 0ZM-.41 0A.15 .15 0 1 0-.11 0 .15 .15 0 1 0-.41 0Z', k, 0.011);
      pen(c, 'M-.03-.12C.07-.17 .13-.07 .23-.12S.4-.07 .48-.12M-.02-.04C.08-.09 .14 .01 .24-.04S.41 .01 .49-.04M-.02 .04C.08-.01 .14 .09 .24 .04S.41 .09 .49 .04M-.03 .12C.07 .07 .13 .17 .23 .12S.4 .17 .48 .12', k, 0.011);
      c.save();
      c.translate(-0.26, 0);
      c.rotate(-0.15);
      words(c, 'WITH', k, 0.055, -0.035, 'type');
      words(c, 'LOVE', k, 0.055, 0.04, 'type');
      c.restore();
    },
  },
  ticket: {
    label: 'Ticket', w: 240, h: 120, color: AMBER,
    draw: (c, k) => {
      c.fillStyle = k;
      c.fill(P('M-.5-.24H.5V-.06A.06 .06 0 0 0 .5 .06V.24H-.5V.06A.06 .06 0 0 0-.5-.06Z'));
      c.shadowColor = 'transparent';
      c.strokeStyle = 'rgba(27,26,23,.7)';
      c.lineWidth = 0.008;
      c.strokeRect(-0.41, -0.19, 0.82, 0.38);
      words(c, 'ADMIT TWO', INK, 0.125, -0.02, 'type');
      words(c, 'No. 001962', INK, 0.058, 0.115, 'type');
    },
  },
  filmmark: {
    label: 'Film marking', w: 230, h: 60, color: AMBER,
    draw: (c, k) => {
      c.shadowColor = 'transparent';
      c.fillStyle = k;
      c.fill(P('M-.1-.055 .01 0-.1 .055Z'));
      words(c, '24', k, 0.17, 0.01, 'type');
      c.save();
      c.translate(-0.3, 0);
      words(c, '24', k, 0.17, 0.01, 'type');
      c.restore();
      c.save();
      c.translate(0.3, 0);
      words(c, '24A', k, 0.17, 0.01, 'type');
      c.restore();
      c.fillStyle = k;
    },
  },
  arrow: {
    label: 'Arrow', w: 190, h: 130, color: INK,
    draw: (c, k) => pen(c, 'M-.45-.22C-.24-.34 .02-.24 0-.06-.02 .08-.18 .06-.14-.06-.08-.22 .22-.08 .4 .22M.21 .2C.28 .22 .35 .23 .42 .25 .42 .17 .44 .09 .45 .02', k, 0.024),
  },
  loop: {
    label: 'Squiggle', w: 220, h: 80, color: RED,
    draw: (c, k) => pen(c, 'M-.48 .05C-.4-.16-.28-.16-.27 .02-.26 .16-.36 .15-.34 .02-.31-.16-.1-.17-.08 .02-.07 .16-.17 .15-.15 .02-.12-.16 .1-.17 .11 .02 .12 .16 .02 .15 .04 .02 .08-.17 .34-.15 .48 .04', k, 0.02),
  },
  circle: {
    label: 'Circled', w: 330, h: 260, color: RED,
    draw: (c, k) => pen(c, 'M.12-.37C-.2-.42-.49-.22-.47 .04-.45 .3-.12 .39 .14 .34 .4 .29 .5 .1 .46-.08 .41-.3 .1-.42-.2-.33', k, 0.017),
  },
  underline: {
    label: 'Underline', w: 280, h: 40, color: RED,
    draw: (c, k) => pen(c, 'M-.48 .01C-.2-.045 .16-.05 .47-.02 .2-.01-.1 .01-.3 .06-.06 .035 .14 .03 .3 .04', k, 0.016),
  },
  markticket: {
    label: 'Booth ticket', w: 250, h: 76, color: AMBER,
    draw: (c, k, note) => {
      const ink = isDark(k) ? CUT : INK;
      c.fillStyle = k;
      c.fill(P('M-.5-.152H-.325A.02 .02 0 0 0-.285-.152H.5V-.03A.03 .03 0 0 0 .5 .03V.152H-.285A.02 .02 0 0 0-.325 .152H-.5V.03A.03 .03 0 0 0-.5-.03Z'));
      c.shadowColor = 'transparent';
      c.save();
      c.setLineDash([0.012, 0.016]);
      c.lineCap = 'butt';
      pen(c, 'M-.305-.118V.118', ink, 0.006);
      c.restore();
      // A tiny strip of four on the stub.
      c.save();
      c.translate(-0.4, 0);
      c.rotate(-0.08);
      c.fillStyle = CUT;
      c.fillRect(-0.037, -0.118, 0.074, 0.236);
      c.fillStyle = RED;
      for (let i = 0; i < 4; i++) c.fillRect(-0.027, -0.107 + i * 0.05, 0.054, 0.042);
      c.restore();
      c.save();
      c.translate(0.095, 0);
      words(c, 'FOUR POSES', isDark(k) ? CUT : RED, 0.099, -0.034, 'sign');
      words(c, note ? `Photo booth, ${note}` : 'Photo booth', ink, 0.047, 0.066, 'type');
      c.restore();
    },
  },
  markstamp: {
    label: 'Booth stamp', w: 250, h: 82, color: INK,
    draw: (c, k, note) => {
      c.globalAlpha *= 0.88;
      pen(c, 'M-.44-.155H.44A.05 .05 0 0 1 .49-.105V.105A.05 .05 0 0 1 .44 .155H-.44A.05 .05 0 0 1-.49 .105V-.105A.05 .05 0 0 1-.44-.155Z', k, 0.013);
      pen(c, 'M-.435-.133H.435A.033 .033 0 0 1 .468-.1V.1A.033 .033 0 0 1 .435 .133H-.435A.033 .033 0 0 1-.468 .1V-.1A.033 .033 0 0 1-.435-.133Z', k, 0.005);
      words(c, 'FOUR POSES', k, 0.119, -0.034, 'sign');
      words(c, note ? `Photo booth, ${note}` : 'Photo booth', k, 0.054, 0.076, 'type');
    },
  },
  marksign: {
    label: 'Booth sign', w: 250, h: 76,
    draw: (c) => {
      const board = P('M-.47-.152H.47A.03 .03 0 0 1 .5-.122V.122A.03 .03 0 0 1 .47 .152H-.47A.03 .03 0 0 1-.5 .122V-.122A.03 .03 0 0 1-.47-.152Z');
      c.fillStyle = RED;
      c.fill(board);
      c.shadowColor = 'transparent';
      c.strokeStyle = '#c9cfca';
      c.lineWidth = 0.012;
      c.stroke(board);
      c.fillStyle = '#ffdf94';
      const bulb = (x: number, y: number) => {
        c.beginPath();
        c.arc(x, y, 0.0105, 0, Math.PI * 2);
        c.fill();
      };
      for (let i = 0; i < 17; i++) {
        bulb(-0.464 + i * 0.058, -0.117);
        bulb(-0.464 + i * 0.058, 0.117);
      }
      for (const y of [-0.059, 0, 0.059]) {
        bulb(-0.464, y);
        bulb(0.464, y);
      }
      words(c, 'FOUR POSES', '#5a0f19', 0.122, 0.011, 'sign');
      words(c, 'FOUR POSES', AMBER, 0.122, 0.003, 'sign');
    },
  },
  xoxo: { label: 'xoxo', w: 190, h: 90, color: RED, draw: (c, k) => handCut(c, 'xoxo', k, 0.46) },
  thisone: { label: 'this one!', w: 230, h: 80, color: INK, draw: (c, k) => handCut(c, 'this one!', k, 0.3) },
  us: { label: 'us', w: 120, h: 100, color: INK, draw: (c, k) => handCut(c, 'us', k, 0.72) },
};

function handCut(c: CanvasRenderingContext2D, text: string, color: string, px: number): void {
  c.shadowColor = 'transparent';
  words(c, text, color, px);
}

export const STICKER_SETS: { label: string; keys: StickerKey[] }[] = [
  { label: 'Love', keys: ['heart', 'heartline', 'hearts', 'rose', 'xoxo', 'us', 'cherries'] },
  { label: 'Scrapbook', keys: ['tape', 'tapecheck', 'tapestripe', 'clip', 'daisy', 'sprig', 'stamp', 'postmark', 'ticket'] },
  { label: 'Pen marks', keys: ['arrow', 'circle', 'underline', 'loop', 'starline', 'thisone', 'filmmark'] },
  { label: 'Cut-outs', keys: ['star', 'sparkle', 'sparkles', 'flash', 'crown'] },
];

/** Offered on the save screen and when the mark is picked, never in the sticker sheet. */
export const MARKS: Record<MarkKey, { label: string; sticker: StickerKey }> = {
  ticket: { label: 'Ticket', sticker: 'markticket' },
  stamp: { label: 'Ink stamp', sticker: 'markstamp' },
  sign: { label: 'Lit sign', sticker: 'marksign' },
};
export const MARK_KEYS = Object.keys(MARKS) as MarkKey[];

export const STICKER_COLORS = [RED, ROSE, AMBER, GREEN, BLUE, INK, CUT];

/** Things that sit on the page and cast a little shadow. Pen marks do not. */
const LIFTED = new Set<StickerKey>(['markticket', 'marksign', 'heart', 'star', 'sparkle', 'flash', 'crown', 'cherries', 'tape', 'tapecheck', 'tapestripe', 'clip', 'stamp', 'ticket', 'daisy']);

/** Draws a sticker centred on the current origin. `px` is the canvas pixels per scene unit, for the shadow. */
export function drawSticker(ctx: CanvasRenderingContext2D, key: StickerKey, color: string | undefined, px: number, note = ''): void {
  const s = STICKERS[key];
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.scale(s.w, s.w);
  if (LIFTED.has(key)) {
    ctx.shadowColor = 'rgba(20, 14, 8, 0.28)';
    ctx.shadowBlur = 7 * px;
    ctx.shadowOffsetY = 3 * px;
  }
  s.draw(ctx, color ?? s.color ?? INK, note);
  ctx.restore();
}
