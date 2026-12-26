'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ctx2d, makeCanvas, release } from '@/lib/canvas';
import { deleteDraft, loadDraft, saveDraft } from '@/lib/drafts';
import type { Selection } from '@/lib/edit';
import { MAX_PHOTOS } from '@/lib/formats';
import { paintScene } from '@/lib/paint';
import { forget, screenSource } from '@/lib/photos';
import * as P from '@/lib/project';
import { buildScene } from '@/lib/scene';
import type { Doc, Photo, Scene, TemplateKey } from '@/lib/types';

export type SaveState = 'idle' | 'saving' | 'saved' | 'failed';

export interface Studio {
  ready: boolean;
  project: P.Project;
  doc: Doc;
  scene: Scene;
  photos: ReadonlyMap<string, Photo>;
  selection: Selection | null;
  select: (s: Selection | null) => void;
  /** Changes the composition on screen. A tag folds a run of changes into one undo. */
  change: (fn: (d: Doc) => Doc, tag?: string) => void;
  changeProject: (fn: (p: P.Project) => P.Project) => void;
  settle: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  begin: (template: TemplateKey, photos: Photo[]) => void;
  /** Adds photos to the tray, or puts the first one in a slot. Returns how many did not fit. */
  add: (photos: Photo[], slot?: number | null) => number;
  resume: () => Promise<boolean>;
  close: () => void;
  discard: () => Promise<void>;
  saveState: SaveState;
}

const EMPTY: P.Project = { docs: [P.newDoc('twostrips', [], '')], active: 0 };

function thumbnail(doc: Doc, photos: ReadonlyMap<string, Photo>): string {
  const scene = buildScene(doc);
  const px = 200 / scene.W;
  const c = makeCanvas(200, scene.H * px);
  paintScene(ctx2d(c), scene, doc, doc.look, screenSource(photos, doc.look, 'tiny'), px);
  const url = c.toDataURL('image/jpeg', 0.75);
  release(c);
  return url;
}

export function useStudio(): Studio {
  const [hist, setHist] = useState<P.History>(() => P.startHistory(EMPTY));
  const [photos, setPhotos] = useState<ReadonlyMap<string, Photo>>(() => new Map());
  const [selection, select] = useState<Selection | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const project = hist.present;
  const doc = project.docs[project.active];
  const scene = useMemo(() => buildScene(doc), [doc]);
  const ready = doc.order.length > 0;

  const change = useCallback((fn: (d: Doc) => Doc, tag?: string) => {
    setHist((h) => P.record(h, P.patchDoc(h.present, fn), tag ?? null));
  }, []);
  const changeProject = useCallback((fn: (p: P.Project) => P.Project) => {
    setHist((h) => P.record(h, fn(h.present)));
    select(null);
  }, []);
  const settle = useCallback(() => setHist(P.settle), []);
  const undo = useCallback(() => {
    setHist(P.undo);
    select(null);
  }, []);
  const redo = useCallback(() => {
    setHist(P.redo);
    select(null);
  }, []);

  const begin = useCallback((template: TemplateKey, list: Photo[]) => {
    const kept = list.slice(0, MAX_PHOTOS);
    setPhotos(new Map(kept.map((p) => [p.id, p])));
    setHist(P.startHistory({ docs: [P.newDoc(template, kept.map((p) => p.id))], active: 0 }));
    select(null);
    setSaveState('idle');
  }, []);

  const add = useCallback(
    (list: Photo[], slot: number | null = null) => {
      if (!list.length) return 0;
      const room = slot !== null ? 1 : Math.max(0, MAX_PHOTOS - doc.order.length);
      const kept = list.slice(0, room);
      if (!kept.length) return list.length;
      setPhotos((m) => new Map([...m, ...kept.map((p): [string, Photo] => [p.id, p])]));
      const ids = kept.map((p) => p.id);
      setHist((h) =>
        P.record(h, slot !== null ? P.patchDoc(h.present, (d) => P.replacePhoto(d, slot, ids[0])) : P.addPhotos(h.present, ids)),
      );
      return list.length - kept.length;
    },
    [doc.order.length],
  );

  // Photos that nothing can bring back, not even undo, give their memory up.
  useEffect(() => {
    if (photos.size <= MAX_PHOTOS * 2) return;
    const used = P.photosInUse(hist);
    const gone = [...photos.keys()].filter((id) => !used.has(id));
    if (!gone.length) return;
    forget(gone);
    setPhotos((m) => new Map([...m].filter(([id]) => used.has(id))));
  }, [hist, photos]);

  // Save the draft a moment after the last change. Samples are not worth keeping,
  // and saving them would replace a real draft.
  const samples = doc.order.every((id) => id.startsWith('sample-'));
  const latest = useRef({ project, photos });
  useEffect(() => {
    latest.current = { project, photos };
  }, [project, photos]);
  useEffect(() => {
    if (!ready || samples) return;
    const save = async () => {
      setSaveState('saving');
      try {
        const now = latest.current;
        await saveDraft(now.project, now.photos, thumbnail(now.project.docs[now.project.active], now.photos));
        setSaveState('saved');
      } catch {
        setSaveState('failed');
      }
    };
    const t = setTimeout(() => void save(), 900);
    // Phones can close a page without warning once it is out of sight.
    const hidden = () => {
      if (document.visibilityState === 'hidden') void save();
    };
    document.addEventListener('visibilitychange', hidden);
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [project, photos, ready, samples]);

  const close = useCallback(() => {
    forget(latest.current.photos.keys());
    setPhotos(new Map());
    setHist(P.startHistory(EMPTY));
    select(null);
  }, []);

  const resume = useCallback(async () => {
    const d = await loadDraft();
    if (!d) return false;
    setPhotos(d.photos);
    setHist(P.startHistory(d.project));
    select(null);
    return true;
  }, []);

  return {
    ready, project, doc, scene, photos, selection, select, change, changeProject, settle, undo, redo,
    canUndo: hist.past.length > 0, canRedo: hist.future.length > 0, begin, add, resume, close, discard: deleteDraft, saveState,
  };
}
