/** Rest timer beeps, made with Web Audio (no audio files, nothing downloaded). */

export type Cue = 'ready' | 'done';

const TONES: Record<Cue, readonly number[]> = { ready: [660], done: [880, 880, 1175] };
const TONE_GAP = 0.22;
const TONE_LENGTH = 0.2;
const VOLUME = 0.35;

let context: AudioContext | null = null;

/** iOS only allows sound after a tap; call this from tap handlers. */
export function unlockAudio(): void {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    context ??= new Ctx();
    if (context.state !== 'running') void context.resume().catch(() => undefined);
  } catch {
    context = null;
  }
}

/**
 * Unlocks (and after a phone call or Siri, resumes) sound on every tap anywhere in the app.
 * iOS accepts a touch starting (pointerdown) for some versions and only a completed tap
 * (click) for others, so both are used. Returns a function that stops listening.
 */
export function unlockAudioOnTaps(target: EventTarget): () => void {
  const options = { capture: true, passive: true };
  for (const type of ['pointerdown', 'click']) target.addEventListener(type, unlockAudio, options);
  return () => {
    for (const type of ['pointerdown', 'click']) target.removeEventListener(type, unlockAudio, options);
  };
}

export function beep(cue: Cue): void {
  const ctx = context;
  if (!ctx || ctx.state === 'closed') return;
  if (ctx.state === 'running') {
    play(ctx, cue);
    return;
  }
  // Suspended, or "interrupted" by a call or another app's audio on iOS: try to resume first.
  void ctx
    .resume()
    .then(() => {
      if (ctx.state === 'running') play(ctx, cue);
    })
    .catch(() => undefined);
}

function play(ctx: AudioContext, cue: Cue): void {
  const t0 = ctx.currentTime;
  TONES[cue].forEach((frequency, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    const start = t0 + i * TONE_GAP;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(VOLUME, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + TONE_LENGTH - 0.02);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + TONE_LENGTH);
  });
}
