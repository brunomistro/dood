import { chooseAction, type Action, type Difficulty, type GameState } from '../engine';

export interface BotRequest {
  id: number;
  state: GameState;
  difficulty: Difficulty;
}

export interface BotReply {
  id: number;
  action: Action;
}

// Typed loosely so this file compiles under the DOM lib used by the rest of the app.
const scope = self as unknown as {
  onmessage: ((e: MessageEvent<BotRequest>) => void) | null;
  postMessage(message: BotReply): void;
};

scope.onmessage = (e) => {
  const { id, state, difficulty } = e.data;
  scope.postMessage({ id, action: chooseAction(state, { difficulty }) });
};
