import { DIRECTIONS, findLines, linesOverlap, step } from './board';
import {
  CELLS,
  PIECES_PER_PLAYER,
  type Action,
  type Cell,
  type GameEvent,
  type GameState,
  type Kind,
  type Line,
  type Phase,
  type Piece,
  type Player,
  type StepResult,
} from './types';

export class IllegalActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IllegalActionError';
  }
}

export const other = (p: Player): Player => (p === 0 ? 1 : 0);

export function createGame(firstPlayer: Player = 0): GameState {
  return {
    board: Array<Cell>(CELLS).fill(null),
    supply: [
      { pup: PIECES_PER_PLAYER, dog: 0 },
      { pup: PIECES_PER_PLAYER, dog: 0 },
    ],
    current: firstPlayer,
    phase: { type: 'place' },
    turn: 1,
  };
}

export function legalActions(state: GameState): Action[] {
  const { phase } = state;
  switch (phase.type) {
    case 'place': {
      const supply = state.supply[state.current];
      const actions: Action[] = [];
      for (let index = 0; index < CELLS; index++) {
        if (state.board[index] !== null) continue;
        if (supply.pup > 0) actions.push({ type: 'place', kind: 'pup', index });
        if (supply.dog > 0) actions.push({ type: 'place', kind: 'dog', index });
      }
      return actions;
    }
    case 'chooseLine':
      return phase.options.map((_, option) => ({ type: 'chooseLine', option }));
    case 'chooseRetire':
      return phase.options.map((index) => ({ type: 'retire', index }));
    case 'over':
      return [];
  }
}

export function isLegal(state: GameState, action: Action): boolean {
  try {
    applyAction(state, action);
    return true;
  } catch (e) {
    if (e instanceof IllegalActionError) return false;
    throw e;
  }
}

/** Pure: returns the next state plus the events that happened. Throws IllegalActionError. */
export function applyAction(state: GameState, action: Action): StepResult {
  const d = new Draft(state);
  const { phase } = state;

  switch (action.type) {
    case 'place': {
      if (phase.type !== 'place') throw new IllegalActionError(`Cannot place during '${phase.type}'.`);
      const { index, kind } = action;
      if (!Number.isInteger(index) || index < 0 || index >= CELLS) {
        throw new IllegalActionError(`Cell ${index} is off the board.`);
      }
      if (d.board[index] !== null) throw new IllegalActionError(`Cell ${index} is occupied.`);
      if (d.supply[d.current][kind] <= 0) throw new IllegalActionError(`No ${kind} left in supply.`);

      const piece: Piece = { owner: d.current, kind };
      d.supply[d.current][kind]--;
      d.board[index] = piece;
      d.events.push({ type: 'placed', piece, index });
      nudgeNeighbours(d, index, kind);
      return resolveAfterPlacement(d);
    }

    case 'chooseLine': {
      if (phase.type !== 'chooseLine') throw new IllegalActionError(`No line to choose during '${phase.type}'.`);
      const line = phase.options[action.option];
      if (!line) throw new IllegalActionError(`Line option ${action.option} does not exist.`);
      scoreLine(d, line);
      return continueScoring(d);
    }

    case 'retire': {
      if (phase.type !== 'chooseRetire') throw new IllegalActionError(`Cannot retire during '${phase.type}'.`);
      if (!phase.options.includes(action.index)) {
        throw new IllegalActionError(`Cell ${action.index} is not one of your pieces.`);
      }
      const piece = d.board[action.index]!;
      d.board[action.index] = null;
      // A retired pup grows up: it returns to supply as a dog, just like scoring.
      d.supply[d.current].dog++;
      d.events.push({ type: 'retired', piece, index: action.index });
      return endTurn(d);
    }
  }
}

// ---------------------------------------------------------------------------
// Internals

type MutableSupply = { pup: number; dog: number };

/** Mutable working copy of a state while an action is resolved. */
class Draft {
  board: Cell[];
  supply: [MutableSupply, MutableSupply];
  current: Player;
  turn: number;
  events: GameEvent[] = [];

  constructor(s: GameState) {
    this.board = s.board.slice();
    this.supply = [{ ...s.supply[0] }, { ...s.supply[1] }];
    this.current = s.current;
    this.turn = s.turn;
  }

  finish(phase: Phase): StepResult {
    return {
      state: {
        board: this.board,
        supply: this.supply,
        current: this.current,
        phase,
        turn: this.turn,
      },
      events: this.events,
    };
  }
}

/**
 * Push every adjacent piece one cell directly away from `origin`.
 * - A pup cannot push dogs; a dog pushes everything.
 * - A piece only moves if the cell behind it is empty (no chain reactions).
 * - A piece pushed past the edge leaves the board and returns to its owner's supply.
 * Neighbours sit at distance 1 and destinations at distance 2, so the order doesn't matter.
 */
function nudgeNeighbours(d: Draft, origin: number, pusher: Kind): void {
  for (const [dr, dc] of DIRECTIONS) {
    const from = step(origin, dr, dc);
    if (from < 0) continue;
    const piece = d.board[from];
    if (!piece) continue;
    if (pusher === 'pup' && piece.kind === 'dog') continue;

    const to = step(from, dr, dc);
    if (to < 0) {
      d.board[from] = null;
      d.supply[piece.owner][piece.kind]++;
      d.events.push({ type: 'fellOff', piece, from, direction: [dr, dc] });
    } else if (d.board[to] === null) {
      d.board[from] = null;
      d.board[to] = piece;
      d.events.push({ type: 'nudged', piece, from, to });
    }
  }
}

function resolveAfterPlacement(d: Draft): StepResult {
  // Wins are checked first. The mover has priority, but pushing the opponent's
  // dogs into a line of three hands them the win.
  for (const p of [d.current, other(d.current)]) {
    const dogLines = findLines(d.board, p, true);
    if (dogLines.length > 0) return win(d, p, 'dogLine', dogLines[0]);
  }
  const moverDogsOnBoard = d.board.filter((c) => c?.owner === d.current && c.kind === 'dog').length;
  if (moverDogsOnBoard === PIECES_PER_PLAYER) return win(d, d.current, 'allDogs');

  return continueScoring(d);
}

/**
 * Score the mover's lines of three. Lines that don't overlap any other line score
 * automatically; when lines overlap (e.g. four in a row) the mover must choose.
 * Only the mover's lines score — the opponent's lines wait for their own turn.
 */
function continueScoring(d: Draft): StepResult {
  for (;;) {
    const lines = findLines(d.board, d.current);
    if (lines.length === 0) break;
    const independent = lines.find((l) => lines.every((o) => o === l || !linesOverlap(l, o)));
    if (!independent) return d.finish({ type: 'chooseLine', options: lines });
    scoreLine(d, independent);
  }

  const supply = d.supply[d.current];
  if (supply.pup + supply.dog === 0) {
    const options: number[] = [];
    d.board.forEach((c, i) => {
      if (c?.owner === d.current) options.push(i);
    });
    return d.finish({ type: 'chooseRetire', options });
  }

  return endTurn(d);
}

/** Remove a line from the board; every piece in it returns to supply as a dog. */
function scoreLine(d: Draft, line: Line): void {
  const pieces = line.map((i) => d.board[i]!);
  for (const i of line) d.board[i] = null;
  d.supply[d.current].dog += pieces.length;
  d.events.push({ type: 'scored', player: d.current, line, pieces });
}

function endTurn(d: Draft): StepResult {
  d.current = other(d.current);
  d.turn++;
  d.events.push({ type: 'turnPassed', to: d.current });
  return d.finish({ type: 'place' });
}

function win(d: Draft, winner: Player, reason: 'dogLine' | 'allDogs', line?: Line): StepResult {
  d.events.push({ type: 'won', winner, reason, line });
  return d.finish({ type: 'over', winner, reason, line });
}

// ---------------------------------------------------------------------------
// Queries

export interface PieceCounts {
  pupsOnBoard: number;
  dogsOnBoard: number;
  pupsInSupply: number;
  dogsInSupply: number;
}

export function pieceCounts(state: GameState, player: Player): PieceCounts {
  let pupsOnBoard = 0;
  let dogsOnBoard = 0;
  for (const c of state.board) {
    if (c?.owner !== player) continue;
    if (c.kind === 'pup') pupsOnBoard++;
    else dogsOnBoard++;
  }
  const s = state.supply[player];
  return { pupsOnBoard, dogsOnBoard, pupsInSupply: s.pup, dogsInSupply: s.dog };
}
