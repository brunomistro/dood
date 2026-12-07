import { ALL_LINES } from './board';
import { applyAction, legalActions, other } from './rules';
import { CELLS, SIZE, type Action, type GameState, type Player } from './types';

export type Difficulty = 'easy' | 'normal' | 'hard';

export interface AiOptions {
  difficulty?: Difficulty;
  /** Source of randomness in [0, 1); inject a seeded one for reproducible games. */
  random?: () => number;
  /** Override the thinking-time budget (ms) for the difficulty. */
  timeLimitMs?: number;
}

interface Profile {
  /** Deepest search (in actions) iterative deepening may reach. */
  maxDepth: number;
  /** Thinking time budget; depth 1 always completes regardless. */
  timeLimitMs: number;
  /** Random noise added to root scores, so easier bots make human-like mistakes. */
  noise: number;
}

const PROFILES: Record<Difficulty, Profile> = {
  easy: { maxDepth: 1, timeLimitMs: 200, noise: 120 },
  normal: { maxDepth: 2, timeLimitMs: 600, noise: 10 },
  hard: { maxDepth: 4, timeLimitMs: 1500, noise: 0 },
};

const WIN = 1_000_000;

class Timeout extends Error {}

/** Pick an action for the current player. Throws if the game is over. */
export function chooseAction(state: GameState, opts: AiOptions = {}): Action {
  const profile = PROFILES[opts.difficulty ?? 'normal'];
  const random = opts.random ?? Math.random;
  const actions = legalActions(state);
  if (actions.length === 0) throw new Error('No legal actions: the game is over.');
  if (actions.length === 1) return actions[0]!;

  const deadline = now() + (opts.timeLimitMs ?? profile.timeLimitMs);
  // Fixed per-move noise so it stays consistent across deepening iterations.
  const roots = actions.map((action) => ({
    action,
    child: applyAction(state, action).state,
    noise: random() * profile.noise,
    score: 0,
  }));

  let best = roots[0]!;
  for (let depth = 1; depth <= profile.maxDepth; depth++) {
    const search = new Search(depth === 1 ? Infinity : deadline);
    try {
      let alpha = -Infinity;
      for (const root of roots) {
        const raw = search.value(state, root.child, depth - 1, alpha - root.noise, Infinity);
        root.score = raw + root.noise;
        if (root.score > alpha) alpha = root.score;
      }
    } catch (e) {
      if (e instanceof Timeout) break;
      throw e;
    }
    // Completed this depth: adopt its result and search its best moves first next time.
    roots.sort((a, b) => b.score - a.score);
    best = roots[0]!;
    if (Math.abs(best.score) >= WIN / 2) break; // forced win/loss found
  }
  return best.action;
}

class Search {
  private nodes = 0;
  constructor(private readonly deadline: number) {}

  /** Value of `child` (reached from `parent`) from the point of view of `parent.current`. */
  value(parent: GameState, child: GameState, depth: number, alpha: number, beta: number): number {
    return child.current === parent.current
      ? this.negamax(child, depth, alpha, beta)
      : -this.negamax(child, depth, -beta, -alpha);
  }

  /** Score from the point of view of `state.current`, with alpha-beta pruning. */
  private negamax(state: GameState, depth: number, alpha: number, beta: number): number {
    if ((++this.nodes & 255) === 0 && now() > this.deadline) throw new Timeout();
    if (state.phase.type === 'over') {
      // Prefer faster wins / slower losses.
      const v = WIN + depth;
      return state.phase.winner === state.current ? v : -v;
    }
    if (depth <= 0) return evaluate(state, state.current);

    const children = legalActions(state).map((a) => applyAction(state, a).state);
    if (depth >= 2) {
      // Search the most promising children first so more of the tree is pruned.
      const mover = state.current;
      const keyed = children.map((c) => ({ c, k: evaluate(c, mover) }));
      keyed.sort((a, b) => b.k - a.k);
      for (let i = 0; i < keyed.length; i++) children[i] = keyed[i]!.c;
    }

    let best = -Infinity;
    for (const child of children) {
      const v = this.value(state, child, depth - 1, alpha, beta);
      if (v > best) best = v;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }
}

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Static evaluation: material (dogs owned) plus line threats and board control. */
export function evaluate(state: GameState, perspective: Player): number {
  if (state.phase.type === 'over') return state.phase.winner === perspective ? WIN : -WIN;
  return sideScore(state, perspective) - 1.1 * sideScore(state, other(perspective));
}

const CENTER_BONUS: readonly number[] = Array.from({ length: CELLS }, (_, i) => {
  const r = Math.floor(i / SIZE);
  const c = i % SIZE;
  // 0 on the edge, 2 in the middle 2x2: edge pieces are easy to push off.
  return Math.min(r, c, SIZE - 1 - r, SIZE - 1 - c);
});

function sideScore(state: GameState, p: Player): number {
  let score = 0;
  let dogs = state.supply[p].dog;
  for (let i = 0; i < CELLS; i++) {
    const cell = state.board[i];
    if (cell?.owner !== p) continue;
    if (cell.kind === 'dog') dogs++;
    score += CENTER_BONUS[i]! * (cell.kind === 'dog' ? 3 : 2);
  }
  score += dogs * 100;

  for (const line of ALL_LINES) {
    let mine = 0;
    let myDogs = 0;
    let empty = 0;
    for (const i of line) {
      const cell = state.board[i];
      if (!cell) empty++;
      else if (cell.owner === p) {
        mine++;
        if (cell.kind === 'dog') myDogs++;
      }
    }
    if (mine + empty !== 3 || mine < 2) continue;
    // Two of mine and an empty third cell: a threat.
    score += myDogs === 2 ? 70 : 18;
  }
  return score;
}
