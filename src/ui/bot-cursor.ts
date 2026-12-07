import { SIZE } from '../engine';
import type { GameController } from './controller';

/** Where the arrow's tip sits inside the 34px icon, so the tip lands on the target point. */
const TIP_X = 4;
const TIP_Y = 3;
const WANDER_EVERY_MS = 700;

/**
 * A pointer that stands in for the bot's hand: it appears while the bot is
 * "thinking", wobbles and wanders over the board, then glides to the chosen
 * cell and taps it just before the move lands.
 */
export function createBotCursor(boardEl: HTMLElement, cells: readonly HTMLElement[], game: GameController) {
  const el = document.createElement('div');
  el.className = 'bot-cursor';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `
    <svg class="bot-cursor-icon" viewBox="0 0 24 24" width="34" height="34">
      <path d="M3 2 L3 19 L7.5 14.8 L10.6 21.5 L13.6 20.1 L10.6 13.6 L16.8 13.6 Z" />
    </svg>`;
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
        el.classList.remove('visible', 'tapping');
      }
      return;
    }

    if (!visible) {
      visible = true;
      // A follow-up choice in the same turn continues from where the cursor is.
      if (performance.now() - hiddenAt > 400) enter();
      el.classList.add('visible');
      if (!reducedMotion.matches) {
        wander();
        wanderTimer = window.setInterval(wander, WANDER_EVERY_MS);
      }
    }

    if (game.botTarget !== null && !el.classList.contains('tapping')) {
      stopWandering();
      moveToCell(game.botTarget, false);
      el.classList.add('tapping');
    }
  }

  return { update };
}
