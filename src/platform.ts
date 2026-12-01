// Small wrappers around browser features, each failing quietly where unsupported.

/** True when running from the Home Screen rather than a Safari tab. */
export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
}

export function isIOS(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

// ---------------------------------------------------------------------------
// Keep the screen on during workouts

let wakeLock: WakeLockSentinel | null = null;
let wantWakeLock = false;

async function acquire() {
  if (!wantWakeLock || wakeLock || document.visibilityState !== 'visible') return;
  try {
    wakeLock = (await navigator.wakeLock?.request('screen')) ?? null;
    wakeLock?.addEventListener('release', () => { wakeLock = null; });
  } catch {
    wakeLock = null;
  }
}

export function setKeepScreenOn(on: boolean) {
  wantWakeLock = on;
  if (on) void acquire();
  else {
    void wakeLock?.release().catch(() => undefined);
    wakeLock = null;
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { void acquire(); });
}

// ---------------------------------------------------------------------------
// Sounds (Web Audio beeps; no audio files, nothing downloaded)

let audio: AudioContext | null = null;

/** Must be called from a tap so iOS allows sound later. */
export function unlockAudio() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    audio ??= new Ctx();
    if (audio.state !== 'running') void audio.resume().catch(() => undefined);
  } catch {
    audio = null;
  }
}

export function beep(kind: 'ready' | 'done') {
  if (!audio || audio.state !== 'running') return;
  const tones = kind === 'done' ? [880, 880, 1175] : [660];
  const t0 = audio.currentTime;
  tones.forEach((freq, i) => {
    const osc = audio!.createOscillator();
    const gain = audio!.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const start = t0 + i * 0.22;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.35, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
    osc.connect(gain).connect(audio!.destination);
    osc.start(start);
    osc.stop(start + 0.2);
  });
}

// ---------------------------------------------------------------------------
// Haptic tick. iPhones don't support navigator.vibrate; Safari gives a light haptic
// when a native switch control is toggled, so a hidden one is toggled instead.

let hapticLabel: HTMLLabelElement | null = null;

export function haptic() {
  try {
    if (typeof navigator.vibrate === 'function' && navigator.vibrate(10)) return;
    if (!isIOS()) return;
    if (!hapticLabel) {
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('switch', '');
      input.id = 'ff-haptic';
      input.style.display = 'none';
      hapticLabel = document.createElement('label');
      hapticLabel.htmlFor = 'ff-haptic';
      hapticLabel.style.display = 'none';
      hapticLabel.setAttribute('aria-hidden', 'true');
      document.body.append(input, hapticLabel);
    }
    hapticLabel.click();
  } catch {
    /* haptics are a nicety */
  }
}

// ---------------------------------------------------------------------------
// Sharing files (Save to Files on iPhone), with a download fallback

export async function shareFiles(files: File[]): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files })) {
    try {
      await nav.share({ files, title: 'Fivefold backup' });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
      // fall through to download
    }
  }
  for (const file of files) {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  return 'downloaded';
}
