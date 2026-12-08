/** Fakes for the browser APIs jsdom doesn't implement: canvas, animation frames, ResizeObserver. */

export interface DrawCall {
  method: string;
  args: number[];
  fillStyle: unknown;
}

const VOID_METHODS = [
  'arc',
  'arcTo',
  'beginPath',
  'clearRect',
  'closePath',
  'ellipse',
  'fill',
  'fillRect',
  'lineTo',
  'moveTo',
  'restore',
  'rotate',
  'save',
  'setTransform',
  'stroke',
  'translate',
];

/** A 2D context that records every call, with the fill style active at that moment. */
export class FakeCanvas {
  calls: DrawCall[] = [];
  readonly ctx: CanvasRenderingContext2D;

  constructor() {
    const ctx: Record<string, unknown> = { fillStyle: '', strokeStyle: '', lineWidth: 1 };
    const record = (method: string, args: number[]) =>
      this.calls.push({ method, args, fillStyle: ctx['fillStyle'] });
    for (const method of VOID_METHODS) {
      ctx[method] = (...args: number[]) => void record(method, args);
    }
    for (const method of ['createLinearGradient', 'createRadialGradient']) {
      ctx[method] = (...args: number[]) => {
        record(method, args);
        return { addColorStop: () => undefined };
      };
    }
    this.ctx = ctx as unknown as CanvasRenderingContext2D;
  }

  of(method: string): DrawCall[] {
    return this.calls.filter((c) => c.method === method);
  }
}

/** Replaces requestAnimationFrame with a queue that tests advance by hand. */
export class FakeFrames {
  private readonly queue = new Map<number, FrameRequestCallback>();
  private nextId = 1;
  private now = 1000;

  install(): void {
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      this.queue.set(this.nextId, cb);
      return this.nextId++;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => this.queue.delete(id));
  }

  /** Moves the clock forward and runs the callbacks that were waiting for a frame. */
  advance(ms: number): void {
    this.now += ms;
    const due = [...this.queue.values()];
    this.queue.clear();
    for (const cb of due) cb(this.now);
  }
}

export class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  readonly observe = vi.fn();
  readonly unobserve = vi.fn();
  readonly disconnect = vi.fn();

  constructor(readonly notify: () => void) {
    FakeResizeObserver.instances.push(this);
  }

  static install(): void {
    FakeResizeObserver.instances = [];
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  }
}
