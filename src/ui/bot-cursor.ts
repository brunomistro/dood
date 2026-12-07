import { SIZE } from '../engine';
import type { GameController } from './controller';
import type { CursorSpec } from './theme';

const WANDER_EVERY_MS = 700;

/**
 * A pointer that stands in for the bot's hand: it appears while the bot is
 * "thinking", wobbles and wanders over the board, then glides to the chosen
 * cell and taps it just before the move lands.
 */
export function createBotCursor(
  boardEl: HTMLElement,
  cells: readonly HTMLElement[],
  game: GameController,
  spec: CursorSpec,
) {
  const TIP_X = spec.tipX;
  const TIP_Y = spec.tipY;
  const el = document.createElement('div');
  el.className =
    'group pointer-events-none absolute top-0 left-0 z-[6] opacity-0 [transition:transform_600ms_var(--ease-in-out),opacity_200ms_var(--ease-out)] data-visible:opacity-100 motion-reduce:[transition:opacity_0.25s]';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = spec.svg;
  boardEl.append(el);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false;
  let hiddenAt = 0;
  let current = -1;
  let wanderTimer: number | undefined;

  function place(x: number, y: number, animate = true): void {
    if (!animate) el.style.transition = 'none';
    el.style.transform = `translate(${x - TIP_X}px, ${y - TIP_Y}px)`;
    if (!animate) {
      void el.offsetWidth; // apply the jump before re-enabling transitions
      el.style.transition = '';
    }
  }

  function moveToCell(index: number, jitter: boolean): void {
    const cell = cells[index]!;
    const spread = jitter ? cell.offsetWidth * 0.25 : 0;
    const x = cell.offsetLeft + cell.offsetWidth / 2 + (Math.random() * 2 - 1) * spread;
    const y = cell.offsetTop + cell.offsetHeight / 2 + (Math.random() * 2 - 1) * spread;
    place(x, y, !reducedMotion.matches);
    current = index;
  }

  /** Enter from the bot's side of the board. */
  function enter(): void {
    const x = game.botPlayer === 1 ? boardEl.clientWidth - 30 : 8;
    place(x, boardEl.clientHeight / 2, false);
    current = -1;
  }

  /** Hover around nearby cells, like someone weighing up their options. */
  function wander(): void {
    const options: number[] = [];
    for (let i = 0; i < cells.length; i++) {
      if (i === current) continue;
      const near =
        current < 0 ||
        Math.max(
          Math.abs(Math.floor(i / SIZE) - Math.floor(current / SIZE)),
          Math.abs((i % SIZE) - (current % SIZE)),
        ) <= 2;
      if (near) options.push(i);
    }
    moveToCell(options[Math.floor(Math.random() * options.length)]!, true);
  }

  function stopWandering(): void {
    window.clearInterval(wanderTimer);
    wanderTimer = undefined;
  }

  function update(): void {
    el.dataset.player = String(game.botPlayer);

    if (!game.thinking) {
      if (visible) {
        visible = false;
        hiddenAt = performance.now();
        stopWandering();
        delete el.dataset.visible;
        delete el.dataset.tapping;
      }
      return;
    }

    if (!visible) {
      visible = true;
      // A follow-up choice in the same turn continues from where the cursor is.
      if (performance.now() - hiddenAt > 400) enter();
      el.dataset.visible = '';
      if (!reducedMotion.matches) {
        wander();
        wanderTimer = window.setInterval(wander, WANDER_EVERY_MS);
      }
    }

    if (game.botTarget !== null && el.dataset.tapping === undefined) {
      stopWandering();
      moveToCell(game.botTarget, false);
      el.dataset.tapping = '';
    }
  }

  function dispose(): void {
    stopWandering();
    el.remove();
  }

  return { update, dispose };
}
