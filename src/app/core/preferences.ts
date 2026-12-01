import { effect, Service, signal } from '@angular/core';

const BEST_KEY = 'sky-flapper:best';
const MUTE_KEY = 'sky-flapper:muted';

/** Player preferences and records, kept in signals and mirrored to localStorage. */
@Service()
export class Preferences {
  private readonly bestScore = signal(readNumber(BEST_KEY));
  private readonly isMuted = signal(readNumber(MUTE_KEY) === 1);

  readonly best = this.bestScore.asReadonly();
  readonly muted = this.isMuted.asReadonly();

  constructor() {
    effect(() => writeValue(BEST_KEY, String(this.bestScore())));
    effect(() => writeValue(MUTE_KEY, this.isMuted() ? '1' : '0'));
  }

  /** Records a finished run's score. Returns true when it beats the stored best. */
  recordScore(score: number): boolean {
    if (score <= this.bestScore()) return false;
    this.bestScore.set(score);
    return true;
  }

  toggleMute(): void {
    this.isMuted.update((m) => !m);
  }
}

function readNumber(key: string): number {
  try {
    return Number(localStorage.getItem(key)) || 0;
  } catch {
    return 0;
  }
}

function writeValue(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable — ignore */
  }
}
