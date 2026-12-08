import { BIRD_R, GameEngine, GROUND_H, PIPE_W, WORLD_H_MAX, WORLD_H_MIN, WORLD_W } from './engine';

const DT = 1 / 120;

describe('GameEngine', () => {
  let engine: GameEngine;

  beforeEach(() => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    engine = new GameEngine();
  });

  afterEach(() => vi.restoreAllMocks());

  function run(seconds: number): void {
    for (let i = 0; i < Math.round(seconds / DT); i++) engine.step(DT);
  }

  function crash(): void {
    engine.input();
    engine.step(DT);
    engine.bird.y = engine.playH;
    expect(engine.step(DT).crashed).toBe(true);
  }

  describe('resize', () => {
    it.each([
      [100, WORLD_H_MIN],
      [700.4, 700],
      [5000, WORLD_H_MAX],
    ])('turns a height of %d into %d', (height, expected) => {
      engine.resize(height);
      expect(engine.worldH).toBe(expected);
      expect(engine.playH).toBe(expected - GROUND_H);
    });

    it('keeps the bird above the ground when the world shrinks', () => {
      engine.resize(WORLD_H_MAX);
      engine.bird.y = engine.playH - BIRD_R;
      engine.resize(WORLD_H_MIN);
      expect(engine.bird.y).toBe(engine.playH - BIRD_R);
    });
  });

  describe('ready', () => {
    it('hovers around the start height while the scenery scrolls', () => {
      for (let i = 0; i < 480; i++) {
        expect(engine.step(DT)).toEqual({ flapped: false, scored: false, crashed: false });
        expect(Math.abs(engine.bird.y - engine.playH * 0.45)).toBeLessThanOrEqual(8);
      }
      expect(engine.state).toBe('ready');
      expect(engine.scroll).toBeCloseTo(600);
      expect(engine.pipes).toEqual([]);
    });

    it('starts playing on the first press, with a pillar off screen', () => {
      expect(engine.input()).toBe(false);
      expect(engine.state).toBe('playing');
      expect(engine.pipes).toHaveLength(1);
      expect(engine.pipes[0].x).toBeGreaterThan(WORLD_W);
    });
  });

  describe('flight', () => {
    it('flaps once per press', () => {
      engine.input();
      const y = engine.bird.y;
      expect(engine.step(DT).flapped).toBe(true);
      expect(engine.bird.y).toBeLessThan(y);
      expect(engine.bird.angle).toBeLessThan(0);
      expect(engine.step(DT).flapped).toBe(false);
    });

    it('falls and tilts down without further presses', () => {
      engine.input();
      run(0.5);
      expect(engine.bird.vy).toBeGreaterThan(0);
      expect(engine.bird.angle).toBeGreaterThan(0);
    });

    it('limits the fall speed', () => {
      engine.input();
      engine.step(DT);
      engine.bird.y = 0;
      engine.bird.vy = 719;
      engine.step(DT);
      expect(engine.bird.vy).toBe(720);
    });

    it('stops the bird just above the screen', () => {
      engine.input();
      engine.step(DT);
      engine.bird.y = -200;
      engine.step(DT);
      expect(engine.bird.y).toBe(BIRD_R - 40);
      expect(engine.state).toBe('playing');
    });
  });

  describe('pillars', () => {
    beforeEach(() => {
      engine.input();
      engine.step(DT);
    });

    it('scores each pillar once, after the bird has passed it', () => {
      const x = engine.bird.x - PIPE_W;
      engine.pipes = [{ x: x + 2, gapY: engine.bird.y, gap: 170, scored: false }];
      expect(engine.step(DT).scored).toBe(false);
      expect(engine.step(DT).scored).toBe(true);
      expect(engine.score).toBe(1);
      expect(engine.step(DT).scored).toBe(false);
      expect(engine.score).toBe(1);
    });

    it('removes pillars that have left the screen and keeps new ones coming', () => {
      engine.pipes = [{ x: -PIPE_W - 10, gapY: 272, gap: 170, scored: true }];
      engine.step(DT);
      expect(engine.pipes).toEqual([{ x: WORLD_W, gapY: 272, gap: 170, scored: false }]);
    });

    it('spaces pillars evenly', () => {
      engine.pipes = [{ x: 139, gapY: 272, gap: 170, scored: false }];
      engine.step(DT);
      expect(engine.pipes).toHaveLength(2);
      expect(engine.pipes[1].x - engine.pipes[0].x).toBeCloseTo(220);
    });

    it.each([
      ['below', 145, 1, 325],
      ['above', 399, 0, 219],
    ])('keeps the next gap reachable when it is far %s', (_, prevY, random, expected) => {
      vi.mocked(Math.random).mockReturnValue(random);
      engine.pipes = [{ x: 139, gapY: prevY, gap: 170, scored: false }];
      engine.step(DT);
      expect(engine.pipes[1].gapY).toBe(expected);
    });

    it.each([
      ['hits the upper pillar', 400, true],
      ['hits the lower pillar', 100, true],
      ['flies through the gap', 240, false],
    ])('%s', (_, gapY, crashed) => {
      engine.pipes = [{ x: 80, gapY, gap: 100, scored: false }];
      expect(engine.step(DT).crashed).toBe(crashed);
      expect(engine.state).toBe(crashed ? 'over' : 'playing');
    });
  });

  it.each([
    [0, 150, 170],
    [10, 180, 150],
    [100, 220, 128],
  ])('at score %d the speed is %d and new gaps are %d', (score, speed, gap) => {
    engine.score = score;
    engine.input();
    expect(engine.speed).toBe(speed);
    expect(engine.pipes[0].gap).toBe(gap);
  });

  describe('game over', () => {
    it('crashes when the bird hits the ground', () => {
      crash();
      expect(engine.state).toBe('over');
      expect(engine.bird.y).toBe(engine.playH - BIRD_R);
    });

    it('lets the bird tumble to the ground with the world stopped', () => {
      crash();
      engine.bird.y = 200;
      const { scroll } = engine;
      const { wingPhase } = engine.bird;
      run(2);
      expect(engine.bird.y).toBe(engine.playH - BIRD_R);
      expect(engine.bird.angle).toBeCloseTo(Math.PI / 2);
      expect(engine.bird.wingPhase).toBe(wingPhase);
      expect(engine.scroll).toBe(scroll);
    });

    it('ignores presses right after the crash', () => {
      crash();
      run(0.6);
      expect(engine.input()).toBe(false);
      expect(engine.state).toBe('over');
    });

    it('restarts straight into play after the delay', () => {
      crash();
      engine.score = 7;
      run(0.75);
      expect(engine.input()).toBe(true);
      expect(engine.state).toBe('playing');
      expect(engine.score).toBe(0);
      expect(engine.pipes).toHaveLength(1);
      expect(engine.bird.y).toBeCloseTo(engine.playH * 0.45);
      expect(engine.step(DT).flapped).toBe(true);
    });
  });
});
