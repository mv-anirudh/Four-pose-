'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ctx2d } from '@/lib/canvas';
import { paintScene } from '@/lib/paint';
import { screenSource } from '@/lib/photos';
import { buildScene } from '@/lib/scene';
import { loadFonts } from '@/lib/text';
import type { Doc, Photo, Quality } from '@/lib/types';

interface Props {
  doc: Doc;
  photos: ReadonlyMap<string, Photo>;
  /** Width in CSS pixels to draw for. The element itself is sized by CSS. */
  width: number;
  quality: Quality;
}

/** A still picture of a composition. It draws only once it is near the screen. */
export default function SceneCanvas({ doc, photos, width, quality }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  const scene = useMemo(() => buildScene(doc), [doc]);

  useEffect(() => {
    const c = ref.current;
    if (!c || near) return;
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setNear(true), { rootMargin: '200px' });
    io.observe(c);
    return () => io.disconnect();
  }, [near]);

  useEffect(() => {
    const c = ref.current;
    if (!c || !near) return;
    let gone = false;
    const draw = () => {
      if (gone) return;
      const px = (width * Math.min(2, devicePixelRatio || 1)) / scene.W;
      c.width = Math.round(scene.W * px);
      c.height = Math.round(scene.H * px);
      paintScene(ctx2d(c), scene, doc, doc.look, screenSource(photos, doc.look, quality), px);
    };
    // One frame each, so a row of thumbnails never blocks a scroll.
    const id = requestAnimationFrame(() => {
      draw();
      void loadFonts([scene]).then((more) => more && draw());
    });
    return () => {
      gone = true;
      cancelAnimationFrame(id);
    };
  }, [near, scene, doc, photos, width, quality]);

  return <canvas ref={ref} className="scene" style={{ aspectRatio: `${scene.W} / ${scene.H}` }} aria-hidden="true" />;
}
