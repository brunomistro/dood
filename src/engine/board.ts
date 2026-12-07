import { CELLS, SIZE, type Cell, type Line, type Player } from './types';

/** The 8 neighbouring directions as [dRow, dCol]. */
export const DIRECTIONS: readonly (readonly [number, number])[] = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
];

export const toIndex = (row: number, col: number): number => row * SIZE + col;
export const rowOf = (index: number): number => Math.floor(index / SIZE);
export const colOf = (index: number): number => index % SIZE;
export const inBounds = (row: number, col: number): boolean =>
  row >= 0 && row < SIZE && col >= 0 && col < SIZE;

/** Index one step from `index` in direction [dr, dc], or -1 if that leaves the board. */
export function step(index: number, dr: number, dc: number): number {
  const r = rowOf(index) + dr;
  const c = colOf(index) + dc;
  return inBounds(r, c) ? toIndex(r, c) : -1;
}

/** Human-friendly coordinate, e.g. index 0 -> "A1", columns A-F left to right, rows 1-6 top to bottom. */
export function coordName(index: number): string {
  return `${String.fromCharCode(65 + colOf(index))}${rowOf(index) + 1}`;
}

/** Every 3-cell window on the board in the 4 line directions (80 on a 6x6 board). */
export const ALL_LINES: readonly Line[] = (() => {
  const lines: Line[] = [];
  const lineDirs = [[0, 1], [1, 0], [1, 1], [1, -1]] as const;
  for (let i = 0; i < CELLS; i++) {
    for (const [dr, dc] of lineDirs) {
      const b = step(i, dr, dc);
      const c = b < 0 ? -1 : step(b, dr, dc);
      if (c >= 0) lines.push([i, b, c]);
    }
  }
  return lines;
})();

/** All 3-in-a-row windows fully owned by `player` (only dogs, if `dogsOnly`). */
export function findLines(board: readonly Cell[], player: Player, dogsOnly = false): Line[] {
  return ALL_LINES.filter((line) =>
    line.every((i) => {
      const p = board[i];
      return p !== null && p.owner === player && (!dogsOnly || p.kind === 'dog');
    }),
  );
}

export const linesOverlap = (a: Line, b: Line): boolean => a.some((i) => b.includes(i));
