import {
  CELLS,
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

const TEMPLATE = `
  <div class="shell">
    <header class="mast">
      <h1 class="logo">dood<span>!</span></h1>
      <nav class="nav" aria-label="Game">
        <label class="nav-mode">vs <select data-slot="mode"></select></label>
        <button type="button" data-slot="new-game">New game</button>
        <button type="button" data-slot="undo">Undo</button>
        <button type="button" class="tabletop-toggle" data-slot="tabletop" aria-pressed="false"
          title="Lay the screen flat between two players">Tabletop</button>
      </nav>
    </header>
    <main class="main">
      <div class="play">
        <h2 class="headline" data-slot="status" role="status" aria-live="polite"></h2>
        <div class="choices" data-slot="choices"></div>
        <section class="side" data-slot="side-1"></section>
        <div class="figure-slot">
          <div class="figure">
            <div class="cols" aria-hidden="true">${'ABCDEF'.split('').map((c) => `<span>${c}</span>`).join('')}</div>
            <div class="rows" aria-hidden="true">${[1, 2, 3, 4, 5, 6].map((r) => `<span>${r}</span>`).join('')}</div>
            <div class="fence"><div class="board" data-slot="board"></div></div>
          </div>
        </div>
        <div class="table-menu" aria-label="Tabletop controls">
          <button type="button" data-slot="tt-undo" aria-label="Undo">↶</button>
          <button type="button" data-slot="tt-new" aria-label="New game">⟳</button>
          <button type="button" data-slot="tt-exit" aria-label="Leave tabletop mode">✕</button>
        </div>
        <section class="side" data-slot="side-0"></section>
      </div>
      <aside class="sheet">
        <details data-slot="sheet">
          <summary>Scoresheet</summary>
          <ol data-slot="log"></ol>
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
    cell.className = 'cell';
    cell.addEventListener('click', () => onCellClick(i));
    cell.addEventListener('mouseenter', () => onCellHover(i));
    cell.addEventListener('mouseleave', () => setHover(null));
    boardEl.append(cell);
    cells.push(cell);
  }
  const fx = document.createElement('div');
  fx.className = 'fx';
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
    row.className = 'side-bones';
    row.setAttribute('role', 'img');
    row.innerHTML = Array.from({ length: 8 }, () => `<span>${BONE_SVG}</span>`).join('');
    row.addEventListener('animationend', (e) => (e.target as Element).classList.remove('new'));
    return row;
  }

  function updateBones(p: Player, owned: number): void {
    const row = bones[p];
    // Pop only on a real gain: not the first render, an undo or a new game.
    const gainedFrom = lastOwned[p] >= 0 && owned > lastOwned[p] ? lastOwned[p] : owned;
    lastOwned[p] = owned;
    row.setAttribute('aria-label', `${owned} of 8 dogs`);
    [...row.children].forEach((bone, i) => {
      bone.classList.toggle('on', i < owned);
      if (i >= gainedFrom && i < owned) bone.classList.add('new');
      else if (i >= owned) bone.classList.remove('new');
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
    for (const cell of cells) cell.classList.remove('last-placed', 'win', 'option', 'hover-line', 'clickable');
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
        cell.classList.toggle('last-placed', placed?.type === 'placed' && placed.index === i);
        cell.classList.toggle('win', winCells.includes(i));
        cell.classList.toggle('option', optionCells.has(i));
        cell.classList.toggle('hover-line', !!hoveredLine?.includes(i));
        cell.classList.toggle('clickable', canAct && ((phase.type === 'place' && !s.board[i]) || optionCells.has(i)));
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
    el.dataset.player = String(p);
    el.classList.toggle('active', isTurn);
    el.innerHTML = `
      <div class="side-who">
        <span class="side-name">${name(p)}</span>${isBot ? '<small>bot</small>' : ''}
        <span class="side-status">${sideStatus(s, p, isTurn, thinking)}</span>
      </div>
      <div class="side-picks"></div>
      <div class="side-bones-slot"></div>
      <div class="side-choices"></div>`;

    el.querySelector('.side-bones-slot')!.replaceWith(bones[p]);
    updateBones(p, owned);

    const picks = el.querySelector('.side-picks')!;
    const kind = effectiveKind(s, p);
    for (const k of ['pup', 'dog'] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pick';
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
    const target = tabletop ? sides[s.current].querySelector<HTMLElement>('.side-choices')! : choicesEl;
    s.phase.options.forEach((line, option) => {
      const b = document.createElement('button');
      b.type = 'button';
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
        li.textContent = m.head;
        if (m.notes.length) {
          const small = document.createElement('small');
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
    cells.forEach((cell, i) => cell.classList.toggle('hover-line', !!line?.includes(i)));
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
