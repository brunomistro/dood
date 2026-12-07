import { describe, expect, it } from 'vitest';
import { applyAction, chooseAction, createGame, isLegal, position, toIndex, type GameState } from '../src/engine';

const EMPTY = '......';

describe('ai', () => {
  it('returns a legal move from the opening at every difficulty', () => {
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      const s = createGame();
      expect(isLegal(s, chooseAction(s, { difficulty }))).toBe(true);
    }
  });

  it('takes an immediate win', () => {
    const s = position([EMPTY, EMPTY, '.A.AA.', EMPTY, EMPTY, EMPTY], { supply: [{ dog: 1 }, {}] });
    const action = chooseAction(s, { difficulty: 'normal', random: () => 0 });
    const next = applyAction(s, action).state;
    expect(next.phase).toMatchObject({ type: 'over', winner: 0 });
  });

  it('answers choice phases', () => {
    const s = position([EMPTY, EMPTY, '.a.aaa', EMPTY, EMPTY, EMPTY]);
    const choosing = applyAction(s, { type: 'place', kind: 'pup', index: toIndex(2, 0) }).state;
    expect(choosing.phase.type).toBe('chooseLine');
    expect(chooseAction(choosing).type).toBe('chooseLine');
  });

  it('plays a full game against itself without errors', () => {
    let s: GameState = createGame();
    let plies = 0;
    while (s.phase.type !== 'over' && plies < 300) {
      s = applyAction(s, chooseAction(s, { difficulty: 'easy' })).state;
      plies++;
    }
    expect(plies).toBeGreaterThan(0);
  });

  it('thinks at "hard" within a reasonable time on a busy board', () => {
    const s = position(['a..b..', '.A..b.', '..a...', '.b..B.', '...a..', 'b....a'], {
      supply: [{ dog: 1 }, {}],
    });
    const t0 = performance.now();
    chooseAction(s, { difficulty: 'hard' });
    expect(performance.now() - t0).toBeLessThan(5000);
  });
});
