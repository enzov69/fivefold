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

export function beep(cue: Cue): void {
  const ctx = context;
  if (ctx?.state !== 'running') return;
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
