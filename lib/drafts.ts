import { restorePhoto } from './photos';
import type { Project } from './project';
import type { Photo } from './types';

/* One unfinished project, kept in this browser's IndexedDB. Nothing is sent anywhere. */

const DB = 'four-poses';
const VERSION = 1;

interface SavedProject {
  project: Project;
  /** A small picture for the front page, as a data URL. */
  thumb: string;
  saved: number;
}

export interface DraftInfo {
  thumb: string;
  saved: number;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('no storage'));
      return;
    }
    const r = indexedDB.open(DB, VERSION);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('project');
      r.result.createObjectStore('photos');
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(new Error('blocked'));
  });
}

function ask<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function finished(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

async function withDb<T>(work: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await open();
  try {
    return await work(db);
  } finally {
    db.close();
  }
}

export function saveDraft(project: Project, photos: ReadonlyMap<string, Photo>, thumb: string): Promise<void> {
  return withDb(async (db) => {
    const used = new Set(project.docs.flatMap((d) => [...d.order, ...(d.background?.photoId ? [d.background.photoId] : [])]));
    const tx = db.transaction(['project', 'photos'], 'readwrite');
    const store = tx.objectStore('photos');
    const done = finished(tx);
    const saved: SavedProject = { project, thumb, saved: Date.now() };
    tx.objectStore('project').put(saved, 'draft');
    // Photos never change once added, so only new ones are written and unused ones cleared.
    const have = new Set((await ask(store.getAllKeys())).map(String));
    for (const id of used) {
      const p = photos.get(id);
      if (p && !have.has(id)) store.put(p.blob, id);
    }
    for (const id of have) if (!used.has(id)) store.delete(id);
    await done;
  });
}

export async function draftInfo(): Promise<DraftInfo | null> {
  try {
    return await withDb(async (db) => {
      const s = (await ask(db.transaction('project').objectStore('project').get('draft'))) as SavedProject | undefined;
      return s ? { thumb: s.thumb, saved: s.saved } : null;
    });
  } catch {
    return null;
  }
}

export async function loadDraft(): Promise<{ project: Project; photos: Map<string, Photo> } | null> {
  const raw = await withDb(async (db) => {
    const tx = db.transaction(['project', 'photos']);
    const s = (await ask(tx.objectStore('project').get('draft'))) as SavedProject | undefined;
    if (!s) return null;
    const ids = (await ask(tx.objectStore('photos').getAllKeys())).map(String);
    const blobs = (await Promise.all(ids.map((id) => ask(tx.objectStore('photos').get(id))))) as Blob[];
    return { project: s.project, files: ids.map((id, i) => ({ id, blob: blobs[i] })) };
  });
  if (!raw) return null;
  const photos = new Map<string, Photo>();
  for (const { id, blob } of raw.files) {
    try {
      photos.set(id, await restorePhoto(id, blob));
    } catch {
      // The browser cleared or damaged this one; the rest of the draft still opens.
    }
  }
  const docs = raw.project.docs.map((d) => ({
    ...d,
    // Drafts from before the booth marks only knew on or off.
    signature: (d.signature as unknown) === true ? 'auto' : d.signature,
    order: d.order.filter((id) => photos.has(id)),
    background: d.background?.photoId && !photos.has(d.background.photoId) ? null : d.background,
  }));
  return docs.length && docs[0].order.length ? { project: { docs, active: Math.min(raw.project.active, docs.length - 1) }, photos } : null;
}

export function deleteDraft(): Promise<void> {
  return withDb(async (db) => {
    const tx = db.transaction(['project', 'photos'], 'readwrite');
    tx.objectStore('project').clear();
    tx.objectStore('photos').clear();
    await finished(tx);
  });
}
