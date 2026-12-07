/** Board is SIZE x SIZE, stored row-major: index = row * SIZE + col. */
export const SIZE = 6;
export const CELLS = SIZE * SIZE;
/** Every player always owns exactly this many pieces (on board + in supply). */
export const PIECES_PER_PLAYER = 8;

export type Player = 0 | 1;
/** A pup is the starting piece; it grows into a dog when it scores a line. */
export type Kind = 'pup' | 'dog';

export interface Piece {
  readonly owner: Player;
  readonly kind: Kind;
}

export type Cell = Piece | null;

/** Pieces a player holds off the board, ready to be placed. */
export interface Supply {
  readonly pup: number;
  readonly dog: number;
}

/** Three board indices in a straight line (orthogonal or diagonal). */
export type Line = readonly [number, number, number];

export type WinReason =
  /** Three of the player's dogs in a row. */
  | 'dogLine'
  /** All of the player's pieces are on the board and every one is a dog. */
  | 'allDogs';

export type Phase =
  /** Current player must place a piece. */
  | { readonly type: 'place' }
  /** Current player has overlapping lines and must pick which one scores. */
  | { readonly type: 'chooseLine'; readonly options: readonly Line[] }
  /** Current player has every piece on the board and must take one back. */
  | { readonly type: 'chooseRetire'; readonly options: readonly number[] }
  | {
      readonly type: 'over';
      readonly winner: Player;
      readonly reason: WinReason;
      /** The winning dog line, when reason is 'dogLine'. */
      readonly line?: Line;
    };

export interface GameState {
  readonly board: readonly Cell[];
  readonly supply: readonly [Supply, Supply];
  /** Player who must act now (or who made the final move, when over). */
  readonly current: Player;
  readonly phase: Phase;
  /** 1-based turn counter; increases each time play passes to the other player. */
  readonly turn: number;
}

export type Action =
  | { readonly type: 'place'; readonly kind: Kind; readonly index: number }
  /** Index into the `options` of the current 'chooseLine' phase. */
  | { readonly type: 'chooseLine'; readonly option: number }
  /** Board index of one of the current player's pieces. */
  | { readonly type: 'retire'; readonly index: number };

/** Things that happened while applying an action, in order. Useful for animation and logs. */
export type GameEvent =
  | { readonly type: 'placed'; readonly piece: Piece; readonly index: number }
  | { readonly type: 'nudged'; readonly piece: Piece; readonly from: number; readonly to: number }
  | {
      readonly type: 'fellOff';
      readonly piece: Piece;
      readonly from: number;
      /** Direction it was pushed, as [dRow, dCol]. */
      readonly direction: readonly [number, number];
    }
  | { readonly type: 'scored'; readonly player: Player; readonly line: Line; readonly pieces: readonly Piece[] }
  | { readonly type: 'retired'; readonly piece: Piece; readonly index: number }
  | { readonly type: 'won'; readonly winner: Player; readonly reason: WinReason; readonly line?: Line }
  | { readonly type: 'turnPassed'; readonly to: Player };

export interface StepResult {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
}
