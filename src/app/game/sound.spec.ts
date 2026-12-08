import { TestBed } from '@angular/core/testing';
import { Preferences } from '../core/preferences';
import { Sound } from './sound';

function fakeParam() {
  return { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
}

function fakeOscillator() {
  return {
    type: 'sine',
    frequency: fakeParam(),
    connect: vi.fn((node: unknown) => node),
    start: vi.fn(),
    stop: vi.fn(),
  };
}

function fakeGain() {
  return { gain: fakeParam(), connect: vi.fn() };
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  static initialState: AudioContextState = 'running';

  state = FakeAudioContext.initialState;
  readonly currentTime = 10;
  readonly destination = {};
  readonly resume = vi.fn().mockResolvedValue(undefined);
  readonly oscillators: ReturnType<typeof fakeOscillator>[] = [];
  readonly gains: ReturnType<typeof fakeGain>[] = [];

  constructor() {
    FakeAudioContext.instances.push(this);
  }

  createOscillator() {
    const osc = fakeOscillator();
    this.oscillators.push(osc);
    return osc;
  }

  createGain() {
    const gain = fakeGain();
    this.gains.push(gain);
    return gain;
  }
}

describe('Sound', () => {
  let sound: Sound;

  beforeEach(() => {
    localStorage.clear();
    FakeAudioContext.instances = [];
    FakeAudioContext.initialState = 'running';
    vi.stubGlobal('AudioContext', FakeAudioContext);
    sound = TestBed.inject(Sound);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('creates no audio context until it is unlocked, then only one', () => {
    sound.flap();
    expect(FakeAudioContext.instances).toHaveLength(0);
    sound.unlock();
    sound.unlock();
    expect(FakeAudioContext.instances).toHaveLength(1);
    expect(FakeAudioContext.instances[0].resume).not.toHaveBeenCalled();
  });

  it('resumes a suspended context, and stays silent until it runs', () => {
    FakeAudioContext.initialState = 'suspended';
    sound.unlock();
    const [ctx] = FakeAudioContext.instances;
    expect(ctx.resume).toHaveBeenCalledOnce();

    sound.flap();
    expect(ctx.oscillators).toHaveLength(0);
    ctx.state = 'running';
    sound.flap();
    expect(ctx.oscillators).toHaveLength(1);
  });

  it('does nothing when Web Audio is unavailable', () => {
    vi.stubGlobal('AudioContext', undefined);
    expect(() => {
      sound.unlock();
      sound.flap();
    }).not.toThrow();
  });

  it.each([
    ['flap', 'triangle', 520, 760, 0.08],
    ['crash', 'sawtooth', 300, 60, 0.35],
  ] as const)('plays the %s sound', (name, type, from, to, duration) => {
    sound.unlock();
    sound[name]();
    const [ctx] = FakeAudioContext.instances;
    expect(ctx.oscillators).toHaveLength(1);
    const [osc] = ctx.oscillators;
    expect(osc.type).toBe(type);
    expect(osc.frequency.setValueAtTime).toHaveBeenCalledWith(from, 10);
    expect(osc.frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(to, 10 + duration);
    expect(osc.connect).toHaveBeenCalledWith(ctx.gains[0]);
    expect(ctx.gains[0].connect).toHaveBeenCalledWith(ctx.destination);
    expect(osc.start).toHaveBeenCalledWith(10);
    expect(osc.stop.mock.calls[0][0]).toBeGreaterThan(10 + duration);
  });

  it('plays the score sound as two notes, one after the other', () => {
    sound.unlock();
    sound.score();
    const { oscillators } = FakeAudioContext.instances[0];
    expect(oscillators.map((o) => o.start.mock.calls[0][0])).toEqual([10, 10.07]);
  });

  it('is silent while muted', () => {
    const prefs = TestBed.inject(Preferences);
    sound.unlock();
    prefs.toggleMute();
    sound.score();
    expect(FakeAudioContext.instances[0].oscillators).toHaveLength(0);
    prefs.toggleMute();
    sound.score();
    expect(FakeAudioContext.instances[0].oscillators).toHaveLength(2);
  });
});
