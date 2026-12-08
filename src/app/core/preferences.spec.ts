import { TestBed } from '@angular/core/testing';
import { Preferences } from './preferences';

const BEST_KEY = 'sky-flapper:best';
const MUTE_KEY = 'sky-flapper:muted';

describe('Preferences', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('starts with no best score and sound on', () => {
    const prefs = TestBed.inject(Preferences);
    expect(prefs.best()).toBe(0);
    expect(prefs.muted()).toBe(false);
  });

  it('loads stored values', () => {
    localStorage.setItem(BEST_KEY, '12');
    localStorage.setItem(MUTE_KEY, '1');
    const prefs = TestBed.inject(Preferences);
    expect(prefs.best()).toBe(12);
    expect(prefs.muted()).toBe(true);
  });

  it('ignores a corrupt best score', () => {
    localStorage.setItem(BEST_KEY, 'banana');
    expect(TestBed.inject(Preferences).best()).toBe(0);
  });

  it('records and stores only scores that beat the best', () => {
    const prefs = TestBed.inject(Preferences);
    expect(prefs.recordScore(0)).toBe(false);
    expect(prefs.recordScore(5)).toBe(true);
    expect(prefs.recordScore(5)).toBe(false);
    expect(prefs.recordScore(4)).toBe(false);
    expect(prefs.best()).toBe(5);
    TestBed.tick();
    expect(localStorage.getItem(BEST_KEY)).toBe('5');
  });

  it('toggles and stores the mute setting', () => {
    const prefs = TestBed.inject(Preferences);
    prefs.toggleMute();
    TestBed.tick();
    expect(prefs.muted()).toBe(true);
    expect(localStorage.getItem(MUTE_KEY)).toBe('1');
    prefs.toggleMute();
    TestBed.tick();
    expect(prefs.muted()).toBe(false);
    expect(localStorage.getItem(MUTE_KEY)).toBe('0');
  });

  it('keeps working in memory when storage is unavailable', () => {
    const denied = () => {
      throw new Error('denied');
    };
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(denied);
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(denied);
    const prefs = TestBed.inject(Preferences);
    expect(prefs.best()).toBe(0);
    prefs.recordScore(3);
    expect(() => TestBed.tick()).not.toThrow();
    expect(prefs.best()).toBe(3);
    expect(getItem).toHaveBeenCalled();
    expect(setItem).toHaveBeenCalled();
  });
});
