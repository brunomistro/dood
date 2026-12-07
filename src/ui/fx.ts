/** Geometry for board effects; all coordinates are relative to the board element. */
export interface FxContext {
  board: HTMLElement;
  /** Overlay inside the board for ghosts, rings and confetti. Pointer-events: none. */
  fx: HTMLElement;
  cell(index: number): HTMLElement;
  center(index: number): { x: number; y: number };
  cellSize(): number;
}

/** Run a Web Animation and resolve when it finishes (rejects if cancelled). */
export function play(el: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions): Promise<void> {
  return el.animate(keyframes, { fill: 'none', ...options }).finished.then(() => undefined);
}

/** Create an absolutely positioned element in the fx layer, centred on a board point. */
export function spawn(ctx: FxContext, className: string, x: number, y: number, size: number): HTMLElement {
  const el = document.createElement('div');
  el.className = `absolute grid place-items-center ${className}`;
  el.style.left = `${x - size / 2}px`;
  el.style.top = `${y - size / 2}px`;
  el.style.width = `${size}px`;
  el.style.height = `${size}px`;
  ctx.fx.append(el);
  return el;
}

/** Lift an element above neighbouring cells while it animates. */
export async function lifted<T>(el: HTMLElement, run: () => Promise<T>): Promise<T> {
  el.style.zIndex = '5';
  try {
    return await run();
  } finally {
    el.style.zIndex = '';
  }
}

export const removeAfter = (el: HTMLElement, p: Promise<void>) => p.finally(() => el.remove());
