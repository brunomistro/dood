// PROTOTYPE: contract for the game-look variants (see ../main.ts).
// Question: "What should dood look and move like?" Delete this folder once one is picked.
import type { Kind, Piece, Player, Supply } from '../../../engine';

/** Everything a variant needs to draw a player's panel. */
export interface SideInfo {
  player: Player;
  name: string;
  isBot: boolean;
  isTurn: boolean;
  thinking: boolean;
  supply: Supply;
  onBoard: { pup: number; dog: number };
  /** Kind that a click on the board would place right now. */
  selected: Kind;
  /** Whether the kind buttons should be enabled. */
  canPick: boolean;
  pick(kind: Kind): void;
}

/** Geometry helpers for effects, all relative to the board element. */
export interface FxContext {
  board: HTMLElement;
  /** Overlay inside the board for ghosts, rings, lines. Pointer-events: none. */
  fx: HTMLElement;
  cell(index: number): HTMLElement;
  center(index: number): { x: number; y: number };
  cellSize(): number;
}

/** Each returns when its animation is done. Cancelled animations reject; the animator handles that. */
export interface Motion {
  /** The placed piece arrives. `el` is the piece element now in its cell. */
  place(ctx: FxContext, el: HTMLElement, index: number, piece: Piece): Promise<void>;
  /** The push wave from the placed piece; runs alongside slides/falls. */
  push(ctx: FxContext, origin: number, kind: Kind, anyFell: boolean): Promise<void>;
  /** A nudged piece moves from (dx, dy) away to its new cell. */
  slide(ctx: FxContext, el: HTMLElement, dx: number, dy: number): Promise<void>;
  /** A ghost of a piece leaves the board in `direction` ([dRow, dCol]). */
  fall(ctx: FxContext, ghost: HTMLElement, direction: readonly [number, number]): Promise<void>;
  /** Ghosts of scored/retired pieces travel to their owner's panel at `target`. */
  score(ctx: FxContext, ghosts: HTMLElement[], cells: readonly number[], target: { x: number; y: number }): Promise<void>;
  /** Celebration on the winning cells. */
  win(ctx: FxContext, cells: readonly number[], winner: Player): Promise<void>;
}

export interface CursorSpec {
  svg: string;
  /** Point inside the icon (px) that lands on the target. */
  tipX: number;
  tipY: number;
}

export interface Variant {
  key: string;
  name: string;
  /** Class put on the app root; all variant CSS is scoped under it. */
  className: string;
  playerNames: Record<Player, string>;
  /**
   * Full page markup. Must contain elements with these data-slot values:
   * mode (select), new-game, undo, status, choices, board, side-0, side-1, log.
   */
  template(): string;
  pieceElement(piece: Piece): HTMLElement;
  renderSide(el: HTMLElement, info: SideInfo): void;
  /** Optional custom log renderer; default is one <li> per line. */
  renderLog?(el: HTMLElement, lines: string[]): void;
  cursor: CursorSpec;
  motion: Motion;
}
