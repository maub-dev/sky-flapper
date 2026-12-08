import { FakeCanvas, FakeFrames, FakeResizeObserver } from './testing/browser-fakes';

describe('main', () => {
  beforeEach(() => {
    vi.resetModules(); // main.ts bootstraps on import, so each test needs a fresh copy
    new FakeFrames().install();
    FakeResizeObserver.install();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      (() => new FakeCanvas().ctx) as unknown as HTMLCanvasElement['getContext'],
    );
  });

  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('bootstraps the app into the page', async () => {
    const error = vi.spyOn(console, 'error');
    document.body.append(document.createElement('app-root'));
    await import('./main');
    await vi.waitFor(() => expect(document.querySelector('app-root h1')).not.toBeNull());
    expect(error).not.toHaveBeenCalled();
  });

  it('logs a failed bootstrap', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await import('./main'); // there is no <app-root> in the page
    await vi.waitFor(() =>
      expect(error).toHaveBeenCalledWith(
        expect.objectContaining({ message: expect.stringContaining('app-root') }),
      ),
    );
  });
});
