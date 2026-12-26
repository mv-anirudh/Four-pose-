'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Choice } from './controls';
import Icon from './Icon';
import type { Studio } from './useStudio';
import { makeOutput, type FileKind, type Output, type OutputKind } from '@/lib/export';
import { FORMATS } from '@/lib/formats';
import { markOf } from '@/lib/scene';
import { MARK_KEYS, MARKS } from '@/lib/stickers';
import type { MarkKey } from '@/lib/types';
import { inAppName, isInAppBrowser } from '@/lib/inapp';

interface Shown extends Output {
  /** A blob link, or a data link inside app browsers, where only a data link can be saved by a long press. */
  src: string;
}

const MIME: Record<FileKind, string> = { png: 'image/png', jpeg: 'image/jpeg' };

function asDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

function filesOf(list: Shown[]): File[] {
  return list.map((o) => new File([o.blob], o.name, { type: o.blob.type }));
}

function canShare(files: File[]): boolean {
  try {
    return Boolean(navigator.canShare?.({ files }));
  } catch {
    return false;
  }
}

export default function Finish({ s, onBack, onNew }: { s: Studio; onBack: () => void; onNew: () => void }) {
  const { doc, project, photos } = s;
  const strip = doc.format === 'strip';
  const [kind, setKind] = useState<OutputKind>('image');
  const [file, setFile] = useState<FileKind>('png');
  const [all, setAll] = useState(false);
  const [made, setMade] = useState<{ key: string; list: Shown[] } | null>(null);
  const [failed, setFailed] = useState('');
  const [said, setSaid] = useState('');
  const [saved, setSaved] = useState(false);
  const [inApp] = useState(isInAppBrowser);
  const [app] = useState(inAppName);
  const urls = useRef<string[]>([]);

  const docs = useMemo(() => (all ? project.docs : [doc]), [all, project.docs, doc]);
  const key = `${kind}|${file}|${all}|${docs.map((d) => `${d.id}${d.signature}`).join()}`;

  // The picture on this screen is the finished file itself, so what you see is what you save.
  useEffect(() => {
    let gone = false;
    const run = async () => {
      setFailed('');
      try {
        const list: Shown[] = [];
        for (const [i, d] of docs.entries()) {
          const out = await makeOutput(d, photos, kind, file, i);
          if (gone) return;
          let src: string;
          if (inApp) src = await asDataUrl(out.blob);
          else {
            src = URL.createObjectURL(out.blob);
            urls.current.push(src);
          }
          list.push({ ...out, src });
        }
        if (gone) return;
        const keep = new Set(list.map((o) => o.src));
        urls.current = urls.current.filter((u) => {
          if (keep.has(u)) return true;
          URL.revokeObjectURL(u);
          return false;
        });
        setMade({ key, list });
      } catch {
        if (!gone) setFailed("The image couldn't be made. This phone may be low on memory: close other tabs, then try again.");
      }
    };
    // Let the screen appear before the heavy drawing starts.
    const t = setTimeout(() => void run(), 60);
    return () => {
      gone = true;
      clearTimeout(t);
    };
  }, [docs, photos, kind, file, inApp, key]);

  useEffect(() => {
    const list = urls;
    return () => list.current.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const ready = made?.key === key ? made.list : null;
  const shown = made?.list ?? [];
  const shareable = useMemo(() => (ready ? canShare(filesOf(ready)) : false), [ready]);
  const social = !strip && doc.format !== 'wallpaper' && kind === 'image';

  const share = async () => {
    if (!ready) return;
    setSaid('');
    try {
      await navigator.share({ files: filesOf(ready) });
      setSaved(true);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) setSaid("Sharing didn't work here. Save the image, then post it from your gallery.");
    }
  };

  const save = async () => {
    if (!ready) return;
    for (const o of ready) {
      const a = document.createElement('a');
      a.href = o.src;
      a.download = o.name;
      document.body.append(a);
      a.click();
      a.remove();
      // Browsers drop downloads that start in the same instant.
      await new Promise((r) => setTimeout(r, 350));
    }
    setSaved(true);
    setSaid(ready.length > 1 ? `${ready.length} images saved. Look in your downloads.` : 'Saved. Look in your downloads.');
  };

  const sign = (signature: MarkKey | false) => s.changeProject((p) => ({ ...p, docs: p.docs.map((d) => ({ ...d, signature })) }));

  return (
    <main className="finish">
      <header className="bar">
        <button type="button" className="icon-btn" aria-label="Back to editing" onClick={onBack}><Icon name="back" /></button>
        <h1>Your memory is ready</h1>
      </header>

      <div className="delivery">
        <div className="slot" aria-hidden="true" />
        <div className={kind === 'cutout' ? 'delivered is-cutout' : 'delivered'} data-many={shown.length > 1} aria-busy={!ready}>
          {shown.map((o, i) => (
            // A plain img on purpose: a long press can only save a real image element.
            // eslint-disable-next-line @next/next/no-img-element
            <img key={`${i}-${made?.key.split('|')[2]}`} src={o.src} width={o.w} height={o.h} alt={shown.length > 1 ? `Version ${i + 1}` : 'Your finished image'} />
          ))}
          {!shown.length && !failed && <p className="developing" role="status">Developing…</p>}
        </div>
      </div>

      <div className="counter">
        {failed && <p className="warn" role="alert">{failed}</p>}
        {inApp && (
          <p className="how">
            <strong>Press and hold the picture, then choose Save image.</strong> {app ? `${app}’s` : 'This app’s'} own browser blocks downloads. If holding doesn’t work, open the menu and choose Open in browser.
          </p>
        )}
        <div className="counter-do">
          {shareable && (
            <button type="button" className="btn btn-primary btn-big" onClick={() => void share()}>
              <Icon name="share" size={20} />{social ? 'Share to Instagram' : 'Share'}
            </button>
          )}
          {!inApp && (
            <button type="button" className={shareable ? 'btn btn-big' : 'btn btn-primary btn-big'} disabled={!ready} onClick={() => void save()}>
              <Icon name="save" size={20} />{ready ? (ready.length > 1 ? `Save ${ready.length} images` : 'Save image') : 'Developing…'}
            </button>
          )}
        </div>
        {shareable && social && <p className="note">Your phone&rsquo;s share menu opens next. Pick Instagram, then {doc.format === 'story' ? 'Story' : 'Feed'}.</p>}
        {said && <p className="note" role="status">{said}</p>}
        {social && (saved || !shareable) && (
          <p className="note">
            {shareable ? '' : 'A browser can’t post to Instagram for you. Save the image first, then '}
            <a href="https://www.instagram.com/" target="_blank" rel="noreferrer">{shareable ? 'Open Instagram' : 'open Instagram'}</a>
            {shareable ? '' : ' and pick it from your gallery.'}
          </p>
        )}

        <div className="mark">
          <h2>Booth mark</h2>
          <Choice<MarkKey | 'none'> label="Booth mark" value={markOf(doc) ?? 'none'} onChange={(v) => sign(v === 'none' ? false : v)}
            options={[...MARK_KEYS.map((key) => ({ key, label: MARKS[key].label })), { key: 'none' as const, label: 'None' }]} />
          <p className="note">A keepsake from the booth. Four Poses is free, and this is how friends find it.</p>
        </div>

        <details className="more">
          <summary>File options</summary>
          <Choice<OutputKind>
            label="What to save" value={kind} onChange={(v) => { setKind(v); setSaid(''); }}
            options={[{ key: 'image', label: strip ? 'Strip' : FORMATS[doc.format].label }, { key: 'cutout', label: 'See-through' }, ...(strip ? [{ key: 'sheet' as const, label: '4 × 6 print' }] : [])]}
          />
          <p className="note">
            {kind === 'cutout'
              ? 'Only the prints and decorations, on a transparent PNG. Good for layering over a video.'
              : kind === 'sheet'
                ? 'Print it at 4 by 6 inches. Two strips fit side by side, with a line to cut along.'
                : `${shown[0] ? `${shown[0].w} × ${shown[0].h} pixels. ` : ''}${file === 'png' ? 'PNG keeps every detail.' : 'JPEG is a smaller file.'}`}
          </p>
          {kind !== 'cutout' && <Choice<FileKind> label="File type" value={file} onChange={setFile} options={(Object.keys(MIME) as FileKind[]).map((f) => ({ key: f, label: f.toUpperCase() }))} />}
          {project.docs.length > 1 && (
            <label className="check"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />Save all {project.docs.length} versions together</label>
          )}
        </details>
        <button type="button" className="link" onClick={onNew}>Make another</button>
      </div>
    </main>
  );
}
