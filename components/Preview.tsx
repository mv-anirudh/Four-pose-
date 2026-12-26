'use client';

import { useEffect, useRef } from 'react';
import Icon from './Icon';
import SceneCanvas from './SceneCanvas';
import type { Studio } from './useStudio';

/** The composition on its own, with stand-ins for the parts of the screen Instagram or a lock screen covers. */
export default function Preview({ s, onClose }: { s: Studio; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { doc, scene, photos } = s;
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} className="preview" aria-label="Preview" onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="preview-page" style={{ '--ratio': scene.W / scene.H } as React.CSSProperties}>
        <SceneCanvas doc={doc} photos={photos} width={480} quality="preview" />
        {doc.format === 'story' && (
          <div className="ghost-story" aria-hidden="true">
            <i className="ghost-progress" />
            <i className="ghost-face" />
            <b>your_name</b>
            <i className="ghost-reply">Send message</i>
          </div>
        )}
        {doc.format === 'wallpaper' && <div className="ghost-lock" aria-hidden="true">9:41</div>}
      </div>
      <button type="button" className="btn" onClick={onClose}><Icon name="close" size={18} />Close preview</button>
    </dialog>
  );
}
