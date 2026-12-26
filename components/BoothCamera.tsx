'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Choice } from './controls';
import Icon from './Icon';
import { CanvasCopy } from './Stage';
import { ctx2d, makeCanvas, release } from '@/lib/canvas';
import { beep, shutter, tick, wakeSound } from '@/lib/feedback';
import { photoFromSource } from '@/lib/photos';
import type { Photo } from '@/lib/types';

interface Props {
  /** The most photos the tray still has room for. */
  room: number;
  onDone: (photos: Photo[]) => void;
  onClose: () => void;
  /** Leaves the camera for the photo picker. */
  onPick: () => void;
}

type Phase = 'opening' | 'ready' | 'posing' | 'review' | 'blocked';

function reason(err: unknown): string {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return "The camera is blocked. Allow it in your browser's site settings and try again, or choose photos you already have.";
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No camera was found. Choose photos you already have.';
  if (name === 'NotReadableError' || name === 'AbortError') return 'Another app is using the camera. Close it and try again, or choose photos you already have.';
  return "The camera didn't start. Try again, or choose photos you already have.";
}

export default function BoothCamera({ room, onDone, onClose, onPick }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const run = useRef(0);
  const [phase, setPhase] = useState<Phase>('opening');
  const [problem, setProblem] = useState('');
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [tries, setTries] = useState(0);
  const [shots, setShots] = useState<'2' | '3' | '4'>(room >= 4 ? '4' : room === 3 ? '3' : '2');
  const [timer, setTimer] = useState<'3' | '5'>('3');
  const [sound, setSound] = useState(true);
  const [count, setCount] = useState<number | null>(null);
  const [pose, setPose] = useState(0);
  const [flash, setFlash] = useState(0);
  const [taken, setTaken] = useState<Photo[]>([]);

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  useEffect(() => {
    let gone = false;
    let stream: MediaStream | null = null;
    const v = video.current;
    const open = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setProblem(window.isSecureContext ? "This browser can't open the camera. Choose photos you already have." : 'The camera only works on a secure (https) page. Choose photos you already have.');
        setPhase('blocked');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
      } catch (err) {
        if (gone) return;
        setProblem(reason(err));
        setPhase('blocked');
        return;
      }
      if (gone || !v) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      v.srcObject = stream;
      void v.play().catch(() => undefined);
      setPhase((p) => (p === 'review' ? p : 'ready'));
    };
    void open();
    return () => {
      gone = true;
      stream?.getTracks().forEach((t) => t.stop());
      if (v) v.srcObject = null;
    };
  }, [facing, tries]);

  // Leaving part way through stops the countdown.
  useEffect(() => {
    const r = run;
    return () => {
      r.current++;
    };
  }, []);

  const grab = useCallback(async (): Promise<Photo | null> => {
    const v = video.current;
    if (!v?.videoWidth) return null;
    const c = makeCanvas(v.videoWidth, v.videoHeight);
    const x = ctx2d(c);
    if (facing === 'user') {
      // Match the mirrored picture people pose to.
      x.translate(c.width, 0);
      x.scale(-1, 1);
    }
    x.drawImage(v, 0, 0);
    const p = await photoFromSource(c, c.width, c.height);
    release(c);
    return p;
  }, [facing]);

  /** Takes a set of poses, or retakes just one. */
  const take = async (only: number | null) => {
    if (sound) wakeSound();
    const mine = ++run.current;
    const pause = async (ms: number) => {
      await new Promise((r) => setTimeout(r, ms));
      return mine === run.current;
    };
    const list = only === null ? [] : [...taken];
    if (only === null) setTaken([]);
    setPhase('posing');
    const first = only ?? 0;
    const last = only ?? Number(shots) - 1;
    for (let i = first; i <= last; i++) {
      setPose(i);
      for (let t = Number(timer); t > 0; t--) {
        setCount(t);
        if (sound) beep(t === 1);
        if (!(await pause(1000))) return;
      }
      setCount(null);
      setFlash((f) => f + 1);
      if (sound) shutter();
      tick(20);
      const p = await grab();
      if (mine !== run.current) return;
      if (!p) {
        setProblem('The camera stopped sending a picture. Try again, or choose photos you already have.');
        setPhase('blocked');
        return;
      }
      list[i] = p;
      setTaken([...list]);
      if (!(await pause(750))) return;
    }
    setPhase('review');
  };

  const total = phase === 'review' ? taken.length : Number(shots);
  const counts = (['2', '3', '4'] as const).filter((n) => Number(n) <= Math.max(2, room));

  return (
    <dialog ref={dialog} className="booth" aria-label="Photo booth" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <header className="bar">
        <button type="button" className="icon-btn" aria-label="Leave the photo booth" onClick={onClose}><Icon name="close" /></button>
        <span className="bar-gap" />
        <button type="button" className="icon-btn" aria-label={sound ? 'Turn sound off' : 'Turn sound on'} aria-pressed={!sound} onClick={() => setSound(!sound)}><Icon name={sound ? 'sound' : 'mute'} /></button>
        <button type="button" className="icon-btn" aria-label="Switch camera" disabled={phase === 'posing' || phase === 'opening'} onClick={() => { setPhase('opening'); setFacing(facing === 'user' ? 'environment' : 'user'); }}><Icon name="flip" /></button>
      </header>

      <div className="mirror" data-phase={phase}>
        <video ref={video} autoPlay playsInline muted className={facing === 'user' ? 'is-mirrored' : ''} />
        <i className="drape drape-l" />
        <i className="drape drape-r" />
        {count !== null && <b key={`${pose}-${count}`} className="count" aria-live="assertive">{count}</b>}
        {flash > 0 && <i key={flash} className="flash" />}
        {phase === 'blocked' && <p className="mirror-note" role="alert">{problem}</p>}
        {phase === 'opening' && <p className="mirror-note" role="status">Opening the camera…</p>}
      </div>

      <ol className="poses" aria-label="Poses">
        {Array.from({ length: total }, (_, i) => (
          <li key={i} className={phase === 'posing' && pose === i ? 'is-now' : ''}>
            {taken[i] ? <CanvasCopy source={taken[i].tiny} /> : <span>{i + 1}</span>}
            {phase === 'review' && <button type="button" className="btn btn-small" aria-label={`Retake pose ${i + 1}`} onClick={() => void take(i)}>Retake</button>}
          </li>
        ))}
      </ol>

      <footer className="booth-do">
        {phase === 'blocked' && (
          <>
            <button type="button" className="btn btn-primary btn-big" onClick={onPick}>Choose photos</button>
            <button type="button" className="btn" onClick={() => { setPhase('opening'); setTries(tries + 1); }}>Try the camera again</button>
          </>
        )}
        {(phase === 'ready' || phase === 'opening') && (
          <>
            <div className="booth-set">
              <Choice label="How many photos" value={shots} onChange={setShots} options={counts.map((n) => ({ key: n, label: `${n} poses` }))} />
              <Choice label="Countdown" value={timer} onChange={setTimer} options={[{ key: '3', label: '3 sec' }, { key: '5', label: '5 sec' }]} />
            </div>
            <button type="button" className="btn btn-primary btn-big" disabled={phase !== 'ready'} onClick={() => void take(null)}>Start the poses</button>
          </>
        )}
        {phase === 'posing' && <p role="status">Pose {pose + 1}{total > 1 ? ` of ${total}` : ''}</p>}
        {phase === 'review' && (
          <>
            <button type="button" className="btn btn-primary btn-big" onClick={() => onDone(taken)}>Print these</button>
            <button type="button" className="btn" onClick={() => void take(null)}>Take them all again</button>
          </>
        )}
      </footer>
    </dialog>
  );
}
