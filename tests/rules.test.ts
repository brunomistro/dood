import { describe, expect, it } from 'vitest';
import {
  ALL_LINES,
  IllegalActionError,
  PIECES_PER_PLAYER,
  applyAction,
  createGame,
  formatBoard,
  legalActions,
  pieceCounts,
  position,
  toIndex,
  type Action,
  type GameState,
} from '../src/engine';

// Board rows below use: '.' empty, a/A player 0 pup/dog, b/B player 1 pup/dog.
// Coordinates in comments are column letter + row number, e.g. A3 = row 2, col 0.

const at = (row: number, col: number) => toIndex(row, col);
const place = (state: GameState, row: number, col: number, kind: 'pup' | 'dog' = 'pup') =>
  applyAction(state, { type: 'place', kind, index: at(row, col) });
const rows = (s: GameState) => formatBoard(s.board).split('\n');
const EMPTY = '......';

describe('setup', () => {
  it('starts with an empty 6x6 board and 8 pups each', () => {
    const s = createGame();
    expect(s.board).toHaveLength(36);
    expect(s.board.every((c) => c === null)).toBe(true);
    expect(s.supply).toEqual([{ pup: 8, dog: 0 }, { pup: 8, dog: 0 }]);
    expect(s.current).toBe(0);
    expect(s.phase).toEqual({ type: 'place' });
    expect(legalActions(s)).toHaveLength(36);
  });

  it('has 80 possible lines of three', () => {
    expect(ALL_LINES).toHaveLength(80);
  });
});

describe('placing', () => {
  it('takes the piece from supply and passes the turn', () => {
    const { state, events } = place(createGame(), 2, 2);
    expect(state.board[at(2, 2)]).toEqual({ owner: 0, kind: 'pup' });
    expect(state.supply[0]).toEqual({ pup: 7, dog: 0 });
    expect(state.current).toBe(1);
    expect(state.turn).toBe(2);
    expect(events.map((e) => e.type)).toEqual(['placed', 'turnPassed']);
  });

  it('rejects occupied cells, empty supply, bad indices and wrong phase', () => {
    const s = place(createGame(), 0, 0).state;
    expect(() => place(s, 0, 0)).toThrow(IllegalActionError);
    expect(() => place(s, 3, 3, 'dog')).toThrow(IllegalActionError);
    expect(() => applyAction(s, { type: 'place', kind: 'pup', index: 36 })).toThrow(IllegalActionError);
    expect(() => applyAction(s, { type: 'retire', index: 0 })).toThrow(IllegalActionError);
    expect(() => applyAction(s, { type: 'chooseLine', option: 0 })).toThrow(IllegalActionError);
  });

  it('does not mutate the input state', () => {
    const s = position([EMPTY, '.b....', EMPTY, EMPTY, EMPTY, EMPTY]);
    const snapshot = JSON.stringify(s);
    place(s, 1, 2);
    expect(JSON.stringify(s)).toBe(snapshot);
  });
});

describe('nudging', () => {
  it('pushes adjacent pieces one cell away in all 8 directions', () => {
    const s = position([EMPTY, '.bbb..', '.b.b..', '.bbb..', EMPTY, EMPTY]);
    expect(rows(place(s, 2, 2).state)).toEqual([
      'b.b.b.',
      EMPTY,
      'b.a.b.',
      EMPTY,
      'b.b.b.',
      EMPTY,
    ]);
  });

  it('nudges your own pieces too', () => {
    const s = position([EMPTY, EMPTY, '..a...', EMPTY, EMPTY, EMPTY]);
    expect(rows(place(s, 2, 3).state)[2]).toBe('.a.a..');
  });

  it('does not move a piece when the cell behind it is occupied (no chain reaction)', () => {
    const s = position([EMPTY, EMPTY, '.bb...', EMPTY, EMPTY, EMPTY]);
    expect(rows(place(s, 2, 3).state)[2]).toBe('.bba..');
  });

  it('pushes pieces off the edge back to their owner', () => {
    const s = position(['b.....', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY]);
    const { state, events } = place(s, 1, 1);
    expect(state.board[at(0, 0)]).toBeNull();
    expect(state.supply[1]).toEqual({ pup: 8, dog: 0 });
    expect(events).toContainEqual({
      type: 'fellOff',
      piece: { owner: 1, kind: 'pup' },
      from: at(0, 0),
      direction: [-1, -1],
    });
  });

  it('returns a pushed-off dog as a dog', () => {
    const s = position(['B.....', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY], { supply: [{ dog: 1 }, {}] });
    const next = place(s, 0, 1, 'dog').state;
    expect(next.board[at(0, 0)]).toBeNull();
    expect(next.supply[1]).toEqual({ pup: 7, dog: 1 });
  });

  it('a pup cannot push a dog, but a dog pushes both', () => {
    const s = position([EMPTY, '.B.b..', EMPTY, EMPTY, EMPTY, EMPTY], { supply: [{ dog: 1 }, {}] });
    expect(rows(place(s, 1, 2, 'pup').state)[1]).toBe('.Ba.b.');
    expect(rows(place(s, 1, 2, 'dog').state)[1]).toBe('B.A.b.');
  });
});

describe('scoring lines', () => {
  it('a line made by a nudge leaves the board and returns as dogs', () => {
    // The pup placed at A3 pushes B3 to C3, completing C3-D3-E3.
    const s = position([EMPTY, EMPTY, '.a.aa.', EMPTY, EMPTY, EMPTY]);
    const { state, events } = place(s, 2, 0);
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'scored', player: 0, line: [at(2, 2), at(2, 3), at(2, 4)] }),
    );
    expect(rows(state)[2]).toBe('a.....');
    expect(state.supply[0]).toEqual({ pup: 4, dog: 3 });
  });

  it('the placed piece can be part of the line when its neighbour is blocked', () => {
    // B3 can't be pushed into the occupied A3, so A3-B3-C3 forms.
    const s = position([EMPTY, EMPTY, 'aa....', EMPTY, EMPTY, EMPTY]);
    const { state } = place(s, 2, 2);
    expect(rows(state)[2]).toBe(EMPTY);
    expect(state.supply[0]).toEqual({ pup: 5, dog: 3 });
  });

  it('a mixed pup/dog line scores; every piece comes back as a dog', () => {
    const blocked = position([EMPTY, EMPTY, '.A.aa.', EMPTY, EMPTY, EMPTY]);
    // A pup can't push the dog at B3, so nothing lines up.
    expect(rows(place(blocked, 2, 0).state)[2]).toBe('aA.aa.');

    const s = position([EMPTY, EMPTY, '.a.Aa.', EMPTY, EMPTY, EMPTY]);
    const next = place(s, 2, 0).state;
    expect(rows(next)[2]).toBe('a.....');
    expect(next.supply[0]).toEqual({ pup: 4, dog: 3 });
  });

  it('four in a row asks the mover which three to score', () => {
    const s = position([EMPTY, EMPTY, '.a.aaa', EMPTY, EMPTY, EMPTY]);
    const { state } = place(s, 2, 0);
    expect(state.phase).toEqual({
      type: 'chooseLine',
      options: [
        [at(2, 2), at(2, 3), at(2, 4)],
        [at(2, 3), at(2, 4), at(2, 5)],
      ],
    });
    expect(state.current).toBe(0);
    expect(legalActions(state)).toHaveLength(2);

    const chosen = applyAction(state, { type: 'chooseLine', option: 1 }).state;
    expect(rows(chosen)[2]).toBe('a.a...');
    expect(chosen.supply[0].dog).toBe(3);
    expect(chosen.current).toBe(1);
    expect(() => applyAction(state, { type: 'chooseLine', option: 2 })).toThrow(IllegalActionError);
  });

  it('separate lines both score automatically', () => {
    // A pup at E4 pushes D4 left (completing row 4) and E5 down (completing row 6).
    const s = position([EMPTY, EMPTY, EMPTY, 'aa.a..', '....a.', '..aa..']);
    const { state, events } = place(s, 3, 4);
    expect(events.filter((e) => e.type === 'scored')).toHaveLength(2);
    expect(rows(state)).toEqual([EMPTY, EMPTY, EMPTY, '....a.', EMPTY, EMPTY]);
    expect(state.supply[0]).toEqual({ pup: 1, dog: 6 });
    expect(state.current).toBe(1);
  });

  it('only the mover scores; an opponent line made by a nudge waits for their turn', () => {
    const s = position([EMPTY, EMPTY, '.b.bb.', EMPTY, EMPTY, EMPTY]);
    const { state } = place(s, 2, 0);
    expect(rows(state)[2]).toBe('a.bbb.');
    expect(state.current).toBe(1);
    expect(state.phase.type).toBe('place');
    expect(state.supply[1].dog).toBe(0);

    // On their turn, placing anywhere that doesn't break it scores it.
    const after = place(state, 5, 5).state;
    expect(rows(after)[2]).toBe('a.....');
    expect(after.supply[1].dog).toBe(3);
  });
});

describe('winning', () => {
  it('three dogs in a row wins', () => {
    const s = position([EMPTY, EMPTY, '.A.AA.', EMPTY, EMPTY, EMPTY], { supply: [{ dog: 1 }, {}] });
    const { state, events } = place(s, 2, 0, 'dog');
    expect(state.phase).toEqual({
      type: 'over',
      winner: 0,
      reason: 'dogLine',
      line: [at(2, 2), at(2, 3), at(2, 4)],
    });
    expect(events.at(-1)?.type).toBe('won');
    expect(legalActions(state)).toEqual([]);
  });

  it("pushing the opponent's dogs into a line makes them win", () => {
    const s = position([EMPTY, EMPTY, '.B.BB.', EMPTY, EMPTY, EMPTY], { supply: [{ dog: 1 }, {}] });
    const { state } = place(s, 2, 0, 'dog');
    expect(state.phase).toMatchObject({ type: 'over', winner: 1, reason: 'dogLine' });
  });

  it('the mover wins if both players end up with a dog line', () => {
    // A dog at A3 pushes B3 right (completing C3-D3-E3 for player 0)
    // and B4 diagonally down-right to C5 (completing C5-D5-E5 for player 1).
    const s = position([EMPTY, EMPTY, '.A.AA.', '.B....', '...BB.', EMPTY], {
      supply: [{ dog: 1 }, {}],
    });
    const { state } = place(s, 2, 0, 'dog');
    expect(rows(state).slice(2, 5)).toEqual(['A.AAA.', EMPTY, '..BBB.']);
    expect(state.phase).toMatchObject({ type: 'over', winner: 0, reason: 'dogLine' });
  });

  it('having all 8 pieces on the board as dogs wins', () => {
    const s = position(['A.A.A.', EMPTY, 'A.A.A.', EMPTY, 'A.....', EMPTY], { supply: [{ dog: 1 }, {}] });
    const { state } = place(s, 5, 5, 'dog');
    expect(state.phase).toMatchObject({ type: 'over', winner: 0, reason: 'allDogs' });
  });
});

describe('all pieces on the board', () => {
  it('forces the mover to take one back; a pup returns as a dog', () => {
    const s = position(['a.a.a.', EMPTY, 'a.a.a.', EMPTY, 'a.....', EMPTY]);
    const { state } = place(s, 5, 5);
    expect(state.phase.type).toBe('chooseRetire');
    if (state.phase.type !== 'chooseRetire') return;
    expect(state.phase.options).toHaveLength(8);
    expect(state.current).toBe(0);

    const next = applyAction(state, { type: 'retire', index: at(0, 0) }).state;
    expect(next.board[at(0, 0)]).toBeNull();
    expect(next.supply[0]).toEqual({ pup: 0, dog: 1 });
    expect(next.current).toBe(1);
    expect(() => applyAction(state, { type: 'retire', index: at(1, 1) })).toThrow(IllegalActionError);
  });
});

describe('random play invariants', () => {
  function rng(seed: number) {
    return () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
  }

  it('keeps 8 pieces per player and always offers a move until the game ends', () => {
    const random = rng(42);
    let finished = 0;
    for (let game = 0; game < 300; game++) {
      let s = createGame(game % 2 === 0 ? 0 : 1);
      for (let ply = 0; ply < 400 && s.phase.type !== 'over'; ply++) {
        const actions = legalActions(s);
        expect(actions.length).toBeGreaterThan(0);
        const action: Action = actions[Math.floor(random() * actions.length)]!;
        s = applyAction(s, action).state;
        for (const p of [0, 1] as const) {
          const c = pieceCounts(s, p);
          expect(c.pupsOnBoard + c.dogsOnBoard + c.pupsInSupply + c.dogsInSupply).toBe(PIECES_PER_PLAYER);
        }
      }
      if (s.phase.type === 'over') finished++;
    }
    expect(finished).toBeGreaterThan(0);
  });
});
