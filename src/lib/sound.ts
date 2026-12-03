let ctx: AudioContext | null = null;

type AudioSessionNavigator = Navigator & { audioSession?: { type: string } };

/** iOS 16.4+: Audio Session API. Ohne sie stummt der Lautlos-Schalter den Ton (Web Audio). */
export function audioSessionSupported(): boolean {
  return typeof navigator !== 'undefined' && 'audioSession' in navigator;
}

/** «playback» spielt trotz Lautlos-Schalter, kann aber laufende Musik unterbrechen. */
export function setSoundInSilent(on: boolean): void {
  const s = (navigator as AudioSessionNavigator).audioSession;
  if (!s) return;
  try {
    s.type = on ? 'playback' : 'auto';
  } catch {
    /* nicht unterstützt */
  }
}

type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext };

/** Muss in einer Nutzeraktion aufgerufen werden (iOS). */
export function unlockAudio(): void {
  try {
    const AC = window.AudioContext ?? (window as WebkitWindow).webkitAudioContext;
    if (!AC) return;
    if (ctx && ctx.state === 'running') return;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') void ctx.resume();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.01);
  } catch {
    /* kein Ton möglich */
  }
}

function beep(freq: number, start: number, dur: number, vol = 0.25): void {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.value = freq;
  const t = ctx.currentTime + start;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function vibrate(pattern: number | number[]): void {
  if ('vibrate' in navigator) navigator.vibrate(pattern);
}

export function warnSound(): void {
  if (ctx?.state === 'suspended') void ctx.resume();
  beep(880, 0, 0.15);
  vibrate(80);
}

export function endSound(): void {
  if (ctx?.state === 'suspended') void ctx.resume();
  beep(1175, 0, 0.18, 0.3);
  beep(1568, 0.22, 0.32, 0.3);
  vibrate([120, 80, 120]);
}
