/* Shared types. A Doc is what the person edits; a Scene is what gets drawn. */

export type FormatKey = 'story' | 'post' | 'square' | 'wallpaper' | 'strip';
export type LayoutKey = 'strip4' | 'strip3' | 'strip2' | 'grid4' | 'single';

export type FilmKey =
  | 'none'
  | 'golden'
  | 'glasshouse'
  | 'silver'
  | 'disposable'
  | 'flashbulb'
  | 'faded'
  | 'sepia'
  | 'sugar'
  | 'lateshow'
  | 'rosewater'
  | 'drugstore'
  | 'carnival';

export type FontKey = 'hand' | 'letter' | 'type' | 'script' | 'editorial' | 'marquee' | 'sign' | 'plain';

export type TemplateKey =
  | 'classic'
  | 'twostrips'
  | 'scrapbook'
  | 'instant'
  | 'contact'
  | 'editorial'
  | 'datenight'
  | 'birthday'
  | 'travel'
  | 'friends'
  | 'anniversary'
  | 'valentine'
  | 'photodump'
  | 'weekend'
  | 'cinema';

/** The keepsake the booth leaves on a print: Four Poses' own name, drawn as something from the booth. */
export type MarkKey = 'ticket' | 'stamp' | 'sign';

export type StickerKey =
  | 'markticket'
  | 'markstamp'
  | 'marksign'
  | 'heart'
  | 'heartline'
  | 'hearts'
  | 'star'
  | 'starline'
  | 'sparkle'
  | 'sparkles'
  | 'flash'
  | 'crown'
  | 'cherries'
  | 'daisy'
  | 'rose'
  | 'sprig'
  | 'tape'
  | 'tapecheck'
  | 'tapestripe'
  | 'clip'
  | 'stamp'
  | 'postmark'
  | 'ticket'
  | 'filmmark'
  | 'arrow'
  | 'loop'
  | 'circle'
  | 'underline'
  | 'xoxo'
  | 'thisone'
  | 'us';

/** The words a template can hold. They follow the person from template to template. */
export type Role = 'title' | 'note' | 'place' | 'names';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** How a photo sits inside its frame. ox and oy run from -1 to 1 across the spare image. */
export interface Crop {
  ox: number;
  oy: number;
  zoom: number;
  turn: 0 | 1 | 2 | 3;
}

/** A photo held in memory: a compressed full-size blob, plus small canvases for the screen. */
export interface Photo {
  id: string;
  blob: Blob;
  w: number;
  h: number;
  preview: HTMLCanvasElement;
  tiny: HTMLCanvasElement;
}

export interface Look {
  film: FilmKey;
  /** How strongly the film is applied, 0 to 1. */
  amount: number;
  /** These run from -1 to 1. */
  brightness: number;
  contrast: number;
  warmth: number;
  /** These run from 0 to 1. */
  grain: number;
  fade: number;
  vignette: number;
  leak: number;
  wear: number;
}

export interface BackgroundChoice {
  /** A key from lib/backgrounds.ts, 'colour' for a plain hex, or 'photo'. */
  key: string;
  hex?: string;
  photoId?: string;
}

export type Align = 'left' | 'center' | 'right';

export interface TextStyle {
  font: FontKey;
  size: number;
  color: string;
  align: Align;
  /** A strip of paper behind the words. */
  plate: boolean;
}

export interface FreeText extends TextStyle {
  id: string;
  text: string;
  /** Centre, as fractions of the image. */
  x: number;
  y: number;
  rot: number;
  scale: number;
}

export interface FreeSticker {
  id: string;
  sticker: StickerKey;
  x: number;
  y: number;
  rot: number;
  scale: number;
  color?: string;
}

/** Changes made on top of what a template placed. */
export interface Edit extends Partial<TextStyle> {
  dx?: number;
  dy?: number;
  rot?: number;
  scale?: number;
  z?: number;
  hidden?: boolean;
  text?: string;
}

export interface Doc {
  id: string;
  template: TemplateKey;
  format: FormatKey;
  strip: LayoutKey;
  /** Photo ids, in slot order. */
  order: string[];
  crops: Record<string, Crop>;
  look: Look;
  /** Once a film is picked by hand, changing template leaves it alone. */
  lookPicked: boolean;
  background: BackgroundChoice | null;
  paper: string | null;
  words: Partial<Record<Role, string>>;
  date: string;
  dateOn: boolean;
  texts: FreeText[];
  stickers: FreeSticker[];
  edits: Record<string, Edit>;
  /** Which booth mark to leave. 'auto' takes the one that suits the template. */
  signature: MarkKey | 'auto' | false;
}

/* ---------- Scene ---------- */

export type WindowShape = 'rect' | 'arch' | 'oval' | 'heart';

/** An opening in a print that shows a photo. Position is from the print's top left corner. */
export interface PhotoWindow extends Box {
  slot: number;
  shape?: WindowShape;
}

export interface PrintLabel {
  text: string;
  font: FontKey;
  size: number;
  /** Centre, from the print's top left corner. */
  x: number;
  y: number;
  maxW: number;
  color?: string;
  alpha?: number;
}

interface ElBase {
  id: string;
  /** Centre, in scene units. */
  x: number;
  y: number;
  rot: number;
  scale: number;
  z?: number;
}

export interface PrintEl extends ElBase {
  kind: 'print';
  w: number;
  h: number;
  windows: PhotoWindow[];
  style: 'paper' | 'bare' | 'film' | 'deckle' | 'scallop';
  paper: string;
  shadow: number;
  labels: PrintLabel[];
}

export interface TextEl extends ElBase, TextStyle {
  kind: 'text';
  role?: Role | 'date';
  text: string;
  maxW: number;
  maxLines: number;
  leading?: number;
  /** A soft shadow behind words that sit on a photo. */
  lift?: boolean;
}

export interface StickerEl extends ElBase {
  kind: 'sticker';
  sticker: StickerKey;
  color?: string;
  /** The date on a booth mark. */
  note?: string;
}

/** Drawn by the template and never selected: rules, bunting, borders. */
export interface DecorEl extends ElBase {
  kind: 'decor';
  draw: (ctx: CanvasRenderingContext2D) => void;
}

export type El = PrintEl | TextEl | StickerEl | DecorEl;
export type PickableEl = PrintEl | TextEl | StickerEl;

export interface Scene {
  W: number;
  H: number;
  background: BackgroundChoice;
  ink: string;
  accent: string;
  els: El[];
  /** How many photo slots the scene has. */
  slots: number;
}

export type Quality = 'tiny' | 'preview';

export interface StripLayout {
  label: string;
  cols: number;
  rows: number;
  fw: number;
  fh: number;
}
