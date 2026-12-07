import {
  applyAction,
  createGame,
  type Action,
  type Difficulty,
  type GameEvent,
  type GameState,
  type Player,
} from '../engine';
import type { BotReply, BotRequest } from './ai-worker';

export type Mode = 'local' | Difficulty;

/** Bot "thinking" time range for a placement, in ms. */
const BOT_THINK_MS: [number, number] = [1800, 2800];
/** Shorter thinking for follow-up choices within the same turn. */
const BOT_FOLLOWUP_MS: [number, number] = [700, 1100];
/** Time for the bot cursor to glide to its target and tap before the move lands. */
export const BOT_GLIDE_MS = 650;

/** The board cell an action points at, for the bot cursor. */
function targetCell(state: GameState, action: Action): number {
  switch (action.type) {
    case 'place':
    case 'retire':
      return action.index;
    case 'chooseLine': {
      const line = state.phase.type === 'chooseLine' ? state.phase.options[action.option] : undefined;
      return line ? line[1] : 0;
    }
  }
}

export interface Snapshot {
  readonly state: GameState;
  /** Events produced by the action that led to this state. */
  readonly events: readonly GameEvent[];
}

/** Owns the game history and drives the bot. Knows nothing about the DOM. */
export class GameController {
  history: Snapshot[] = [];
  mode: Mode = 'normal';
  /** Which seat the bot plays when mode isn't 'local'. */
  botPlayer: Player = 1;
  thinking = false;
  /** Cell the bot has decided on and is moving its cursor to, before the move lands. */
  botTarget: number | null = null;

  private worker: Worker | null = null;
  private requestId = 0;
  private listeners = new Set<() => void>();

  constructor() {
    this.newGame(this.mode);
  }

  get state(): GameState {
    return this.history[this.history.length - 1]!.state;
  }

  get lastEvents(): readonly GameEvent[] {
    return this.history[this.history.length - 1]!.events;
  }

  isBotTurn(state = this.state): boolean {
    return this.mode !== 'local' && state.phase.type !== 'over' && state.current === this.botPlayer;
  }

  onChange(fn: () => void): void {
    this.listeners.add(fn);
  }

  newGame(mode: Mode, firstPlayer: Player = 0): void {
    this.cancelBot();
    this.mode = mode;
    this.history = [{ state: createGame(firstPlayer), events: [] }];
    this.emit();
    this.maybeRunBot();
  }

  /** A human move. Ignored while it's the bot's turn. */
  play(action: Action): void {
    if (this.isBotTurn()) return;
    this.commit(action);
  }

  canUndo(): boolean {
    return this.history.length > 1;
  }

  /** Step back to the previous point where a human had to make a decision. */
  undo(): void {
    if (this.history.length <= 1) return;
    this.cancelBot();
    this.history = this.history.slice(0, Math.max(1, this.undoTarget() + 1));
    this.emit();
    this.maybeRunBot();
  }

  private undoTarget(): number {
    for (let i = this.history.length - 2; i >= 0; i--) {
      if (!this.isBotTurn(this.history[i]!.state)) return i;
    }
    return 0;
  }

  private commit(action: Action): void {
    const { state, events } = applyAction(this.state, action);
    this.history.push({ state, events });
    this.emit();
    this.maybeRunBot();
  }

  private maybeRunBot(): void {
    if (!this.isBotTurn() || this.mode === 'local') return;
    const id = ++this.requestId;
    const worker = this.getWorker();
    const request: BotRequest = { id, state: this.state, difficulty: this.mode };
    const state = this.state;
    this.thinking = true;
    this.botTarget = null;
    this.emit();
    const started = performance.now();
    // Fake "thinking" time so the bot feels like a player. Follow-up choices
    // (picking a line, bringing a piece home) are quicker than a placement.
    const [min, max] = state.phase.type === 'place' ? BOT_THINK_MS : BOT_FOLLOWUP_MS;
    const thinkMs = min + Math.random() * (max - min);

    worker.onmessage = (e: MessageEvent<BotReply>) => {
      if (e.data.id !== this.requestId) return; // stale reply after undo/new game
      const { action } = e.data;
      setTimeout(() => {
        if (id !== this.requestId) return;
        // Let the view glide the bot's cursor onto its chosen cell, then commit.
        this.botTarget = targetCell(state, action);
        this.emit();
        setTimeout(() => {
          if (id !== this.requestId) return;
          this.thinking = false;
          this.botTarget = null;
          this.commit(action);
        }, BOT_GLIDE_MS);
      }, Math.max(0, thinkMs - (performance.now() - started)));
    };
    worker.postMessage(request);
  }

  private cancelBot(): void {
    this.requestId++;
    this.thinking = false;
    this.botTarget = null;
  }

  private getWorker(): Worker {
    this.worker ??= new Worker(new URL('./ai-worker.ts', import.meta.url), { type: 'module' });
    return this.worker;
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }
}
