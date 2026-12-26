'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import BoothCamera from './BoothCamera';
import Editor from './Editor';
import Finish from './Finish';
import Home from './Home';
import { useStudio } from './useStudio';
import { draftInfo, type DraftInfo } from '@/lib/drafts';
import { reducedMotion } from '@/lib/feedback';
import { MAX_PHOTOS } from '@/lib/formats';
import { loadFile } from '@/lib/photos';
import { slotsFor, templateForCount } from '@/lib/templates';
import type { Photo, TemplateKey } from '@/lib/types';

type Screen = 'home' | 'edit' | 'finish';

/** Where the next photos go: a new creation, the tray, or one frame. */
type Into = { new: TemplateKey } | { slot: number | null };

export default function App() {
  const s = useStudio();
  const [screen, setScreen] = useState<Screen>('home');
  const [camera, setCamera] = useState(false);
  const [draft, setDraft] = useState<DraftInfo | null>(null);
  const [loading, setLoading] = useState<{ done: number; of: number } | null>(null);
  const [status, setStatus] = useState('');
  const [printKey, setPrintKey] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const into = useRef<Into>({ new: 'twostrips' });
  const { ready, begin, add, resume, close, discard } = s;

  // The browser's own back button moves between screens instead of leaving the app.
  const live = useRef({ ready, close });
  useEffect(() => {
    live.current = { ready, close };
  });
  const go = useCallback((to: Screen) => {
    // Keep Next's own fields: it reloads the page on Back when they are missing.
    history.pushState({ ...history.state, screen: to }, '');
    setScreen(to);
  }, []);
  useEffect(() => {
    history.replaceState({ ...history.state, screen: 'home' }, '');
    const pop = (e: PopStateEvent) => {
      const want = ((e.state as { screen?: Screen } | null)?.screen ?? 'home') as Screen;
      const to = live.current.ready ? want : 'home';
      setCamera(false);
      setScreen(to);
      setStatus('');
    };
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);

  useEffect(() => {
    if (screen === 'home') void draftInfo().then(setDraft);
  }, [screen]);

  /** On phones, keep the page exactly as tall as what the keyboard and browser bars leave. */
  useEffect(() => {
    const v = window.visualViewport;
    if (!v) return;
    const fit = () => {
      // Pinch-zooming the page also shrinks this, and must not squash the layout.
      if (v.scale > 1.01) return;
      document.documentElement.style.setProperty('--vh', `${Math.round(v.height)}px`);
      if (v.offsetTop) window.scrollTo(0, 0);
    };
    fit();
    v.addEventListener('resize', fit);
    return () => v.removeEventListener('resize', fit);
  }, []);

  const place = useCallback(
    (list: Photo[], where: Into) => {
      if (!list.length) return 0;
      if ('new' in where) {
        // A style that needs more photos than there are would only repeat them, so suggest a closer fit.
        const template = slotsFor(where.new, list.length) > list.length * 2 ? templateForCount(list.length) : where.new;
        begin(template, list);
        if (!reducedMotion()) setPrintKey((n) => n + 1);
        go('edit');
        return Math.max(0, list.length - MAX_PHOTOS);
      }
      return add(list, where.slot);
    },
    [add, begin, go],
  );

  const addFiles = useCallback(
    async (files: File[], where: Into) => {
      const images = files.filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
      if (!images.length) {
        setStatus('Those files are not photos. Choose JPG, PNG or WebP images.');
        return;
      }
      setStatus('');
      const take = images.slice(0, 'slot' in where && where.slot !== null ? 1 : MAX_PHOTOS);
      const loaded: Photo[] = [];
      const bad: string[] = [];
      setLoading({ done: 0, of: take.length });
      // One at a time: opening several 12-megapixel photos at once can crash a phone browser.
      for (const [i, f] of take.entries()) {
        try {
          loaded.push(await loadFile(f));
        } catch {
          bad.push(f.name);
        }
        setLoading({ done: i + 1, of: take.length });
      }
      setLoading(null);
      const over = place(loaded, where) + images.length - take.length;
      const notes: string[] = [];
      if (bad.length) {
        const heic = bad.some((n) => /\.hei[cf]$/i.test(n));
        notes.push(`This browser can't open ${bad.join(', ')}. ${heic ? 'Save it as a JPG and add it again.' : 'The file may be damaged. Try another copy of the photo.'}`);
      }
      if (over > 0 && !('slot' in where && where.slot !== null)) notes.push(`There is room for ${MAX_PHOTOS} photos, so ${over} ${over === 1 ? 'was' : 'were'} left out.`);
      setStatus(notes.join(' '));
    },
    [place],
  );

  const pick = useCallback((where: Into) => {
    into.current = where;
    if (!input.current) return;
    input.current.multiple = !('slot' in where && where.slot !== null);
    input.current.click();
  }, []);

  // Drop or paste photos anywhere.
  useEffect(() => {
    if (screen === 'finish' || camera) return;
    const where: Into = screen === 'home' ? { new: 'twostrips' } : { slot: null };
    const over = (e: DragEvent) => e.preventDefault();
    const drop = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer?.files.length) void addFiles([...e.dataTransfer.files], where);
    };
    const paste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])];
      if (files.length) void addFiles(files, where);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    window.addEventListener('paste', paste);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
      window.removeEventListener('paste', paste);
    };
  }, [screen, camera, addFiles]);

  // Messages about files clear themselves once there has been time to read them.
  useEffect(() => {
    if (!status) return;
    const t = setTimeout(() => setStatus(''), 9000);
    return () => clearTimeout(t);
  }, [status]);

  return (
    <>
      {screen === 'home' && (
        <Home
          draft={draft}
          onCreate={(template) => pick({ new: template })}
          onCamera={(template) => {
            into.current = { new: template };
            setCamera(true);
          }}
          onSamples={(template, photos) => place(photos, { new: template })}
          onResume={() => {
            setLoading({ done: 0, of: 0 });
            void resume()
              .then((ok) => {
                if (ok) go('edit');
                else {
                  setStatus("That draft couldn't be opened. The browser may have cleared its photos.");
                  setDraft(null);
                }
              })
              .catch(() => setStatus("That draft couldn't be opened. Try again, or start a new one."))
              .finally(() => setLoading(null));
          }}
          onDelete={() => {
            void discard()
              .then(() => setDraft(null))
              .catch(() => setStatus("The draft couldn't be deleted. Clear this site's data in your browser settings instead."));
          }}
        />
      )}
      {screen === 'edit' && ready && (
        <Editor
          s={s} printKey={printKey} status={status}
          onBack={() => history.back()}
          onAdd={(slot) => pick({ slot })}
          onCamera={() => {
            into.current = { slot: null };
            setCamera(true);
          }}
          onFinish={() => {
            s.select(null);
            go('finish');
          }}
        />
      )}
      {screen === 'finish' && ready && (
        <Finish
          s={s} onBack={() => history.back()}
          onNew={() => {
            go('home');
            close();
          }}
        />
      )}
      {screen === 'home' && status && <p className="toast" role="alert">{status}</p>}

      {camera && (
        <BoothCamera
          room={'new' in into.current ? 4 : MAX_PHOTOS - s.doc.order.length}
          onClose={() => setCamera(false)}
          onPick={() => {
            setCamera(false);
            pick(into.current);
          }}
          onDone={(photos) => {
            setCamera(false);
            place(photos, into.current);
          }}
        />
      )}

      {loading && (
        <div className="loading" role="status">
          <i aria-hidden="true"><b style={{ transform: `scaleX(${loading.of ? loading.done / loading.of : 0.5})` }} /></i>
          <p>{loading.of ? `Developing photo ${Math.min(loading.done + 1, loading.of)} of ${loading.of}` : 'Opening your draft'}</p>
        </div>
      )}

      <input
        ref={input} type="file" accept="image/*" multiple hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length) void addFiles(files, into.current);
        }}
      />
    </>
  );
}
