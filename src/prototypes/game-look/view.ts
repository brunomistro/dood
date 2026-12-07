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
} from '../../engine';
import { Animator } from './animator';
import { createBotCursor } from './bot-cursor';
import type { GameController, Mode, Snapshot } from '../../ui/controller';
import type { FxContext, Variant } from './variants/types';

const MODES: [Mode, string][] = [
  ['local', 'Friend (same device)'],
  ['easy', 'Bot · easy'],
  ['normal', 'Bot · normal'],
  ['hard', 'Bot · hard'],
];

/**
 * Mounts the game UI using a variant's layout, pieces and motion.
 * Game rules and interaction are shared; returns a dispose function.
 */
export function mountView(
  root: HTMLElement,
  game: GameController,
  variant: Variant,
  opts: { replayLastMove?: boolean } = {},
): () => void {
  root.className = variant.className;
  root.innerHTML = variant.template();

  const slot = <T extends HTMLElement = HTMLElement>(name: string): T => {
    const el = root.querySelector<T>(`[data-slot="${name}"]`);
    if (!el) throw new Error(`Variant ${variant.key} is missing slot "${name}".`);
    return el;
  };
  const boardEl = slot('board');
  const statusEl = slot('status');
  const choicesEl = slot('choices');
  const sides = [slot('side-0'), slot('side-1')] as const;
  const logEl = slot('log');
  const modeEl = slot<HTMLSelectElement>('mode');
  const undoEl = slot<HTMLButtonElement>('undo');
  const newGameEl = slot<HTMLButtonElement>('new-game');
  const name = (p: Player) => variant.playerNames[p];

  for (const [value, label] of MODES) modeEl.add(new Option(label, value, false, value === game.mode));
  modeEl.addEventListener('change', () => game.newGame(modeEl.value as Mode));
  newGameEl.addEventListener('click', () => game.newGame(modeEl.value as Mode));
  undoEl.addEventListener('click', () => game.undo());

  // Board: 36 cells plus an effects layer.
  boardEl.setAttribute('role', 'grid');
  boardEl.setAttribute('aria-label', 'Game board');
  const cells: HTMLButtonElement[] = [];
  for (let i = 0; i < CELLS; i++) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'cell';
    cell.dataset.index = String(i);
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

  const animator = new Animator(ctx, variant, {
    renderBoard: drawPieces,
    panelCenter: (p) => {
      const b = boardEl.getBoundingClientRect();
      const s = sides[p].getBoundingClientRect();
      return { x: s.left + s.width / 2 - b.left, y: s.top + s.height / 2 - b.top };
    },
  });
  const cursor = createBotCursor(boardEl, cells, game, variant.cursor);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const selectedKind: Record<Player, Kind> = { 0: 'pup', 1: 'pup' };
  let hoveredLine: Line | null = null;

  // ---- Animation queue: the UI shows `shown`, which trails the real history while animating.
  let shown: Snapshot = game.history[game.history.length - 1]!;
  let queuedHistory: Snapshot[] = game.history.slice();
  let pending = 0;
  /** Bumped on undo/new game so stale queued animations don't touch the counters. */
  let queueGen = 0;
  let chain: Promise<void> = Promise.resolve();

  function sync(): void {
    const h = game.history;
    const extends_ =
      h.length > queuedHistory.length && queuedHistory.every((snap, i) => h[i] === snap);
    if (extends_ && !reducedMotion.matches) {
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
      // Undo / new game / reduced motion: jump straight to the latest state.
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
      cell.replaceChildren(...(piece ? [variant.pieceElement(piece)] : []));
      cell.setAttribute('aria-label', `${coordName(i)}: ${piece ? `${name(piece.owner)} ${piece.kind}` : 'empty'}`);
    });
  }

  function clearDecor(): void {
    for (const cell of cells) {
      cell.classList.remove('last-placed', 'nudged', 'win', 'option', 'hover-line', 'clickable');
    }
  }

  function renderAll(): void {
    const s = shown.state;
    const phase = s.phase;
    root.dataset.current = String(s.current);
    root.dataset.phase = phase.type;
    root.classList.toggle('is-animating', animating());
    undoEl.disabled = !game.canUndo();
    if (modeEl.value !== game.mode) modeEl.value = game.mode;

    if (!animating()) {
      drawPieces(s.board);
      const placed = shown.events.find((e) => e.type === 'placed');
      const moved = new Set(shown.events.flatMap((e) => (e.type === 'nudged' ? [e.to] : [])));
      const winLine: readonly number[] = phase.type === 'over' ? (phase.line ?? []) : [];
      const optionCells = new Set<number>(
        phase.type === 'chooseLine' ? phase.options.flat() : phase.type === 'chooseRetire' ? phase.options : [],
      );
      const canAct = humanCanAct();
      cells.forEach((cell, i) => {
        cell.classList.toggle('last-placed', placed?.type === 'placed' && placed.index === i);
        cell.classList.toggle('nudged', moved.has(i));
        cell.classList.toggle('win', winLine.includes(i));
        cell.classList.toggle('option', optionCells.has(i));
        cell.classList.toggle('hover-line', !!hoveredLine?.includes(i));
        cell.classList.toggle(
          'clickable',
          canAct && ((phase.type === 'place' && !s.board[i]) || optionCells.has(i)),
        );
      });
      if (phase.type === 'over' && !phase.line) {
        cells.forEach((cell, i) => cell.classList.toggle('win', s.board[i]?.owner === phase.winner));
      }
    }

    for (const p of [0, 1] as const) renderSide(s, p);

    statusEl.textContent = statusText(s, name);
    renderChoices(s);

    const lines = game.history
      .slice(0, game.history.indexOf(shown) + 1)
      .flatMap((h) => describeEvents(h.events, name));
    if (variant.renderLog) variant.renderLog(logEl, lines);
    else logEl.replaceChildren(...lines.slice(-60).map((t) => Object.assign(document.createElement('li'), { textContent: t })));

    cursor.update();
  }

  function renderSide(s: GameState, p: Player): void {
    const isTurn = s.current === p && s.phase.type !== 'over';
    const isBot = game.mode !== 'local' && game.botPlayer === p;
    let pup = 0;
    let dog = 0;
    for (const c of s.board) if (c?.owner === p) c.kind === 'pup' ? pup++ : dog++;
    const el = sides[p];
    el.dataset.player = String(p);
    el.classList.toggle('active', isTurn);
    variant.renderSide(el, {
      player: p,
      name: name(p),
      isBot,
      isTurn,
      thinking: isBot && game.thinking && game.state.current === p,
      supply: s.supply[p],
      onBoard: { pup, dog },
      selected: effectiveKind(s, p),
      canPick: isTurn && !isBot && s.phase.type === 'place' && humanCanAct(),
      pick: (k) => {
        selectedKind[p] = k;
        renderAll();
      },
    });
  }

  function renderChoices(s: GameState): void {
    choicesEl.replaceChildren();
    if (s.phase.type !== 'chooseLine' || !humanCanAct()) return;
    s.phase.options.forEach((line, option) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = line.map(coordName).join('–');
      b.addEventListener('mouseenter', () => setHover(line));
      b.addEventListener('focus', () => setHover(line));
      b.addEventListener('mouseleave', () => setHover(null));
      b.addEventListener('blur', () => setHover(null));
      b.addEventListener('click', () => {
        setHover(null);
        game.play({ type: 'chooseLine', option });
      });
      choicesEl.append(b);
    });
  }

  function setHover(line: Line | null): void {
    hoveredLine = line;
    cells.forEach((cell, i) => cell.classList.toggle('hover-line', !!line?.includes(i)));
  }

  // The production controller has no unsubscribe, so a disposed view just stops listening.
  let alive = true;
  game.onChange(() => {
    if (alive) sync();
  });
  if (opts.replayLastMove && game.history.length > 1 && !reducedMotion.matches) {
    // Re-mount replays the most recent move, like an entrance animation re-running.
    queuedHistory = game.history.slice(0, -1);
    shown = queuedHistory[queuedHistory.length - 1]!;
    renderAll();
    requestAnimationFrame(() => {
      if (alive) sync();
    });
  } else {
    renderAll();
  }

  return () => {
    alive = false;
    animator.cancel();
    cursor.dispose();
    root.replaceChildren();
  };
}

function sameHistory(a: readonly Snapshot[], b: readonly Snapshot[]): boolean {
  return a.length === b.length && a.every((s, i) => s === b[i]);
}

function statusText(s: GameState, name: (p: Player) => string): string {
  const who = name(s.current);
  switch (s.phase.type) {
    case 'place':
      return `${who} to play: place a pup or a dog.`;
    case 'chooseLine':
      return `${who} lined up more than three: choose which three grow up.`;
    case 'chooseRetire':
      return `All of ${who}'s pieces are out: pick one to bring home (a pup comes back as a dog).`;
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
