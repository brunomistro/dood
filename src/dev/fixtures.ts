/**
 * Dev-only stress fixtures for the game screen, chosen with `?data=` in the URL.
 * They enter through the same boundary as real play: the controller's history
 * (and the player names), never by touching the view's markup.
 */
import { applyAction, createGame, legalActions, position, type GameState } from '../engine';
import type { GameController, Snapshot } from '../ui/controller';
import { PLAYER_NAMES } from '../ui/theme';

export const FIXTURES = ['demo', 'worst', 'won', 'empty'] as const;
export type Fixture = (typeof FIXTURES)[number];

/** Deterministic random play so the fixture is the same on every reload. */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A long game: random legal moves until `turns` turns have passed without anyone winning. */
function longGame(turns: number): Snapshot[] {
  for (let seed = 1; ; seed++) {
    const rand = seeded(seed);
    let state: GameState = createGame(0);
    const history: Snapshot[] = [{ state, events: [] }];
    while (state.phase.type !== 'over' && state.turn < turns) {
      const actions = legalActions(state);
      const { state: next, events } = applyAction(state, actions[Math.floor(rand() * actions.length)]!);
      history.push({ state: next, events });
      state = next;
    }
    if (state.phase.type !== 'over') return history;
  }
}

/**
 * Biscuit drops a dog on D3 and completes four overlapping lines at once (a row
 * of five and a column), the most one placement can make with 8 pieces while
 * staying put. Opponent pieces block the column from being pushed apart.
 */
function manyLines(): Snapshot {
  const before = position(
    [
      '. . . b . .', // D1 blocks the column
      '. . . a . .', // D2
      '. a a . a a', // the row, D3 empty
      '. . . a . .', // D4
      '. . . b . b', // D5 blocks
      'a . . . . .', // out of the way
    ],
    { current: 0, turn: 40, supply: [{ pup: 0, dog: 1 }, { pup: 2, dog: 3 }] },
  );
  return { state: before, events: [] };
}

export function applyFixture(game: GameController, fixture: Fixture): void {
  if (fixture === 'demo') return;
  if (fixture === 'empty') {
    game.newGame('local');
    return;
  }

  // A long-but-real name next to a very short one: what a "name your dog" field would get.
  PLAYER_NAMES[0] = 'Sir Wigglesworth-Barkington';
  PLAYER_NAMES[1] = 'Jo';
  game.newGame('local');

  if (fixture === 'worst') {
    const history = longGame(60);
    const setup = manyLines();
    const { state, events } = applyAction(setup.state, { type: 'place', kind: 'dog', index: 15 });
    game.history = [...history, setup, { state, events }];
  } else {
    // Won with all eight dogs on the board: the longest headline.
    const state = position(['A . A . A .', '. . . . . .', 'A . A . A .', '. . . b . .', 'A . . . A .', '. . . . . .'], {
      current: 0,
      turn: 61,
      phase: { type: 'over', winner: 0, reason: 'allDogs' },
    });
    game.history = [...longGame(60), { state, events: [{ type: 'won', winner: 0, reason: 'allDogs' }] }];
  }
}

/** Bottom-centre segmented control for switching fixtures. Plain chrome, not part of the design. */
export function mountFixtureToggle(current: Fixture): void {
  const bar = document.createElement('div');
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Dev data');
  bar.style.cssText =
    'position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:99;display:flex;gap:2px;padding:3px;' +
    'background:#e5e5e5;border-radius:999px;font:12px system-ui,sans-serif;box-shadow:0 1px 4px rgba(0,0,0,.2)';
  for (const f of FIXTURES) {
    const b = document.createElement('button');
    b.textContent = f === 'demo' ? 'Demo data' : f === 'worst' ? 'Worst case' : f === 'won' ? 'Won' : 'Empty';
    b.setAttribute('aria-pressed', String(f === current));
    b.style.cssText = `border:0;border-radius:999px;padding:4px 10px;cursor:pointer;color:#222;background:${f === current ? '#fff' : 'transparent'}`;
    b.addEventListener('click', () => {
      const url = new URL(location.href);
      url.searchParams.set('data', f);
      location.href = url.href;
    });
    bar.append(b);
  }
  document.body.append(bar);
}
