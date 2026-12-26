/* One icon set, drawn on a 24 grid with a 1.75 line. */

const ICONS = {
  back: 'M15 5l-7 7 7 7',
  undo: 'M8 5L4 9l4 4M4 9h10a5.5 5.5 0 010 11h-3',
  redo: 'M16 5l4 4-4 4M20 9H10a5.5 5.5 0 000 11h3',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.2a2.8 2.8 0 100 5.6 2.8 2.8 0 000-5.6z',
  compare: 'M12 3v18M12 6H4.5v12H12M15 6h1.5M19.5 6v2M19.5 11v2M19.5 16v2M15 18h1.5',
  layout: 'M4 4h7v16H4zM14 4h6v7h-6zM14 14h6v6h-6z',
  photos: 'M4 7h13v13H4zM7 4h13v13M4 16.5l4-4 3.5 3.5 2-2 3.5 3.5M12.5 10.6v.01',
  film: 'M4 4h16v16H4zM8 4v16M16 4v16M4 8h4M4 12h4M4 16h4M16 8h4M16 12h4M16 16h4',
  backdrop: 'M3 4h18M5 4c.5 6-.2 11-1 16M19 4c-.5 6 .2 11 1 16M9.5 4c.4 6 .3 11 0 16M14.5 4c-.4 6-.3 11 0 16',
  text: 'M5 7V5h14v2M12 5v14M9 19h6',
  sticker: 'M12 20C4.5 15 3.2 11 4.4 8.2 5.8 5 10 5 12 8.6 14 5 18.2 5 19.6 8.2 20.8 11 19.5 15 12 20z',
  effects: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4M4 12h16',
  dice: 'M5 5h14v14H5zM9 9v.01M15 9v.01M12 12v.01M9 15v.01M15 15v.01',
  shuffle: 'M4 7h3.5c5 0 4 10 9 10H20M4 17h3.5c1.8 0 2.8-1.3 3.6-2.9M13 9.6C13.8 8.1 14.8 7 16.5 7H20M17.5 4.5L20 7l-2.5 2.5M17.5 14.5L20 17l-2.5 2.5',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  trash: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 10.5v6M14 10.5v6',
  copy: 'M8 8h12v12H8zM16 8V4H4v12h4',
  front: 'M8 8h12v12H8zM4 13V4h9',
  reset: 'M5 12a7 7 0 107-7H8M10.5 2L7.5 5l3 3',
  turn: 'M19 11A7 7 0 106.5 16M19 5v6h-6',
  swap: 'M4 8h14M15 5l3 3-3 3M20 16H6M9 13l-3 3 3 3',
  camera: 'M3.5 7.5H8L9.5 5h5L16 7.5h4.5v12h-17zM12 9.5a3.8 3.8 0 100 7.6 3.8 3.8 0 000-7.6z',
  flip: 'M4 12a8 8 0 0114-5.3L20 9M20 4v5h-5M20 12a8 8 0 01-14 5.3L4 15M4 20v-5h5',
  sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 010 6M18 6.5a8 8 0 010 11',
  mute: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3',
  share: 'M12 15V3.5M8 7l4-3.5L16 7M7 11H5v9.5h14V11h-2',
  save: 'M12 4v11.5M7.5 11.5L12 16l4.5-4.5M5 20h14',
  up: 'M6 14.5l6-6 6 6',
  down: 'M6 9.5l6 6 6-6',
  left: 'M4 6h16M4 12h10M4 18h13',
  center: 'M4 6h16M7 12h10M5.5 18h13',
  right: 'M4 6h16M10 12h10M7 18h13',
} as const;

export type IconName = keyof typeof ICONS;

export default function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}
