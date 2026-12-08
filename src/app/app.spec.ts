import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FakeCanvas, FakeFrames, FakeResizeObserver } from '../testing/browser-fakes';
import { App } from './app';
import { Sound } from './game/sound';

const FRAME_MS = 1000 / 60;

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let host: HTMLElement;
  let canvas: FakeCanvas;
  let frames: FakeFrames;
  let sound: Sound;
  let size: { w: number; h: number };
  let vibrate: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    canvas = new FakeCanvas();
    frames = new FakeFrames();
    frames.install();
    FakeResizeObserver.install();
    size = { w: 360, h: 640 };
    vi.stubGlobal('devicePixelRatio', 2);
    vi.spyOn(Math, 'random').mockReturnValue(0.5); // every gap is at the same height
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => size.w);
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(() => size.h);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      (() => canvas.ctx) as unknown as HTMLCanvasElement['getContext'],
    );
    vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
  });

  afterEach(() => {
    TestBed.resetTestingModule(); // destroy the app while the fakes are still in place
    Reflect.deleteProperty(navigator, 'vibrate');
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function create(): Promise<void> {
    sound = TestBed.inject(Sound);
    for (const name of ['unlock', 'flap', 'score', 'crash'] as const) vi.spyOn(sound, name);
    fixture = TestBed.createComponent(App);
    host = fixture.nativeElement;
    await fixture.whenStable();
    frames.advance(FRAME_MS); // the first frame only sets the clock
  }

  function key(code: string, init: KeyboardEventInit = {}): KeyboardEvent {
    const ev = new KeyboardEvent('keydown', { code, cancelable: true, ...init });
    window.dispatchEvent(ev);
    return ev;
  }

  function query<T extends HTMLElement>(selector: string): T | null {
    return host.querySelector<T>(selector);
  }

  function text(selector: string): string | undefined {
    return query(selector)?.textContent?.trim();
  }

  function pointerDown(selector: string): Event {
    const ev = new Event('pointerdown', { bubbles: true, cancelable: true });
    query(selector)!.dispatchEvent(ev);
    return ev;
  }

  /** Runs whole frames, then waits for the template to update. */
  async function play(seconds: number): Promise<void> {
    for (let i = 0; i < Math.round(seconds * 60); i++) frames.advance(FRAME_MS);
    await fixture.whenStable();
  }

  function birdY(): number {
    return canvas.of('translate').at(-1)!.args[1];
  }

  /** Plays like a person would: flaps whenever the bird sinks below the middle of the gap. */
  async function playUntilScore(target: number): Promise<void> {
    for (let i = 0; i < 1200 && vi.mocked(sound.score).mock.calls.length < target; i++) {
      if (birdY() > 285) key('Space');
      canvas.calls = [];
      frames.advance(FRAME_MS);
    }
    await fixture.whenStable();
    expect(sound.score).toHaveBeenCalledTimes(target);
  }

  describe('start screen', () => {
    it('shows the title, without a best score on the first visit', async () => {
      await create();
      expect(text('h1')).toBe('SkyFlapper');
      expect(query('.best')).toBeNull();
      expect(query('.score')).toBeNull();
      expect(query('[aria-label="Pause"]')).toBeNull();
    });

    it('shows the stored best score', async () => {
      localStorage.setItem('sky-flapper:best', '9');
      await create();
      expect(text('.best')).toBe('Best: 9');
    });
  });

  describe('input', () => {
    beforeEach(create);

    it.each(['Space', 'ArrowUp', 'KeyW', 'Enter'])('starts and flaps with %s', async (code) => {
      expect(key(code).defaultPrevented).toBe(true);
      await play(0.1);
      expect(sound.unlock).toHaveBeenCalledOnce();
      expect(sound.flap).toHaveBeenCalledOnce();
      expect(text('.score')).toBe('0');
      expect(query('h1')).toBeNull();
    });

    it('starts with a tap', async () => {
      expect(pointerDown('canvas').defaultPrevented).toBe(true);
      await fixture.whenStable();
      expect(query('.score')).not.toBeNull();
    });

    it('ignores key repeats, but still stops the page from scrolling', async () => {
      expect(key('Space', { repeat: true }).defaultPrevented).toBe(true);
      await fixture.whenStable();
      expect(query('h1')).not.toBeNull();
    });

    it('leaves other keys alone', async () => {
      expect(key('KeyA').defaultPrevented).toBe(false);
      await fixture.whenStable();
      expect(query('h1')).not.toBeNull();
    });
  });

  describe('mute', () => {
    beforeEach(create);

    it('toggles with the button, without flapping', async () => {
      pointerDown('.icon.right');
      query('.icon.right')!.click();
      await fixture.whenStable();
      expect(query('.icon.right')!.getAttribute('aria-label')).toBe('Unmute');
      expect(localStorage.getItem('sky-flapper:muted')).toBe('1');
      expect(query('h1')).not.toBeNull();
    });

    it('toggles with M', async () => {
      key('KeyM');
      await fixture.whenStable();
      expect(query('.icon.right')!.getAttribute('aria-label')).toBe('Unmute');
      key('KeyM');
      await fixture.whenStable();
      expect(query('.icon.right')!.getAttribute('aria-label')).toBe('Mute');
    });
  });

  describe('pause', () => {
    beforeEach(create);

    it.each(['KeyP', 'Escape'])('does nothing with %s before the game starts', async (code) => {
      key(code);
      await fixture.whenStable();
      expect(query('.dim')).toBeNull();
    });

    it.each(['KeyP', 'Escape'])('freezes and resumes the game with %s', async (code) => {
      key('Space');
      await play(0.1);
      key(code);
      await fixture.whenStable();
      expect(text('.dim h2')).toBe('Paused');

      const y = birdY();
      await play(1);
      expect(birdY()).toBe(y);

      key(code);
      await play(0.1);
      expect(query('.dim')).toBeNull();
      expect(birdY()).not.toBe(y);
    });

    it('pauses with the button, without flapping', async () => {
      key('Space');
      await play(0.1);
      pointerDown('[aria-label="Pause"]');
      query('[aria-label="Pause"]')!.click();
      await play(0.1);
      expect(query('.dim')).not.toBeNull();
      expect(sound.flap).toHaveBeenCalledOnce();
    });

    it('resumes with a press that does not also flap', async () => {
      key('Space');
      await play(0.1);
      key('KeyP');
      key('Space');
      await play(0.1);
      expect(query('.dim')).toBeNull();
      expect(sound.flap).toHaveBeenCalledOnce();
    });

    it('pauses when the tab is hidden, but only while playing', async () => {
      const hidden = vi.spyOn(Document.prototype, 'hidden', 'get').mockReturnValue(true);
      const changeVisibility = async (isHidden: boolean) => {
        hidden.mockReturnValue(isHidden);
        document.dispatchEvent(new Event('visibilitychange'));
        await fixture.whenStable();
      };
      await changeVisibility(true);
      expect(query('.dim')).toBeNull();

      key('Space');
      await changeVisibility(false);
      expect(query('.dim')).toBeNull();

      await changeVisibility(true);
      expect(query('.dim')).not.toBeNull();
    });
  });

  describe('a full run', () => {
    it('scores, crashes with a new best, and restarts', async () => {
      await create();
      key('Space');
      await playUntilScore(2);
      expect(text('.score')).toBe('2');

      await play(2);
      expect(sound.crash).toHaveBeenCalledOnce();
      expect(vibrate).toHaveBeenCalledOnce();
      expect(text('.panel h2')).toBe('Game Over');
      const stats = [...host.querySelectorAll('.stats strong')].map((e) => e.textContent);
      expect(stats).toEqual(['2', '2']);
      expect(text('.badge')).toBe('New best!');
      expect(localStorage.getItem('sky-flapper:best')).toBe('2');

      key('Space');
      await fixture.whenStable();
      expect(query('.panel')).toBeNull();
      expect(text('.score')).toBe('0');

      await play(2);
      expect(query('.panel')).not.toBeNull();
      expect(query('.badge')).toBeNull();
    });

    it('works without vibration support', async () => {
      Reflect.deleteProperty(navigator, 'vibrate');
      await create();
      key('Space');
      await play(2);
      expect(text('.panel h2')).toBe('Game Over');
    });
  });

  describe('game loop', () => {
    it('advances in fixed steps, carrying leftover time to the next frame', async () => {
      await create();
      key('Space');
      const start = birdY();
      frames.advance(5); // less than one 120 Hz step
      expect(birdY()).toBe(start);
      frames.advance(5);
      expect(birdY()).not.toBe(start);
    });

    it('limits how far one long frame can advance the game', async () => {
      await create();
      key('Space');
      frames.advance(60_000);
      await fixture.whenStable();
      expect(query('.score')).not.toBeNull();
      expect(query('.panel')).toBeNull();
    });

    it('stops when the app is destroyed', async () => {
      await create();
      fixture.destroy();
      canvas.calls = [];
      frames.advance(FRAME_MS);
      expect(canvas.calls).toHaveLength(0);
      expect(FakeResizeObserver.instances[0].disconnect).toHaveBeenCalledOnce();
    });

    it('does not start without a 2D context', async () => {
      vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
      await create();
      expect(FakeResizeObserver.instances).toHaveLength(0);
      expect(canvas.calls).toHaveLength(0);
      expect(query('h1')).not.toBeNull();
    });
  });

  describe('layout', () => {
    function frameSize(): string[] {
      const { width, height } = query('.frame')!.style;
      return [width, height];
    }

    it.each([
      ['fills a 9:16 screen', 360, 640, '360px', '640px'],
      ['fills a tall phone', 360, 760, '360px', '760px'],
      ['stops at 9:20 on taller screens', 360, 1000, '360px', '800px'],
      ['uses a 9:16 card on a wide screen', 1600, 640, '360px', '640px'],
      ['limits the width on a big screen', 2560, 1440, '506px', '899px'],
    ])('%s', async (_, w, h, width, height) => {
      size = { w, h };
      await create();
      expect(frameSize()).toEqual([width, height]);
    });

    it('follows size changes, and ignores an empty container', async () => {
      await create();
      const [observer] = FakeResizeObserver.instances;
      expect(observer.observe).toHaveBeenCalledWith(query('.fit'));

      size = { w: 300, h: 600 };
      observer.notify();
      await fixture.whenStable();
      expect(frameSize()).toEqual(['300px', '600px']);

      size = { w: 0, h: 0 };
      observer.notify();
      await fixture.whenStable();
      expect(frameSize()).toEqual(['300px', '600px']);
    });

    it.each([
      [0, 1],
      [2, 2],
      [5, 3],
    ])('with a pixel ratio of %d, scales the canvas by %d', async (ratio, scale) => {
      vi.stubGlobal('devicePixelRatio', ratio);
      await create();
      const el = query<HTMLCanvasElement>('canvas')!;
      expect([el.width, el.height]).toEqual([360 * scale, 640 * scale]);
      expect(canvas.of('setTransform').at(-1)!.args).toEqual([scale, 0, 0, scale, 0, 0]);
    });
  });
});
