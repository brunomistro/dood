import { CELLS, PIECES_PER_PLAYER, SIZE, type Cell, type GameState, type Phase, type Player, type Supply } from './types';

/**
 * Text notation for boards, one string per row:
 *   .  empty
 *   a  player 0 pup     A  player 0 dog
 *   b  player 1 pup     B  player 1 dog
 * Whitespace inside a row is ignored, so rows may be written as "a . . . . .".
 */
const CHAR_TO_CELL: Record<string, Cell> = {
  '.': null,
  a: { owner: 0, kind: 'pup' },
  A: { owner: 0, kind: 'dog' },
  b: { owner: 1, kind: 'pup' },
  B: { owner: 1, kind: 'dog' },
};

export function parseBoard(rows: readonly string[]): Cell[] {
  if (rows.length !== SIZE) throw new Error(`Expected ${SIZE} rows, got ${rows.length}.`);
  const board: Cell[] = [];
  for (const raw of rows) {
    const row = raw.replace(/\s+/g, '');
    if (row.length !== SIZE) throw new Error(`Row "${raw}" must have ${SIZE} cells.`);
    for (const ch of row) {
      if (!(ch in CHAR_TO_CELL)) throw new Error(`Unknown cell character "${ch}".`);
      board.push(CHAR_TO_CELL[ch]!);
    }
  }
  return board;
}

export function formatBoard(board: readonly Cell[]): string {
  const rows: string[] = [];
  for (let r = 0; r < SIZE; r++) {
    let row = '';
    for (let c = 0; c < SIZE; c++) {
      const cell = board[r * SIZE + c];
      if (!cell) {
        row += '.';
        continue;
      }
      const ch = cell.owner === 0 ? 'a' : 'b';
      row += cell.kind === 'dog' ? ch.toUpperCase() : ch;
    }
    rows.push(row);
  }
  return rows.join('\n');
}

export interface PositionOptions {
  current?: Player;
  turn?: number;
  phase?: Phase;
  /**
   * Supply per player. Defaults to the pieces not on the board, split as
   * `dogs` dogs (default 0) and the rest pups.
   */
  supply?: [Partial<Supply>?, Partial<Supply>?];
}

/** Build a GameState from board rows. Validates that each player owns exactly 8 pieces. */
export function position(rows: readonly string[], opts: PositionOptions = {}): GameState {
  const board = parseBoard(rows);
  const supply = ([0, 1] as const).map((p) => {
    const onBoard = board.filter((c) => c?.owner === p).length;
    const remaining = PIECES_PER_PLAYER - onBoard;
    const given = opts.supply?.[p] ?? {};
    const dog = given.dog ?? 0;
    const pup = given.pup ?? remaining - dog;
    if (pup < 0 || dog < 0 || pup + dog !== remaining) {
      throw new Error(`Player ${p} has ${onBoard} on board; supply must total ${remaining}.`);
    }
    return { pup, dog };
  }) as [Supply, Supply];

  if (board.length !== CELLS) throw new Error('Bad board size.');
  return {
    board,
    supply,
    current: opts.current ?? 0,
    phase: opts.phase ?? { type: 'place' },
    turn: opts.turn ?? 1,
  };
}
