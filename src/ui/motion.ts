import type { Kind, Piece, Player } from '../engine';
import { lifted, play, removeAfter, spawn, type FxContext } from './fx';

/**
 * How each step of a move is animated. Each function resolves when its
 * animation ends; cancelled animations reject and the animator handles that.
 */
export interface Motion {
  /** The placed piece arrives. `el` is the piece element already in its cell. */
  place(ctx: FxContext, el: HTMLElement, index: number, piece: Piece): Promise<void>;
  /** The push from the placed piece; runs alongside slides and falls. */
  push(ctx: FxContext, origin: number, kind: Kind, anyFell: boolean): Promise<void>;
  /** A nudged piece travels from (dx, dy) away into its new cell. */
  slide(ctx: FxContext, el: HTMLElement, dx: number, dy: number): Promise<void>;
  /** A ghost of a piece leaves the board in `direction` ([dRow, dCol]). */
  fall(ctx: FxContext, ghost: HTMLElement, direction: readonly [number, number]): Promise<void>;
  /** Ghosts of scored or retired pieces travel to their owner's panel at `target`. */
  score(ctx: FxContext, ghosts: HTMLElement[], cells: readonly number[], target: { x: number; y: number }): Promise<void>;
  /** Celebration on the winning cells. */
  win(ctx: FxContext, cells: readonly number[], winner: Player): Promise<void>;
}

/** Easing tokens, mirrored as --ease-* in style.css's theme. */
export const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
export const EASE_IN_OUT = 'cubic-bezier(0.77, 0, 0.175, 1)';
/** easeOutBack: a small overshoot, kept for the "boop" itself. */
export const EASE_OUT_BACK = 'cubic-bezier(0.34, 1.56, 0.64, 1)';
/** Gravity only: a piece already in the air dropping away. Never for UI entering or responding. */
const GRAVITY = 'cubic-bezier(0.55, 0, 1, 0.45)';

/*
 * Multi-step paths (drop, hop, arc) put their easing on each keyframe and run the
 * whole timeline linearly. One curve across the whole timeline would bunch the
 * early keyframes into the first few frames: under EASE_OUT a 320ms drop lands
 * at 47ms and then drifts for 240ms.
 */

const CONFETTI = ['rounded-[3px] bg-[#e76f51]', 'rounded-[3px] bg-[#ffd166]', 'rounded-[3px] bg-[#2a9d8f]', 'rounded-full bg-[#f4a261]'];

/** Up and back down: decelerate into the apex, then settle. */
const hopFrames = (peak: string): Keyframe[] => [
  { transform: 'none', easing: EASE_OUT },
  { transform: peak, easing: EASE_IN_OUT },
  { transform: 'none' },
];

/** Playful, bouncy motion: pieces drop in with a squash, hop when nudged, leap home when scored. */
export const motion: Motion = {
  place: (_ctx, el) =>
    lifted(el, () =>
      play(
        el,
        [
          // Straight down at a steady speed, so it moves from the first frame and lands with a thump...
          { transform: 'translateY(-70%) scale(0.9, 1.1)', opacity: 0, easing: 'linear' },
          // ...squashes on impact and springs up...
          { transform: 'translateY(0) scale(1.18, 0.78)', opacity: 1, offset: 0.4, easing: EASE_OUT },
          // ...then settles.
          { transform: 'translateY(-8%) scale(0.94, 1.06)', offset: 0.7, easing: EASE_IN_OUT },
          { transform: 'none' },
        ],
        { duration: 320 },
      ),
    ),

  push: async (ctx, origin) => {
    const { x, y } = ctx.center(origin);
    const size = ctx.cellSize();
    const ring = spawn(ctx, 'rounded-full border-4 border-[rgba(255,255,255,0.85)]', x, y, size);
    const puffs = [0, 1, 2, 3, 4, 5].map((i) => {
      const p = spawn(ctx, 'rounded-full bg-[rgba(255,255,255,0.8)]', x, y, size * 0.22);
      const a = (i / 6) * Math.PI * 2 + 0.4;
      return removeAfter(
        p,
        play(
          p,
          [
            { transform: 'translate(0,0) scale(0.4)', opacity: 0.9 },
            { transform: `translate(${Math.cos(a) * size * 0.8}px, ${Math.sin(a) * size * 0.8}px) scale(1)`, opacity: 0 },
          ],
          { duration: 360, easing: EASE_OUT },
        ),
      );
    });
    await Promise.all([
      removeAfter(
        ring,
        play(ring, [{ transform: 'scale(0.4)', opacity: 0.6 }, { transform: 'scale(2.6)', opacity: 0 }], {
          duration: 360,
          easing: EASE_OUT,
        }),
      ),
      ...puffs,
    ]);
  },

  slide: (_ctx, el, dx, dy) =>
    lifted(el, () =>
      play(
        el,
        [
          { transform: `translate(${dx}px, ${dy}px)` },
          { transform: `translate(${dx * 0.5}px, ${dy * 0.5}px) translateY(-14%) rotate(${dx > 0 ? -8 : 8}deg)`, offset: 0.45 },
          { transform: 'none' },
        ],
        { duration: 360, easing: EASE_OUT_BACK },
      ),
    ),

  fall: (ctx, ghost, [dr, dc]) => {
    const s = ctx.cellSize();
    return play(
      ghost,
      [
        // Shoved off the edge: moves on the same frame as the push, slowing into the top of its arc...
        { transform: 'none', opacity: 1, easing: EASE_OUT },
        { transform: `translate(${dc * s * 0.9}px, ${dr * s * 0.9 - s * 0.5}px) rotate(${dc * 25 || 20}deg)`, opacity: 1, offset: 0.35, easing: GRAVITY },
        // ...then drops away, picking up speed.
        { transform: `translate(${dc * s * 1.6}px, ${dr * s + s * 2.2}px) rotate(${dc * 120 || 90}deg) scale(0.7)`, opacity: 0 },
      ],
      { duration: 520 },
    );
  },

  score: async (_ctx, ghosts, _cells, target) => {
    // A happy hop in place, then a leaping arc home to the owner's panel.
    await Promise.all(
      ghosts.map((g, i) =>
        play(g, hopFrames('translateY(-30%) scale(1.15)'), { duration: 280, delay: i * 60 }),
      ),
    );
    await Promise.all(
      ghosts.map((g, i) => {
        const dx = target.x - (g.offsetLeft + g.offsetWidth / 2);
        const dy = target.y - (g.offsetTop + g.offsetHeight / 2);
        return play(
          g,
          [
            // A leap: quick take-off, hangs at the top, drops into the panel.
            { transform: 'none', opacity: 1, easing: EASE_OUT },
            { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 80}px) rotate(180deg) scale(0.9)`, opacity: 1, offset: 0.5, easing: GRAVITY },
            { transform: `translate(${dx}px, ${dy}px) rotate(360deg) scale(0.4)`, opacity: 0 },
          ],
          { duration: 560, delay: i * 60, fill: 'forwards' },
        );
      }),
    );
  },

  win: async (ctx, cells) => {
    const size = ctx.cellSize();
    const bounces = cells.map((c, i) => {
      const piece = ctx.cell(c).querySelector('[data-piece]');
      return piece
        ? play(piece, hopFrames('translateY(-30%) scale(1.1)'), { duration: 380, delay: i * 90, iterations: 3 })
        : Promise.resolve();
    });
    const { x, y } = ctx.center(cells[1] ?? cells[0] ?? 14);
    const confetti = Array.from({ length: 28 }, (_, i) => {
      const bit = spawn(ctx, CONFETTI[i % CONFETTI.length]!, x, y, size * 0.18);
      const a = Math.random() * Math.PI * 2;
      const d = size * (1.5 + Math.random() * 2);
      return removeAfter(
        bit,
        play(
          bit,
          [
            { transform: 'translate(0,0) rotate(0)', opacity: 1 },
            { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d - size}px) rotate(${Math.random() * 720}deg)`, opacity: 1, offset: 0.6 },
            { transform: `translate(${Math.cos(a) * d * 1.1}px, ${Math.sin(a) * d + size * 1.5}px) rotate(${Math.random() * 900}deg)`, opacity: 0 },
          ],
          { duration: 1400 + Math.random() * 400, easing: EASE_OUT },
        ),
      );
    });
    await Promise.all([...bounces, ...confetti]);
  },
};

const fadeIn = (el: Element) => play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: EASE_OUT });
const fadeOut = (el: Element) => play(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: EASE_OUT, fill: 'forwards' });

/**
 * Reduced motion: nothing travels, bounces or flies. Pieces still fade in and
 * out at the same beats, so each step of a move stays legible.
 */
export const gentleMotion: Motion = {
  place: (_ctx, el) => fadeIn(el),
  push: () => Promise.resolve(),
  slide: (_ctx, el) => fadeIn(el),
  fall: (_ctx, ghost) => fadeOut(ghost),
  score: async (_ctx, ghosts) => {
    await Promise.all(ghosts.map(fadeOut));
  },
  win: () => Promise.resolve(),
};

const reduce = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

/** The motion set for the user's current preference. */
export const currentMotion = (): Motion => (reduce?.matches ? gentleMotion : motion);
