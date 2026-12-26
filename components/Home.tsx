'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon';
import SceneCanvas from './SceneCanvas';
import type { DraftInfo } from '@/lib/drafts';
import { newDoc } from '@/lib/project';
import { loadSamples } from '@/lib/samples';
import { TEMPLATE_KEYS, TEMPLATES } from '@/lib/templates';
import type { Photo, TemplateKey } from '@/lib/types';

interface Props {
  draft: DraftInfo | null;
  onCreate: (template: TemplateKey) => void;
  onCamera: (template: TemplateKey) => void;
  onSamples: (template: TemplateKey, photos: Photo[]) => void;
  onResume: () => void;
  onDelete: () => void;
}

/** Which sample photos show each template off. */
const CAST: Partial<Record<TemplateKey, number[]>> = {
  twostrips: [0, 1, 2, 3, 4, 5, 6, 7],
  scrapbook: [7, 4, 1],
  datenight: [1, 5, 3],
  classic: [0, 1, 2, 3],
  instant: [4, 0, 6, 2],
  contact: [0, 1, 2, 3, 4, 5, 6, 7],
  valentine: [1, 0, 3],
  editorial: [7, 6, 4],
  photodump: [4, 1, 2, 5, 7, 6, 0],
  cinema: [6, 1, 3],
  travel: [6, 4, 7],
  friends: [0, 1, 2, 3],
  birthday: [3, 2, 0],
  anniversary: [0, 7, 4],
  weekend: [5, 6, 4],
};

export default function Home({ draft, onCreate, onCamera, onSamples, onResume, onDelete }: Props) {
  const [samples, setSamples] = useState<Photo[]>([]);
  const [at, setAt] = useState(0);
  const [asking, setAsking] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  const template = TEMPLATE_KEYS[at];

  useEffect(() => {
    let gone = false;
    loadSamples()
      .then((list) => !gone && setSamples(list))
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, []);

  const photos = useMemo(() => new Map(samples.map((p) => [p.id, p])), [samples]);
  const docs = useMemo(
    () => (samples.length ? TEMPLATE_KEYS.map((key) => newDoc(key, (CAST[key] ?? [0, 1, 2, 3]).map((i) => samples[i].id))) : []),
    [samples],
  );

  /** The print nearest the middle of the window is the one that gets used. */
  const onScroll = () => {
    const el = row.current;
    if (!el) return;
    const mid = el.scrollLeft + el.clientWidth / 2;
    let best = 0;
    let dist = Infinity;
    [...el.children].forEach((c, i) => {
      const item = c as HTMLElement;
      const d = Math.abs(item.offsetLeft + item.offsetWidth / 2 - mid);
      if (d < dist) {
        dist = d;
        best = i;
      }
    });
    if (best !== at) setAt(best);
  };

  const show = (i: number) => {
    const item = row.current?.children[i] as HTMLElement | undefined;
    if (!item || !row.current) return;
    row.current.scrollTo({ left: item.offsetLeft - (row.current.clientWidth - item.offsetWidth) / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    setAt(i);
  };

  return (
    <main className="home">
      <header className="marquee">
        <h1>Four Poses</h1>
      </header>

      <div className="home-words">
        <p className="lede">Turn your photos into a Story worth keeping.</p>
      </div>

      <section className="window" aria-label="Choose a style">
        <div className="slot" aria-hidden="true" />
        <div className="hang" ref={row} onScroll={onScroll} role="group" aria-label="Styles">
          {TEMPLATE_KEYS.map((key, i) => (
            <button key={key} type="button" className="hung" aria-pressed={i === at} aria-label={TEMPLATES[key].label} onClick={() => (i === at ? onCreate(key) : show(i))}>
              <span className="hung-print">{docs[i] && <SceneCanvas doc={docs[i]} photos={photos} width={300} quality="preview" />}</span>
            </button>
          ))}
        </div>
        <div className="window-foot">
          <button type="button" className="icon-btn" aria-label="Previous style" disabled={at === 0} onClick={() => show(at - 1)}><Icon name="back" /></button>
          <p aria-live="polite">{TEMPLATES[template].label}</p>
          <button type="button" className="icon-btn is-flipped" aria-label="Next style" disabled={at === TEMPLATE_KEYS.length - 1} onClick={() => show(at + 1)}><Icon name="back" /></button>
        </div>
      </section>

      <div className="start">
        {draft && (
          <div className="draft">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={draft.thumb} alt="" />
            {asking ? (
              <p>Delete this draft? It can&rsquo;t be brought back.</p>
            ) : (
              <p>
                <strong>You have an unfinished one</strong>
                Kept only in this browser, which may clear it. A new one replaces it.
              </p>
            )}
            <div className="draft-do">
              {asking ? (
                <>
                  <button type="button" className="btn btn-small" onClick={() => { setAsking(false); onDelete(); }}>Delete</button>
                  <button type="button" className="btn btn-small" onClick={() => setAsking(false)}>Keep</button>
                </>
              ) : (
                <>
                  <button type="button" className="btn btn-small" onClick={onResume}>Continue</button>
                  <button type="button" className="icon-btn" aria-label="Delete draft" onClick={() => setAsking(true)}><Icon name="trash" size={20} /></button>
                </>
              )}
            </div>
          </div>
        )}
        <button type="button" className="btn btn-primary btn-big" onClick={() => onCreate(template)}>Create your memories</button>
        <div className="start-more">
          <button type="button" className="btn" onClick={() => onCamera(template)}><Icon name="camera" size={20} />Use the photo booth</button>
          <button type="button" className="btn" disabled={!samples.length} onClick={() => onSamples(template, samples)}>Try with sample photos</button>
        </div>
        <p className="private"><Icon name="lock" size={18} />Your photos never leave this device.</p>
      </div>
    </main>
  );
}
