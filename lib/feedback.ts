/* Small physical replies: a tick of vibration, and the booth's sounds made on the spot. */

export function tick(ms = 8): void {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // Not every browser allows it.
  }
}

let audio: AudioContext | null = null;

/** Must be called from a tap, or the browser keeps the sound off. */
export function wakeSound(): void {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    audio = null;
  }
}

export function beep(last = false): void {
  if (!audio) return;
  const t = audio.currentTime;
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.type = 'triangle';
  o.frequency.value = last ? 1180 : 820;
  g.gain.setValueAtTime(0.12, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
  o.connect(g).connect(audio.destination);
  o.start(t);
  o.stop(t + 0.15);
}

/** Two short bursts of noise: the shutter opening, then closing. */
export function shutter(): void {
  if (!audio) return;
  const ctx = audio;
  const burst = (at: number, length: number, tone: number, loud: number) => {
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
    const d = buffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = tone;
    const g = ctx.createGain();
    g.gain.value = loud;
    s.connect(f).connect(g).connect(ctx.destination);
    s.start(ctx.currentTime + at);
  };
  burst(0, 0.05, 2600, 0.9);
  burst(0.09, 0.08, 1500, 0.7);
}

export function reducedMotion(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
