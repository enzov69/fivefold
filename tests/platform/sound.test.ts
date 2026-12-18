import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Enough of an AudioContext to see whether it was resumed and whether tones were played. */
class FakeAudioContext {
  static last: FakeAudioContext | null = null;
  state: string = 'suspended';
  currentTime = 0;
  destination = {};
  resumes = 0;
  tones = 0;
  constructor() {
    FakeAudioContext.last = this;
  }
  resume(): Promise<void> {
    this.resumes++;
    this.state = 'running';
    return Promise.resolve();
  }
  createOscillator() {
    const node = {
      type: '',
      frequency: { value: 0 },
      connect: (next: unknown) => next,
      start: () => {
        this.tones++;
      },
      stop: () => undefined,
    };
    return node;
  }
  createGain() {
    return {
      gain: { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined },
      connect: (next: unknown) => next,
    };
  }
}

let sound: typeof import('../../src/platform/sound');

beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal('window', { AudioContext: FakeAudioContext });
  sound = await import('../../src/platform/sound');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('sound', () => {
  it('unlocks on a tap anywhere, not just on the workout screen', () => {
    const page = new EventTarget();
    const stop = sound.unlockAudioOnTaps(page);
    page.dispatchEvent(new Event('pointerdown'));
    expect(FakeAudioContext.last?.state).toBe('running');
    stop();
  });

  it('resumes after an interruption (a phone call) before beeping', async () => {
    sound.unlockAudio();
    const ctx = FakeAudioContext.last;
    if (!ctx) throw new Error('no audio context');
    ctx.state = 'interrupted';
    sound.beep('done');
    await Promise.resolve();
    await Promise.resolve();
    expect(ctx.resumes).toBe(2);
    expect(ctx.tones).toBe(3);
  });

  it('stops listening when asked', () => {
    const page = new EventTarget();
    sound.unlockAudioOnTaps(page)();
    FakeAudioContext.last = null;
    page.dispatchEvent(new Event('click'));
    expect(FakeAudioContext.last).toBeNull();
  });
});
