import {
  CELLS,
  SIZE,
  coordName,
  type Action,
  type Cell,
  type GameEvent,
  type GameState,
  type Kind,
  type Line,
  type Player,
} from '../engine';
import { Animator } from './animator';
import { createBotCursor } from './bot-cursor';
import type { GameController, Mode, Snapshot } from './controller';
import type { FxContext } from './fx';
import { BONE_SVG, PAW_CURSOR, PLAYER_NAMES, pieceElement } from './theme';

const MODES: [Mode, string][] = [
  ['local', 'a friend'],
  ['easy', 'bot · easy'],
  ['normal', 'bot · normal'],
  ['hard', 'bot · hard'],
];

const TABLETOP_KEY = 'dood.tabletop';
const name = (p: Player) => PLAYER_NAMES[p];

/** The raised pill shared by every text button and the mode select. */
const PILL =
  'cursor-pointer rounded-full border-2 border-line bg-card p-[6px_14px] font-bold shadow-[0_3px_0_var(--color-line)]';
const PRESS = 'active:[transform:translateY(3px)] active:shadow-[0_0_0_var(--color-line)]';
const PRESS_TRANSITION = '[transition:transform_120ms_var(--ease-out),box-shadow_120ms_var(--ease-out)]';

const NAV_CONTROL = `${PILL} ${PRESS_TRANSITION} max-phone:p-[6px_10px]`;
const MODE_SELECT = `${NAV_CONTROL} *:bg-card *:px-0.5 *:pb-px`;
const NAV_BUTTON = `${NAV_CONTROL} ${PRESS} disabled:cursor-default disabled:opacity-45`;
const MENU_BUTTON = `${PILL} ${PRESS_TRANSITION} ${PRESS} size-10 p-0! text-[1.1rem] disabled:cursor-default disabled:opacity-45`;
/*
 * Line options arrive with a short stagger so the new decision reads as new. The entrance
 * moves `translate` and the press moves `transform`, so the stagger never delays a press.
 */
const CHOICE_BUTTON = `${PILL} ${PRESS} [transition:opacity_200ms_var(--ease-out)_calc(var(--i,0)*50ms),translate_200ms_var(--ease-out)_calc(var(--i,0)*50ms),transform_120ms_var(--ease-out),box-shadow_120ms_var(--ease-out)] starting:opacity-0 motion-safe:starting:[translate:0_6px] tabletop:p-[4px_10px] tabletop:text-[0.85rem]`;

/*
 * One player's ledger row. In tabletop mode the two sit at opposite ends of the screen.
 * The panel and its buttons can be set in vertical writing mode, so their padding uses the
 * physical `p-[...]` shorthand: `px-*`/`py-*` are logical and would turn with the text.
 */
const SIDE =
  "group/side grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3.5 gap-y-1.5 rounded-[18px] border-[3px] border-line bg-card p-[10px_14px] [grid-template-areas:'who_picks_bones'_'choices_choices_choices'] [transition:border-color_200ms_ease] data-active:border-hi " +
  "max-phone:grid-cols-[minmax(0,1fr)_auto] max-phone:[grid-template-areas:'who_who'_'picks_bones'_'choices_choices'] " +
  "tabletop:grid-cols-[minmax(0,1fr)_auto] tabletop:[grid-template-areas:'who_who'_'picks_bones'_'choices_choices'] tabletop-side:max-h-full tabletop-side:[writing-mode:vertical-rl]";
/* The far player reads their panel upside down from our side, i.e. right way up from theirs. */
const SIDE_1 = `${SIDE} [grid-area:side1] [--swatch:#6b4430] tabletop:rotate-180 tabletop-side:rotate-none`;
const SIDE_0 = `${SIDE} [grid-area:side0] [--swatch:#f2c46d] tabletop-side:rotate-180`;

const CELL =
  "relative grid aspect-square place-items-center rounded-[10px] shadow-[inset_0_-4px_0_rgba(0,0,0,0.08)] max-phone:rounded-lg " +
  "data-clickable:cursor-pointer data-clickable:hover:bg-[color-mix(in_srgb,var(--color-grass)_70%,#fff)] " +
  "data-last-placed:after:absolute data-last-placed:after:inset-[12%] data-last-placed:after:-z-1 data-last-placed:after:rounded-full data-last-placed:after:bg-[rgba(0,0,0,0.12)] data-last-placed:after:content-[''] " +
  'data-option:shadow-[inset_0_0_0_4px_var(--color-hi)] data-hover-line:bg-hi! data-win:bg-hi!';

/** A bone just earned pops in as the scored pieces land in the panel. */
const BONE = 'group motion-safe:data-new:animate-bone-pop motion-reduce:data-new:animate-fade';

const PICK =
  'flex cursor-pointer items-center gap-1 rounded-2xl border-2 border-dashed border-line p-[4px_10px_4px_4px] [transition:transform_120ms_var(--ease-out)] enabled:active:[transform:scale(0.96)] disabled:cursor-default disabled:opacity-40 ' +
  'aria-pressed:border-solid aria-pressed:border-hi aria-pressed:bg-[color-mix(in_srgb,var(--color-hi)_25%,transparent)] ' +
  '[&_[data-piece]]:shrink-0 [&_[data-piece=dog]]:size-[38px] [&_[data-piece=pup]]:m-[5px] [&_[data-piece=pup]]:size-7';

/* The figure's coordinate gutters are in rem so they grow with the text when zoomed. */
const COORDS = 'grid gap-1 text-[0.85rem] font-extrabold text-muted max-phone:gap-[3px] max-phone:text-[0.75rem] tabletop:hidden';

const TEMPLATE = `
  <div class="mx-auto max-w-[1100px] px-4 pt-3.5 pb-12 max-phone:pt-2.5 max-phone:pb-10 tabletop:flex tabletop:h-dvh tabletop:max-w-none tabletop:flex-col tabletop:px-3 tabletop:py-2">
    <header class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b-[3px] border-dashed border-line pb-2.5 tabletop:hidden">
      <h1 class="-rotate-3 text-[2rem] font-black tracking-[-0.02em] text-accent max-phone:text-[1.7rem]">dood<span class="text-p0">!</span></h1>
      <nav class="flex flex-wrap items-center gap-1.5" aria-label="Game">
        <label class="flex items-center gap-1.5 font-bold text-muted">vs <select class="${MODE_SELECT}" data-slot="mode"></select></label>
        <button type="button" class="${NAV_BUTTON}" data-slot="new-game">New game</button>
        <button type="button" class="${NAV_BUTTON}" data-slot="undo">Undo</button>
        <button type="button" class="${NAV_BUTTON} aria-pressed:border-hi" data-slot="tabletop" aria-pressed="false"
          title="Lay the screen flat between two players">Tabletop</button>
      </nav>
    </header>
    <main class="mt-[18px] grid grid-cols-[minmax(0,1fr)_280px] gap-10 max-wide:grid-cols-[1fr] max-wide:gap-5 tabletop:m-0 tabletop:block tabletop:min-h-0 tabletop:flex-1">
      <div class="grid max-w-[600px] content-start gap-2.5 [grid-template-areas:'head'_'choices'_'figure'_'side0'_'side1'] wide:min-h-[calc(100dvh-150px)] wide:grid-rows-[auto_auto_minmax(340px,1fr)_auto_auto] wide:content-stretch max-wide:max-w-none tabletop:mx-auto tabletop:h-full tabletop:max-w-[760px] tabletop:grid-rows-[auto_minmax(0,1fr)_auto_auto] tabletop:gap-2 tabletop:[grid-template-areas:'side1'_'figure'_'menu'_'side0'] tabletop-side:max-w-none tabletop-side:grid-cols-[auto_minmax(0,1fr)_auto_auto] tabletop-side:grid-rows-[100%] tabletop-side:items-center tabletop-side:[grid-template-areas:'side1_figure_menu_side0']">
        <h2 class="max-w-[26ch] text-[clamp(1.35rem,3.4vw,2.1rem)] leading-[1.15] font-extrabold text-balance [grid-area:head] tabletop:hidden" data-slot="status" role="status" aria-live="polite"></h2>
        <div class="flex flex-wrap gap-2 [grid-area:choices] empty:hidden tabletop:hidden" data-slot="choices"></div>
        <section class="${SIDE_1}" data-slot="side-1"></section>
        <div class="min-h-0 min-w-0 [grid-area:figure] wide:[container-type:size] tabletop:grid tabletop:place-items-center tabletop:self-stretch tabletop:justify-self-stretch tabletop:[container-type:size]">
          <div class="mt-1.5 grid w-full grid-cols-[var(--gutter-x)_minmax(0,1fr)] grid-rows-[var(--gutter-y)_auto] [--gutter-x:1.25rem] [--gutter-y:1.4rem] wide:w-[calc(min(100cqw-var(--gutter-x),100cqh-var(--gutter-y)-14px)+var(--gutter-x))] max-phone:[--gutter-x:0.9rem] max-phone:[--gutter-y:1.15rem] tabletop:m-0 tabletop:block tabletop:w-[min(100cqw,calc(100cqh-8px))]">
            <div class="${COORDS} col-start-2 grid-cols-6 px-[18px] text-center max-phone:px-3" aria-hidden="true">${'ABCDEF'.split('').map((c) => `<span>${c}</span>`).join('')}</div>
            <div class="${COORDS} row-start-2 grid-rows-6 items-center py-[18px] max-phone:py-3" aria-hidden="true">${[1, 2, 3, 4, 5, 6].map((r) => `<span>${r}</span>`).join('')}</div>
            <div class="col-start-2 row-start-2 rounded-3xl p-3 shadow-[inset_0_0_0_4px_var(--color-fence-dark),0_8px_0_var(--color-fence-dark)] [background:repeating-linear-gradient(90deg,var(--color-fence)_0_14px,var(--color-fence-dark)_14px_16px)] max-phone:rounded-[18px] max-phone:p-2">
              <div class="relative grid aspect-square w-full grid-cols-6 gap-1 rounded-[14px] bg-grass-dark p-1.5 max-phone:gap-[3px] max-phone:rounded-xl max-phone:p-1" data-slot="board"></div>
            </div>
          </div>
        </div>
        <div class="hidden justify-center gap-3.5 [grid-area:menu] tabletop:flex tabletop-side:flex-col" aria-label="Tabletop controls">
          <button type="button" class="${MENU_BUTTON}" data-slot="tt-undo" aria-label="Undo">↶</button>
          <button type="button" class="${MENU_BUTTON}" data-slot="tt-new" aria-label="New game">⟳</button>
          <button type="button" class="${MENU_BUTTON}" data-slot="tt-exit" aria-label="Leave tabletop mode">✕</button>
        </div>
        <section class="${SIDE_0}" data-slot="side-0"></section>
      </div>
      <aside class="border-l-[3px] border-dashed border-line pl-5 max-wide:border-t-[3px] max-wide:border-l-0 max-wide:pt-2 max-wide:pl-0 tabletop:hidden">
        <details data-slot="sheet">
          <summary class="cursor-pointer pt-1 pb-2 text-[1.05rem] font-black">Scoresheet</summary>
          <ol class="max-h-[72vh] list-decimal overflow-auto pl-[1.7em] text-[0.92rem] empty:before:-ml-[1.7em] empty:before:block empty:before:text-muted empty:before:content-['No_moves_yet.'] max-wide:max-h-[40vh]" data-slot="log"></ol>
        </details>
      </aside>
    </main>
  </div>`;

/**
 * Mounts the game UI: an editorial layout (headline, labelled board, a ledger
 * of both players, a scoresheet) dressed in the backyard theme. On phones a
 * tabletop mode lays the players out at opposite ends of the screen.
 */
export function mountView(root: HTMLElement, game: GameController): void {
  root.innerHTML = TEMPLATE;

  const slot = <T extends HTMLElement = HTMLElement>(id: string): T => root.querySelector<T>(`[data-slot="${id}"]`)!;
  const boardEl = slot('board');
  const statusEl = slot('status');
  const choicesEl = slot('choices');
  const sides = [slot('side-0'), slot('side-1')] as const;
  const logEl = slot('log');
  const sheetEl = slot<HTMLDetailsElement>('sheet');
  const modeEl = slot<HTMLSelectElement>('mode');
  const undoEl = slot<HTMLButtonElement>('undo');
  const tabletopEl = slot<HTMLButtonElement>('tabletop');

  for (const [value, label] of MODES) modeEl.add(new Option(label, value, false, value === game.mode));
  const newGame = () => game.newGame(modeEl.value as Mode);
  modeEl.addEventListener('change', newGame);
  slot('new-game').addEventListener('click', newGame);
  slot('tt-new').addEventListener('click', newGame);
  undoEl.addEventListener('click', () => game.undo());
  slot('tt-undo').addEventListener('click', () => game.undo());
  tabletopEl.addEventListener('click', () => setTabletop(!tabletop));
  slot('tt-exit').addEventListener('click', () => setTabletop(false));
  sheetEl.open = window.matchMedia('(min-width: 900px)').matches;

  // Board: 36 cells plus an effects layer.
  boardEl.setAttribute('role', 'grid');
  boardEl.setAttribute('aria-label', 'Game board');
  const cells: HTMLButtonElement[] = [];
  for (let i = 0; i < CELLS; i++) {
    const cell = document.createElement('button');
    cell.type = 'button';
    const shade = (Math.floor(i / SIZE) + (i % SIZE)) % 2 ? 'bg-grass-2' : 'bg-grass';
    cell.className = `${CELL} ${shade}`;
    cell.addEventListener('click', () => onCellClick(i));
    cell.addEventListener('mouseenter', () => onCellHover(i));
    cell.addEventListener('mouseleave', () => setHover(null));
    boardEl.append(cell);
    cells.push(cell);
  }
  const fx = document.createElement('div');
  fx.className = 'pointer-events-none absolute inset-0 z-[4]';
  fx.setAttribute('aria-hidden', 'true');
  boardEl.append(fx);

  const ctx: FxContext = {
    board: boardEl,
    fx,
    cell: (i) => cells[i]!,
    center: (i) => {
      const c = cells[i]!;
      return { x: c.offsetLeft + c.offsetWidth / 2, y: c.offsetTop + c.offsetHeight / 2 };
    },
    cellSize: () => cells[0]!.offsetWidth,
  };

  const animator = new Animator(ctx, {
    renderBoard: drawPieces,
    panelCenter: (p) => {
      const b = boardEl.getBoundingClientRect();
      const s = sides[p].getBoundingClientRect();
      return { x: s.left + s.width / 2 - b.left, y: s.top + s.height / 2 - b.top };
    },
  });
  const cursor = createBotCursor(boardEl, cells, game, PAW_CURSOR);

  const selectedKind: Record<Player, Kind> = { 0: 'pup', 1: 'pup' };
  /** Bone rows live outside the re-rendered panel markup so an earned bone's pop isn't cut short. */
  const bones: Record<Player, HTMLElement> = { 0: makeBones(), 1: makeBones() };
  const lastOwned: Record<Player, number> = { 0: -1, 1: -1 };

  function makeBones(): HTMLElement {
    const row = document.createElement('div');
    row.className = 'flex gap-0.5 [grid-area:bones] max-tiny:grid max-tiny:grid-cols-[repeat(4,auto)] max-tiny:gap-[3px]';
    row.setAttribute('role', 'img');
    row.innerHTML = Array.from({ length: 8 }, () => `<span class="${BONE}">${BONE_SVG}</span>`).join('');
    row.addEventListener('animationend', (e) => delete (e.target as HTMLElement).dataset.new);
    return row;
  }

  function updateBones(p: Player, owned: number): void {
    const row = bones[p];
    // Pop only on a real gain: not the first render, an undo or a new game.
    const gainedFrom = lastOwned[p] >= 0 && owned > lastOwned[p] ? lastOwned[p] : owned;
    lastOwned[p] = owned;
    row.setAttribute('aria-label', `${owned} of 8 dogs`);
    ([...row.children] as HTMLElement[]).forEach((bone, i) => {
      bone.toggleAttribute('data-on', i < owned);
      if (i >= gainedFrom && i < owned) bone.dataset.new = '';
      else if (i >= owned) delete bone.dataset.new;
    });
  }
  let hoveredLine: Line | null = null;

  // ---- Tabletop mode: phone flat on the table, one player at each end.
  let tabletop = readTabletopPref();
  let wakeLock: WakeLockSentinel | null = null;

  function setTabletop(on: boolean): void {
    tabletop = on;
    try {
      localStorage.setItem(TABLETOP_KEY, on ? '1' : '0');
    } catch {
      // Storage unavailable (private mode etc.): the mode just won't be remembered.
    }
    void keepAwake(on);
    renderAll();
  }

  /** A phone lying on a table shouldn't dim mid-game. */
  async function keepAwake(on: boolean): Promise<void> {
    try {
      if (on && !wakeLock && navigator.wakeLock) wakeLock = await navigator.wakeLock.request('screen');
      if (!on && wakeLock) {
        await wakeLock.release();
        wakeLock = null;
      }
    } catch {
      wakeLock = null;
    }
  }
  document.addEventListener('visibilitychange', () => {
    // The browser drops the lock when the tab is hidden; take it again on return.
    if (document.visibilityState === 'visible' && tabletop) {
      wakeLock = null;
      void keepAwake(true);
    }
  });
  if (tabletop) void keepAwake(true);

  // ---- Animation queue: the UI shows `shown`, which trails the real history while animating.
  let shown: Snapshot = game.history[game.history.length - 1]!;
  let queuedHistory: Snapshot[] = game.history.slice();
  let pending = 0;
  /** Bumped on undo/new game so stale queued animations don't touch the counters. */
  let queueGen = 0;
  let chain: Promise<void> = Promise.resolve();

  function sync(): void {
    const h = game.history;
    const extendsQueue = h.length > queuedHistory.length && queuedHistory.every((snap, i) => h[i] === snap);
    if (extendsQueue) {
      for (let i = queuedHistory.length; i < h.length; i++) {
        const before = h[i - 1]!;
        const after = h[i]!;
        const gen = queueGen;
        pending++;
        chain = chain
          .then(() => {
            if (gen !== queueGen) return;
            clearDecor();
            return animator.play(before.state.board, after.events);
          })
          .finally(() => {
            if (gen !== queueGen) return;
            pending--;
            shown = after;
            renderAll();
          })
          .catch((err) => console.error(err));
      }
      queuedHistory = h.slice();
      renderAll();
      return;
    }
    if (!sameHistory(h, queuedHistory)) {
      // Undo / new game: jump straight to the latest state.
      animator.cancel();
      queueGen++;
      chain = Promise.resolve();
      pending = 0;
      queuedHistory = h.slice();
      shown = h[h.length - 1]!;
    }
    renderAll();
  }

  const animating = () => pending > 0;

  function humanCanAct(): boolean {
    return !animating() && !game.thinking && !game.isBotTurn() && game.state.phase.type !== 'over';
  }

  function onCellClick(index: number): void {
    if (!humanCanAct()) return;
    const s = game.state;
    const phase = s.phase;
    let action: Action | null = null;
    if (phase.type === 'place') {
      if (s.board[index] !== null) return;
      action = { type: 'place', kind: effectiveKind(s, s.current), index };
    } else if (phase.type === 'chooseLine') {
      const matches = phase.options.flatMap((line, option) => (line.includes(index) ? [option] : []));
      if (matches.length === 1) action = { type: 'chooseLine', option: matches[0]! };
    } else if (phase.type === 'chooseRetire') {
      if (phase.options.includes(index)) action = { type: 'retire', index };
    }
    if (action) {
      setHover(null);
      game.play(action);
    }
  }

  function onCellHover(index: number): void {
    const phase = game.state.phase;
    if (!humanCanAct() || phase.type !== 'chooseLine') return;
    const matches = phase.options.filter((line) => line.includes(index));
    setHover(matches.length === 1 ? matches[0]! : null);
  }

  /** The selected kind, falling back to whichever kind the player still has. */
  function effectiveKind(s: GameState, p: Player): Kind {
    const want = selectedKind[p];
    if (s.supply[p][want] > 0) return want;
    return want === 'pup' ? 'dog' : 'pup';
  }

  function drawPieces(board: readonly Cell[]): void {
    cells.forEach((cell, i) => {
      const piece = board[i] ?? null;
      cell.replaceChildren(...(piece ? [pieceElement(piece)] : []));
      cell.setAttribute('aria-label', `${coordName(i)}: ${piece ? `${name(piece.owner)} ${piece.kind}` : 'empty'}`);
    });
  }

  function clearDecor(): void {
    for (const cell of cells) {
      for (const state of ['data-last-placed', 'data-win', 'data-option', 'data-hover-line', 'data-clickable']) {
        cell.removeAttribute(state);
      }
    }
  }

  function renderAll(): void {
    const s = shown.state;
    const phase = s.phase;
    root.classList.toggle('tabletop', tabletop);
    root.classList.toggle('is-animating', animating());
    root.dataset.current = String(s.current);
    tabletopEl.setAttribute('aria-pressed', String(tabletop));
    undoEl.disabled = !game.canUndo();
    slot<HTMLButtonElement>('tt-undo').disabled = !game.canUndo();
    if (modeEl.value !== game.mode) modeEl.value = game.mode;

    if (!animating()) {
      drawPieces(s.board);
      const placed = shown.events.find((e) => e.type === 'placed');
      const winCells: readonly number[] =
        phase.type !== 'over'
          ? []
          : (phase.line ?? s.board.flatMap((c, i) => (c?.owner === phase.winner ? [i] : [])));
      const optionCells = new Set<number>(
        phase.type === 'chooseLine' ? phase.options.flat() : phase.type === 'chooseRetire' ? phase.options : [],
      );
      const canAct = humanCanAct();
      cells.forEach((cell, i) => {
        cell.toggleAttribute('data-last-placed', placed?.type === 'placed' && placed.index === i);
        cell.toggleAttribute('data-win', winCells.includes(i));
        cell.toggleAttribute('data-option', optionCells.has(i));
        cell.toggleAttribute('data-hover-line', !!hoveredLine?.includes(i));
        cell.toggleAttribute('data-clickable', canAct && ((phase.type === 'place' && !s.board[i]) || optionCells.has(i)));
      });
    }

    for (const p of [0, 1] as const) renderSide(s, p);
    statusEl.textContent = statusText(s);
    renderChoices(s);
    renderLog();
    cursor.update();
  }

  function renderSide(s: GameState, p: Player): void {
    const isTurn = s.current === p && s.phase.type !== 'over';
    const isBot = game.mode !== 'local' && game.botPlayer === p;
    const thinking = isBot && game.thinking && game.state.current === p;
    const canPick = isTurn && !isBot && s.phase.type === 'place' && humanCanAct();
    let dogsOnBoard = 0;
    for (const c of s.board) if (c?.owner === p && c.kind === 'dog') dogsOnBoard++;
    const owned = s.supply[p].dog + dogsOnBoard;

    const el = sides[p];
    el.toggleAttribute('data-active', isTurn);
    // While choosing a line the pick buttons are moot, so they hide to give their room to the board.
    el.innerHTML = `
      <div class="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 [grid-area:who] before:size-3 before:self-center before:rounded-full before:bg-(--swatch) before:content-['']">
        <span class="text-[1.15rem] font-black">${name(p)}</span>${isBot ? '<small class="font-bold text-muted [font-size:smaller]">bot</small>' : ''}
        <span class="text-[0.95rem] font-extrabold text-accent empty:hidden tabletop:text-[1.05rem]">${sideStatus(s, p, isTurn, thinking)}</span>
      </div>
      <div class="flex gap-2 [grid-area:picks] group-has-[[data-slot=side-choices]:not(:empty)]/side:hidden" data-slot="side-picks"></div>
      <div data-slot="side-bones"></div>
      <div class="flex flex-wrap gap-2 [grid-area:choices] empty:hidden tabletop:gap-1.5" data-slot="side-choices"></div>`;

    el.querySelector('[data-slot="side-bones"]')!.replaceWith(bones[p]);
    updateBones(p, owned);

    const picks = el.querySelector('[data-slot="side-picks"]')!;
    const kind = effectiveKind(s, p);
    for (const k of ['pup', 'dog'] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = PICK;
      b.disabled = !canPick || s.supply[p][k] === 0;
      b.setAttribute('aria-pressed', String(canPick && kind === k));
      b.setAttribute('aria-label', `Place a ${k}: ${s.supply[p][k]} left`);
      b.append(pieceElement({ owner: p, kind: k }));
      const count = document.createElement('b');
      count.textContent = `×${s.supply[p][k]}`;
      b.append(count);
      b.addEventListener('click', () => {
        selectedKind[p] = k;
        renderAll();
      });
      picks.append(b);
    }
  }

  function sideStatus(s: GameState, p: Player, isTurn: boolean, thinking: boolean): string {
    if (s.phase.type === 'over') return s.phase.winner === p ? 'wins!' : '';
    if (thinking) return 'sniffing around…';
    if (!isTurn) return tabletop ? `${name(s.current)}'s go` : '';
    if (!tabletop) return 'your go!';
    switch (s.phase.type) {
      case 'place':
        return 'your go: tap a square';
      case 'chooseLine':
        return 'pick which three grow up';
      case 'chooseRetire':
        return 'all out! tap one to bring home';
    }
  }

  function renderChoices(s: GameState): void {
    choicesEl.replaceChildren();
    if (s.phase.type !== 'chooseLine' || !humanCanAct()) return;
    // In tabletop mode the options appear in the chooser's own panel, facing them.
    const target = tabletop ? sides[s.current].querySelector<HTMLElement>('[data-slot="side-choices"]')! : choicesEl;
    s.phase.options.forEach((line, option) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = CHOICE_BUTTON;
      b.textContent = line.map(coordName).join('–');
      b.style.setProperty('--i', String(option));
      b.addEventListener('mouseenter', () => setHover(line));
      b.addEventListener('focus', () => setHover(line));
      b.addEventListener('mouseleave', () => setHover(null));
      b.addEventListener('blur', () => setHover(null));
      b.addEventListener('click', () => {
        setHover(null);
        game.play({ type: 'chooseLine', option });
      });
      target.append(b);
    });
  }

  /** Numbered moves: a top-level line starts a move, indented lines annotate it. */
  function renderLog(): void {
    const lines = game.history.slice(0, game.history.indexOf(shown) + 1).flatMap((h) => describeEvents(h.events, name));
    const moves: { head: string; notes: string[] }[] = [];
    for (const line of lines) {
      if (line.startsWith('  ') && moves.length) moves[moves.length - 1]!.notes.push(line.trim());
      else moves.push({ head: line, notes: [] });
    }
    logEl.replaceChildren(
      ...moves.map((m) => {
        const li = document.createElement('li');
        li.className = 'mb-[7px]';
        li.textContent = m.head;
        if (m.notes.length) {
          const small = document.createElement('small');
          small.className = 'block text-muted [font-size:smaller]';
          small.textContent = m.notes.join(' ');
          li.append(small);
        }
        return li;
      }),
    );
    // Keep the newest move in view without scrolling the page itself.
    logEl.scrollTop = logEl.scrollHeight;
  }

  function setHover(line: Line | null): void {
    hoveredLine = line;
    cells.forEach((cell, i) => cell.toggleAttribute('data-hover-line', !!line?.includes(i)));
  }

  game.onChange(sync);
  renderAll();
}

function readTabletopPref(): boolean {
  try {
    return localStorage.getItem(TABLETOP_KEY) === '1';
  } catch {
    return false;
  }
}

function sameHistory(a: readonly Snapshot[], b: readonly Snapshot[]): boolean {
  return a.length === b.length && a.every((s, i) => s === b[i]);
}

function statusText(s: GameState): string {
  const who = name(s.current);
  switch (s.phase.type) {
    case 'place':
      return `${who} to play: place a pup or a dog.`;
    case 'chooseLine':
      return `${who} lined up more than three: choose which three grow up.`;
    case 'chooseRetire':
      return `All of ${who}'s pieces are out: pick one to bring home.`;
    case 'over': {
      const how = s.phase.reason === 'dogLine' ? 'three dogs in a row' : 'all 8 dogs on the board';
      return `${name(s.phase.winner)} wins with ${how}!`;
    }
  }
}

export function describeEvents(events: readonly GameEvent[], name: (p: Player) => string): string[] {
  const out: string[] = [];
  for (const e of events) {
    switch (e.type) {
      case 'placed':
        out.push(`${name(e.piece.owner)} placed a ${e.piece.kind} on ${coordName(e.index)}.`);
        break;
      case 'nudged':
        out.push(`  ${name(e.piece.owner)}'s ${e.piece.kind} was nudged ${coordName(e.from)} → ${coordName(e.to)}.`);
        break;
      case 'fellOff':
        out.push(`  ${name(e.piece.owner)}'s ${e.piece.kind} was nudged off the board from ${coordName(e.from)}.`);
        break;
      case 'scored':
        out.push(`  ${name(e.player)} lined up ${e.line.map(coordName).join('–')}: they come back as dogs.`);
        break;
      case 'retired':
        out.push(`  ${name(e.piece.owner)} brought home the ${e.piece.kind} on ${coordName(e.index)}.`);
        break;
      case 'won':
        out.push(`${name(e.winner)} wins!`);
        break;
      case 'turnPassed':
        break;
    }
  }
  return out;
}
