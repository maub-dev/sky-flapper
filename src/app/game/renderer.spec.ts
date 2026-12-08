import { FakeCanvas } from '../../testing/browser-fakes';
import { GameEngine, GROUND_H, PIPE_W, WORLD_H_MAX, WORLD_H_MIN, WORLD_W } from './engine';
import { Renderer } from './renderer';

const MOSS = '#7dc47a';
const PUPIL = '#1d1a2a';
const SOIL = '#d9b47a';
const FAR_HILLS = '#7fb8a4';

describe('Renderer', () => {
  let canvas: FakeCanvas;
  let renderer: Renderer;
  let engine: GameEngine;

  beforeEach(() => {
    canvas = new FakeCanvas();
    renderer = new Renderer(canvas.ctx);
    engine = new GameEngine();
  });

  it.each([WORLD_H_MIN, WORLD_H_MAX])('keeps the ground at the bottom of a %d world', (h) => {
    engine.resize(h);
    renderer.draw(engine);
    expect(canvas.calls[0]).toMatchObject({ method: 'clearRect', args: [0, 0, WORLD_W, h] });
    const soil = canvas.of('fillRect').filter((c) => c.fillStyle === SOIL);
    expect(soil.map((c) => c.args)).toEqual([[0, h - GROUND_H, WORLD_W, GROUND_H]]);
  });

  it('draws the bird at its position and angle, and restores the context', () => {
    Object.assign(engine.bird, { x: 96, y: 123, angle: 0.4 });
    renderer.draw(engine);
    expect(canvas.of('translate').map((c) => c.args)).toEqual([[96, 123]]);
    expect(canvas.of('rotate').map((c) => c.args)).toEqual([[0.4]]);
    expect(canvas.of('save')).toHaveLength(1);
    expect(canvas.of('restore')).toHaveLength(1);
  });

  it('draws a round pupil while alive and a cross after a crash', () => {
    const pupil = (method: string) => canvas.of(method).filter((c) => c.fillStyle === PUPIL);
    renderer.draw(engine);
    expect(pupil('arc')).toHaveLength(1);
    expect(pupil('lineTo')).toHaveLength(0);

    canvas.calls = [];
    engine.state = 'over';
    renderer.draw(engine);
    expect(pupil('arc')).toHaveLength(0);
    expect(pupil('lineTo')).toHaveLength(2);
  });

  it('draws no pillars before the game starts', () => {
    renderer.draw(engine);
    expect(canvas.calls.some((c) => c.fillStyle === MOSS)).toBe(false);
  });

  it('leaves the gap of each pillar open, with moss on both edges', () => {
    engine.pipes = [{ x: 200, gapY: 250, gap: 150, scored: false }];
    renderer.draw(engine);

    const bodies = canvas
      .of('fillRect')
      .filter(({ args: [x, , w] }) => x === 204 && w === PIPE_W - 8);
    expect(bodies.map(({ args: [, y, , h] }) => [y, y + h])).toEqual([
      [-10, 175],
      [325, engine.playH],
    ]);
    // Each cap traces its moss and then its outline, both while the moss color is set.
    const moss = canvas.of('moveTo').filter((c) => c.fillStyle === MOSS);
    expect(moss.map((c) => c.args[1])).toEqual([169, 153, 325, 325]);
  });

  it('scrolls the scenery', () => {
    const hills = () => canvas.of('lineTo').filter((c) => c.fillStyle === FAR_HILLS);
    renderer.draw(engine);
    const before = hills();
    canvas.calls = [];
    engine.scroll = 500;
    renderer.draw(engine);
    expect(hills()).toHaveLength(before.length);
    expect(hills()).not.toEqual(before);
  });

  it('never changes the game state', () => {
    engine.input();
    engine.step(1 / 120);
    const before = structuredClone({ ...engine });
    renderer.draw(engine);
    expect({ ...engine }).toEqual(before);
  });
});
