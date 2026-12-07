import { CELLS, type Cell, type GameEvent, type Player } from '../engine';
import type { FxContext } from './fx';
import { currentMotion } from './motion';
import { pieceElement } from './theme';

export interface AnimatorHooks {
  /** Draw these pieces in the board cells (no highlights). */
  renderBoard(board: readonly Cell[]): void;
  /** Centre of a player's panel, relative to the board. */
  panelCenter(player: Player): { x: number; y: number };
}

/**
 * Replays the events of one action as a sequence of animated steps:
 * place -> push (slides + falls together) -> each scored line -> retire -> win.
 * The board is redrawn at each intermediate position, so pieces that later
 * leave the board are still visible while they move.
 */
export class Animator {
  private generation = 0;

  constructor(
    private readonly ctx: FxContext,
    private readonly hooks: AnimatorHooks,
  ) {}

  /** Stop everything in flight and clear effects. */
  cancel(): void {
    this.generation++;
    for (const a of this.ctx.board.getAnimations({ subtree: true })) a.cancel();
    this.ctx.fx.replaceChildren();
  }

  async play(before: readonly Cell[], events: readonly GameEvent[]): Promise<void> {
    const gen = this.generation;
    const live = () => gen === this.generation;
    const { ctx, hooks } = this;
    const motion = currentMotion();
    const board = before.slice();
    const pieceAt = (i: number) => ctx.cell(i).querySelector<HTMLElement>('[data-piece]');

    const step = async (p: Promise<unknown>) => {
      try {
        await p;
      } catch {
        // Animation cancelled: fall through to the liveness check.
      }
      if (!live()) throw new Cancelled();
    };

    try {
      for (let i = 0; i < events.length; i++) {
        const e = events[i]!;

        if (e.type === 'placed') {
          board[e.index] = e.piece;
          hooks.renderBoard(board);
          const el = pieceAt(e.index);
          if (el) await step(motion.place(ctx, el, e.index, e.piece));

          // Every nudge from this placement happens at once.
          const pushes: GameEvent[] = [];
          while (events[i + 1]?.type === 'nudged' || events[i + 1]?.type === 'fellOff') pushes.push(events[++i]!);

          const ghosts = new Map<GameEvent, HTMLElement>();
          for (const p of pushes) {
            if (p.type === 'fellOff') ghosts.set(p, this.ghost(p.piece, p.from));
          }
          for (const p of pushes) {
            if (p.type === 'nudged') {
              board[p.from] = null;
              board[p.to] = p.piece;
            } else if (p.type === 'fellOff') {
              board[p.from] = null;
            }
          }
          hooks.renderBoard(board);

          const tasks: Promise<void>[] = [
            motion.push(ctx, e.index, e.piece.kind, pushes.some((p) => p.type === 'fellOff')),
          ];
          for (const p of pushes) {
            if (p.type === 'nudged') {
              const el = pieceAt(p.to);
              const from = ctx.center(p.from);
              const to = ctx.center(p.to);
              if (el) tasks.push(motion.slide(ctx, el, from.x - to.x, from.y - to.y));
            } else if (p.type === 'fellOff') {
              const g = ghosts.get(p)!;
              tasks.push(motion.fall(ctx, g, p.direction).finally(() => g.remove()));
            }
          }
          await step(Promise.all(tasks));
          continue;
        }

        if (e.type === 'scored' || e.type === 'retired') {
          const cells = e.type === 'scored' ? [...e.line] : [e.index];
          const owner = e.type === 'scored' ? e.player : e.piece.owner;
          const ghosts = cells.map((c) => this.ghost(board[c]!, c));
          for (const c of cells) board[c] = null;
          hooks.renderBoard(board);
          await step(
            motion.score(ctx, ghosts, cells, hooks.panelCenter(owner)).finally(() => ghosts.forEach((g) => g.remove())),
          );
          continue;
        }

        if (e.type === 'won') {
          const cells = e.line
            ? [...e.line]
            : Array.from({ length: CELLS }, (_, c) => c).filter((c) => board[c]?.owner === e.winner);
          await step(motion.win(ctx, cells, e.winner));
        }
      }
    } catch (err) {
      if (!(err instanceof Cancelled)) throw err;
    }
  }

  /** A copy of a piece floating in the fx layer over a cell. */
  private ghost(piece: NonNullable<Cell>, index: number): HTMLElement {
    const size = this.ctx.cellSize();
    const { x, y } = this.ctx.center(index);
    const g = document.createElement('div');
    g.className = 'absolute grid place-items-center';
    g.style.left = `${x - size / 2}px`;
    g.style.top = `${y - size / 2}px`;
    g.style.width = `${size}px`;
    g.style.height = `${size}px`;
    g.append(pieceElement(piece));
    this.ctx.fx.append(g);
    return g;
  }
}

class Cancelled extends Error {}
