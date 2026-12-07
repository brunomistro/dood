import {
  CELLS,
  coordName,
  type Action,
  type GameEvent,
  type GameState,
  type Kind,
  type Line,
  type Piece,
  type Player,
} from '../engine';
import { createBotCursor } from './bot-cursor';
import type { GameController, Mode } from './controller';

/**
 * Placeholder presentation. All visuals go through `pieceElement`, `PLAYER_NAMES`
 * and the CSS custom properties in style.css, so art can be swapped in later
 * without touching game logic.
 */
export const PLAYER_NAMES: Record<Player, string> = { 0: 'Orange', 1: 'Blue' };
const KIND_LABEL: Record<Kind, string> = { pup: 'pup', dog: 'dog' };

export function mountView(root: HTMLElement, game: GameController): void {
  root.innerHTML = `
    <header class="topbar">
      <h1 class="title">dood</h1>
      <div class="controls">
        <label>Opponent
          <select id="mode">
            <option value="local">Friend (same device)</option>
            <option value="easy">Bot · easy</option>
            <option value="normal" selected>Bot · normal</option>
            <option value="hard">Bot · hard</option>
          </select>
        </label>
        <button id="new-game" type="button">New game</button>
        <button id="undo" type="button">Undo</button>
      </div>
    </header>
    <main class="layout">
      <section class="side" id="side-0"></section>
      <section class="center">
        <p class="status" id="status" role="status" aria-live="polite"></p>
        <div class="choices" id="choices"></div>
        <div class="board" id="board" role="grid" aria-label="Game board"></div>
      </section>
      <section class="side" id="side-1"></section>
    </main>
    <details class="log-box">
      <summary>Move log</summary>
      <ol class="log" id="log"></ol>
    </details>
  `;

  const $ = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const boardEl = $('board');
  const statusEl = $('status');
  const choicesEl = $('choices');
  const sides = [$('side-0'), $('side-1')] as const;
  const logEl = $('log');
  const modeEl = $<HTMLSelectElement>('mode');
  const undoEl = $<HTMLButtonElement>('undo');

  const selectedKind: Record<Player, Kind> = { 0: 'pup', 1: 'pup' };
  let hoveredLine: Line | null = null;

  const cells: HTMLButtonElement[] = [];
  for (let i = 0; i < CELLS; i++) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'cell';
    cell.dataset.index = String(i);
    cell.addEventListener('click', () => onCellClick(i));
    boardEl.append(cell);
    cells.push(cell);
  }
  const botCursor = createBotCursor(boardEl, cells, game);

  modeEl.addEventListener('change', () => game.newGame(modeEl.value as Mode));
  $('new-game').addEventListener('click', () => {
    game.newGame(modeEl.value as Mode);
  });
  undoEl.addEventListener('click', () => game.undo());

  function humanCanAct(): boolean {
    return !game.thinking && !game.isBotTurn() && game.state.phase.type !== 'over';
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
    if (action) game.play(action);
  }

  /** The selected kind, falling back to whichever kind the player still has. */
  function effectiveKind(s: GameState, p: Player): Kind {
    const want = selectedKind[p];
    if (s.supply[p][want] > 0) return want;
    return want === 'pup' ? 'dog' : 'pup';
  }

  function render(): void {
    const s = game.state;
    const phase = s.phase;
    root.dataset.current = String(s.current);
    undoEl.disabled = !game.canUndo();

    // Board
    const placed = game.lastEvents.find((e) => e.type === 'placed');
    const moved = new Set(game.lastEvents.flatMap((e) => (e.type === 'nudged' ? [e.to] : [])));
    const winLine = phase.type === 'over' ? phase.line : undefined;
    const lineCells = phase.type === 'chooseLine' ? new Set(phase.options.flat()) : new Set<number>();
    const retireCells = phase.type === 'chooseRetire' ? new Set(phase.options) : new Set<number>();
    const canAct = humanCanAct();

    cells.forEach((cell, i) => {
      const piece = s.board[i] ?? null;
      cell.replaceChildren(...(piece ? [pieceElement(piece)] : []));
      cell.classList.toggle('last-placed', placed?.type === 'placed' && placed.index === i);
      cell.classList.toggle('nudged', moved.has(i));
      cell.classList.toggle('win', !!winLine?.includes(i));
      cell.classList.toggle('option', lineCells.has(i) || retireCells.has(i));
      cell.classList.toggle('hover-line', !!hoveredLine?.includes(i));
      const clickable =
        canAct &&
        ((phase.type === 'place' && !piece) || lineCells.has(i) || retireCells.has(i));
      cell.classList.toggle('clickable', clickable);
      cell.setAttribute('aria-label', `${coordName(i)}: ${piece ? describe(piece) : 'empty'}`);
    });

    botCursor.update();

    // Side panels
    for (const p of [0, 1] as const) renderSide(sides[p], s, p);

    // Status + choices
    statusEl.textContent = statusText(s);
    choicesEl.replaceChildren();
    if (phase.type === 'chooseLine' && canAct) {
      phase.options.forEach((line, option) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = line.map(coordName).join('–');
        b.addEventListener('mouseenter', () => setHover(line));
        b.addEventListener('focus', () => setHover(line));
        b.addEventListener('mouseleave', () => setHover(null));
        b.addEventListener('blur', () => setHover(null));
        b.addEventListener('click', () => {
          hoveredLine = null;
          game.play({ type: 'chooseLine', option });
        });
        choicesEl.append(b);
      });
    }

    // Log
    const name = (p: Player) => PLAYER_NAMES[p];
    const log = game.history.flatMap((h) => describeEvents(h.events, name));
    logEl.replaceChildren(
      ...log.slice(-60).map((t) => {
        const li = document.createElement('li');
        li.textContent = t;
        return li;
      }),
    );
  }

  function setHover(line: Line | null): void {
    hoveredLine = line;
    cells.forEach((cell, i) => cell.classList.toggle('hover-line', !!line?.includes(i)));
  }

  function renderSide(el: HTMLElement, s: GameState, p: Player): void {
    const isTurn = s.current === p && s.phase.type !== 'over';
    const isBot = game.mode !== 'local' && game.botPlayer === p;
    el.dataset.player = String(p);
    el.classList.toggle('active', isTurn);
    const supply = s.supply[p];
    const kind = effectiveKind(s, p);
    const canPick = isTurn && !isBot && s.phase.type === 'place' && humanCanAct();

    el.replaceChildren();
    const h = document.createElement('h2');
    h.textContent = `${PLAYER_NAMES[p]}${isBot ? ' (bot)' : ''}`;
    el.append(h);

    for (const k of ['pup', 'dog'] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'supply';
      b.disabled = !canPick || supply[k] === 0;
      b.setAttribute('aria-pressed', String(canPick && kind === k));
      b.append(pieceElement({ owner: p, kind: k }));
      const label = document.createElement('span');
      label.textContent = `${KIND_LABEL[k]} × ${supply[k]}`;
      b.append(label);
      b.addEventListener('click', () => {
        selectedKind[p] = k;
        render();
      });
      el.append(b);
    }

    if (isBot && game.thinking && s.current === p) {
      const t = document.createElement('p');
      t.className = 'thinking';
      t.textContent = 'thinking';
      el.append(t);
    }
  }

  game.onChange(render);
  render();
}

/** Placeholder piece art: a coloured token. Replace with real artwork later. */
export function pieceElement(piece: Piece): HTMLElement {
  const el = document.createElement('span');
  el.className = `piece ${piece.kind} p${piece.owner}`;
  el.textContent = piece.kind === 'dog' ? 'D' : 'p';
  el.setAttribute('aria-hidden', 'true');
  return el;
}

function describe(piece: Piece): string {
  return `${PLAYER_NAMES[piece.owner]} ${KIND_LABEL[piece.kind]}`;
}

function statusText(s: GameState): string {
  const who = PLAYER_NAMES[s.current];
  switch (s.phase.type) {
    case 'place':
      return `${who} to play: place a pup or a dog.`;
    case 'chooseLine':
      return `${who} lined up more than three: choose which three grow up.`;
    case 'chooseRetire':
      return `All of ${who}'s pieces are out: pick one to bring home (a pup comes back as a dog).`;
    case 'over': {
      const how = s.phase.reason === 'dogLine' ? 'three dogs in a row' : 'all 8 dogs on the board';
      return `${PLAYER_NAMES[s.phase.winner]} wins with ${how}!`;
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
