# AGENTS.md

Guidance for AI coding agents working in this repository.

## Project overview

**Sky Flapper** is a tap-to-flap arcade game that runs entirely in the browser. It is front-end only: no backend, no API calls, and no image or audio assets. All art is drawn procedurally on an HTML5 canvas, and sound effects are synthesized with the Web Audio API.

- **Live site:** https://maub-dev.github.io/sky-flapper/
- **Repo:** https://github.com/maub-dev/sky-flapper (public)
- **Stack:** Angular 22 (standalone components, zoneless, signals), TypeScript 6.0, Canvas 2D, Web Audio

The game is an original take on the flappy-bird genre. Keep it original: don't add the name, sprites, sounds, or visual style of any existing game.

## Requirements

- **Node.js** `^22.22.3`, `^24.15.0`, or `>=26` (Angular 22 requirement). Local development and CI use **Node 24**.
- npm 11 (bundled with Node 24).

## Commands

```bash
npm install
npm start                                   # dev server at http://localhost:4200
npm run build                               # production build -> dist/sky-flapper/browser
npx ng build --base-href /sky-flapper/      # build exactly as GitHub Pages serves it
npm test                                    # unit tests in watch mode
npm run test:coverage                       # single run with coverage, fails below 90%
npm run lint                                # ESLint (angular-eslint) on src/**/*.ts and *.html
npm run format                              # Prettier: format every file
npm run format:check                        # Prettier: check formatting without writing
```

Run `npm run lint`, `npm run format:check`, and `npm run test:coverage` before committing; all must pass.

A pre-commit hook (Husky + lint-staged) runs automatically on staged files: `eslint --fix --max-warnings=0` then `prettier --write` on `*.ts`/`*.html`, and `prettier --write` on JS/JSON/CSS/MD/YAML. Fixes are added to the commit; any remaining ESLint error or warning aborts it. `npm install` sets the hook up through the `prepare` script. Config: `.husky/pre-commit` and the `lint-staged` key in `package.json`. Don't bypass it with `--no-verify`; fix the problem instead.

### Tests

Unit tests use **Vitest** with jsdom, run by Angular's `@angular/build:unit-test` builder (the `test` target in `angular.json`; there is no `vitest.config`). Specs sit next to the code as `*.spec.ts` and use the Vitest globals (`describe`, `it`, `vi`).

- Coverage must be at least **90% in every file** (statements, branches, functions, lines). `npm run test:coverage` fails below that, and CI runs it. The HTML report goes to `coverage/`.
- Every behavior change needs a test. Don't lower the thresholds or exclude files to make them pass.
- jsdom has no canvas, `ResizeObserver`, or Web Audio. Shared fakes are in `src/testing/browser-fakes.ts` (excluded from the app build): `FakeCanvas` records draw calls, and `FakeFrames` advances `requestAnimationFrame` by hand.
- Test `App` from the outside (key and pointer events, DOM, recorded draw calls), not through private members. The app is zoneless: act, `await fixture.whenStable()`, then assert; don't call `detectChanges()`.
- Mock `Math.random` when pillar positions matter.

## Architecture

```
src/app/
  app.ts / app.html / app.css   Root component: game loop, input, HUD/overlays
  app.config.ts                 Providers (no router: single-screen app)
  core/preferences.ts           Preferences service: best score + mute, signals mirrored to localStorage
  game/engine.ts                Pure simulation: physics, pillars, collisions, scoring, difficulty
  game/renderer.ts              Canvas drawing: sky, sun, clouds, parallax hills, pillars, ground, bird
  game/sound.ts                 Sound service: synthesized sound effects (flap, score, crash)
src/styles.css                  Global page styles
src/testing/browser-fakes.ts    Test fakes for canvas, animation frames, and ResizeObserver
```

The code is split by responsibility. Keep it that way:

- **`engine.ts`** is pure logic with no DOM, canvas, or Angular. The world is always 360 wide (`WORLD_W`), and its height (`worldH`) adapts to the screen between `WORLD_H_MIN` (640, 9:16) and `WORLD_H_MAX` (800, 9:20) through `resize()`. The ground (`GROUND_H`) stays at the bottom, so extra height becomes sky; use `playH` (world height minus ground), never a hard-coded 544. `step(dt)` advances the simulation and returns events (`flapped`, `scored`, `crashed`), and `input()` handles a player press. States are `'ready' | 'playing' | 'over'`. After a crash, a press restarts straight into play once `RESTART_DELAY` (0.7s) has passed; earlier presses are ignored so frantic tapping doesn't restart by accident.
- **`renderer.ts`** only reads engine state and draws it. It must never change game state. Position scenery relative to the ground (`playH - n`), not the top, so it looks right at every world height.
- **`app.ts`** owns the `requestAnimationFrame` loop. It runs a **fixed 120 Hz timestep** (`FIXED_DT`) with an accumulator, so physics behave the same at any refresh rate. Engine events trigger sounds and update the Angular signals behind the HTML overlays (score, game over panel, pause).
- **HUD/UI** (score, title, game over panel, pause/mute buttons) is Angular template markup layered over the canvas, not drawn on the canvas.
- **Layout:** a `ResizeObserver` on the `.fit` container calls `layout()`, which picks a frame shape between 9:16 and 9:20 to match the available space (the frame is at most 506px wide), resizes the engine world and the canvas, and sets the frame size through the `frameW`/`frameH` signals. Phones get a full-screen frame; desktops get a centered 9:16 card. The canvas backing store is scaled by `devicePixelRatio` (capped at 3) so it stays crisp.
- Overlay text is positioned in percentages of the frame. Anything placed below the bird (like `.start-info`) is anchored from the bottom so it stays between the bird and the ground at every height.

### Tuning

All gameplay constants are at the top of `engine.ts`: gravity, flap velocity, pipe spacing, gap size (`GAP_START` shrinking to `GAP_MIN`), and speed (`SPEED_START` rising to `SPEED_MAX`). Difficulty increases with score. Consecutive gaps are kept within ±180px of each other so they stay reachable.

### Persistence

The `Preferences` service (`core/preferences.ts`) owns the best score (`sky-flapper:best`) and mute setting (`sky-flapper:muted`). It exposes them as read-only signals, changes them through methods (`recordScore()`, `toggleMute()`), and writes them to `localStorage` in effects. Every storage access is wrapped in try/catch because storage can be unavailable. Keep that pattern.

## Conventions

- Standalone components, `ChangeDetectionStrategy.OnPush`, signals for UI state, and the new control flow (`@if`, `@for`).
- No zone.js: the app is zoneless. Don't add zone-dependent code.
- Bind host events with the component `host` metadata, not `@HostListener`.
- App-wide singletons (`Preferences`, `Sound`) are `@Service()` classes injected with `inject()`. `GameEngine` and `Renderer` stay plain classes with no Angular imports.
- Formatting is Prettier's job (`.prettierrc`, `.prettierignore`, `.editorconfig`); linting is ESLint's (`eslint.config.js`, set up with `ng add angular-eslint`). `eslint-config-prettier` stays last in the ESLint config so the two never conflict. Don't add formatting rules to ESLint.
- Line endings are LF everywhere (`.gitattributes`), matching Prettier's default.
- Keep the bundle small. Don't add runtime dependencies without a clear need; the initial bundle is about 40 kB transferred.
- Input: pointer (mouse/touch), Space / ↑ / W / Enter to flap, P / Esc to pause, M to mute. On-canvas buttons call `stopPropagation()` on `pointerdown` so pressing them doesn't also flap.
- Don't disable zoom in the viewport meta tag (`maximum-scale`, `user-scalable=no`), because it fails accessibility. The frame's `touch-action: none` already stops the browser from zooming or scrolling while you play.

## Workflow and CI

`main` is protected by a GitHub ruleset: no direct pushes, force pushes, or deletion. Every change goes through a pull request:

1. Create a branch (`git switch -c <name>`), commit, and push it. The pre-commit hook also refuses commits made on `main`.
2. Open a pull request against `main`. `.github/workflows/ci.yml` runs the `verify` job on the whole project: `npm run lint -- --max-warnings=0`, `npm run format:check`, `npm run test:coverage`, and a production build.
3. Merge only when `verify` passes and the PR is approved. The `verify` check can't be bypassed. The repository admin can bypass the approval rule when they are the only reviewer.

The `verify` job name is the required status check in the ruleset; if you rename it, update the ruleset (Settings → Rules) too.

## Deployment

`.github/workflows/deploy.yml` runs on every push to `main` (in practice, every merged pull request) and on manual dispatch. It builds and deploys `dist/sky-flapper/browser` to GitHub Pages. The base href comes from the repository name (`/sky-flapper/`). If you rename the repo or the Angular project, update the workflow's output path to match.

## Gotchas

- If `ng serve` reports `TS6053 ... lib.es2022.full.d.ts not found` after a dependency upgrade, the cache is stale. Delete `.angular/cache` and restart the server.
- Browsers block audio until the user interacts with the page. `Sound.unlock()` runs on the first press, so sound is silent before then.
- The app pauses automatically when the tab is hidden (`visibilitychange`).
