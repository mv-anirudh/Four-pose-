'use client';

import { useEffect, useRef, useState } from 'react';
import Icon, { type IconName } from './Icon';
import PickedPanel from './PickedPanel';
import Preview from './Preview';
import { BackdropSheet, EffectsSheet, FilmSheet, LayoutSheet, PhotosSheet, StickerSheet, TextSheet, type SheetKey } from './sheets';
import Stage from './Stage';
import type { Studio } from './useStudio';

const TABS: { key: SheetKey; label: string; icon: IconName }[] = [
  { key: 'layout', label: 'Layout', icon: 'layout' },
  { key: 'photos', label: 'Photos', icon: 'photos' },
  { key: 'film', label: 'Filters', icon: 'film' },
  { key: 'backdrop', label: 'Backdrop', icon: 'backdrop' },
  { key: 'text', label: 'Text', icon: 'text' },
  { key: 'stickers', label: 'Stickers', icon: 'sticker' },
  { key: 'effects', label: 'Effects', icon: 'effects' },
];

interface Props {
  s: Studio;
  printKey: number;
  status: string;
  onBack: () => void;
  onAdd: (slot: number | null) => void;
  onCamera: () => void;
  onFinish: () => void;
}

export default function Editor({ s, printKey, status, onBack, onAdd, onCamera, onFinish }: Props) {
  const [tab, setTab] = useState<SheetKey | null>('layout');
  const [tall, setTall] = useState(false);
  const [compare, setCompare] = useState(false);
  const [preview, setPreview] = useState(false);
  const [editText, setEditText] = useState(0);
  const pull = useRef<number | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const { selection, project, undo, redo, select } = s;

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (typing && (e.target as HTMLInputElement).type !== 'range') return;
      const k = e.key.toLowerCase();
      if (k === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (k === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [undo, redo]);

  // A new sheet starts at its top.
  useEffect(() => {
    body.current?.scrollTo(0, 0);
  }, [tab, selection?.id]);

  const open = (key: SheetKey) => {
    // A second tap on the same tool puts the sheet away.
    setTab(tab === key && !selection ? null : key);
    select(null);
  };

  const showSheet = selection !== null || tab !== null;

  return (
    <div className={tall && showSheet ? 'editor is-tall' : 'editor'}>
      <header className="bar">
        <button type="button" className="icon-btn" aria-label="Back to the front page" onClick={onBack}><Icon name="back" /></button>
        <button type="button" className="icon-btn" aria-label="Undo" disabled={!s.canUndo} onClick={undo}><Icon name="undo" /></button>
        <button type="button" className="icon-btn" aria-label="Redo" disabled={!s.canRedo} onClick={redo}><Icon name="redo" /></button>
        <span className="bar-gap" />
        <button type="button" className="icon-btn" aria-label="Before and after" title="Before and after" aria-pressed={compare} onClick={() => setCompare(!compare)}><Icon name="compare" /></button>
        <button type="button" className="icon-btn" aria-label="Preview" title="Preview" onClick={() => { select(null); setPreview(true); }}><Icon name="eye" /></button>
        <button type="button" className="btn btn-primary" onClick={onFinish}>Save or share</button>
      </header>

      <main className="desk">
        <h1 className="sr-only">Story studio</h1>
        <Stage s={s} compare={compare} printKey={printKey} onEditText={() => setEditText((n) => n + 1)} />
        {compare && <p className="flag" role="status">Showing your photos before the film</p>}
        {project.docs.length > 1 && (
          <div className="versions" role="group" aria-label="Versions">
            {project.docs.map((d, i) => (
              <button key={d.id} type="button" aria-label={`Version ${i + 1}`} aria-pressed={i === project.active} onClick={() => s.changeProject((p) => ({ ...p, active: i }))}>{i + 1}</button>
            ))}
          </div>
        )}
        {status && <p className="flag flag-warn" role="alert">{status}</p>}
      </main>

      {showSheet && (
        <section className="sheet" aria-label={selection ? 'Selected item' : (TABS.find((t) => t.key === tab)?.label ?? '')}>
          <button
            type="button" className="grip" aria-label={tall ? 'Make this panel shorter' : 'Make this panel taller'} aria-expanded={tall}
            onPointerDown={(e) => { pull.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); }}
            onPointerUp={(e) => {
              const from = pull.current;
              pull.current = null;
              if (from === null) return;
              const by = e.clientY - from;
              if (Math.abs(by) < 8) return;
              if (by < 0) setTall(true);
              else if (tall) setTall(false);
              else { setTab(null); select(null); }
              // The click that follows a drag must not undo it.
              e.currentTarget.dataset.dragged = '1';
            }}
            onClick={(e) => {
              if (e.currentTarget.dataset.dragged) delete e.currentTarget.dataset.dragged;
              else setTall(!tall);
            }}
          />
          <div className="sheet-body" ref={body}>
            {selection ? (
              <PickedPanel s={s} editText={editText} onReplace={(slot) => onAdd(slot)} />
            ) : (
              <>
                {tab === 'layout' && <LayoutSheet s={s} />}
                {tab === 'photos' && <PhotosSheet s={s} onAdd={() => onAdd(null)} onCamera={onCamera} />}
                {tab === 'film' && <FilmSheet s={s} />}
                {tab === 'backdrop' && <BackdropSheet s={s} />}
                {tab === 'text' && <TextSheet s={s} />}
                {tab === 'stickers' && <StickerSheet s={s} />}
                {tab === 'effects' && <EffectsSheet s={s} />}
              </>
            )}
          </div>
        </section>
      )}

      <nav className="tools" aria-label="Editing tools">
        {TABS.map((t) => (
          <button key={t.key} type="button" aria-pressed={tab === t.key && !selection} onClick={() => open(t.key)}>
            <Icon name={t.icon} size={22} />
            {t.label}
          </button>
        ))}
      </nav>

      {preview && <Preview s={s} onClose={() => setPreview(false)} />}
    </div>
  );
}
