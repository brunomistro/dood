<img src="public/assets/icon.svg" width="64" height="64" alt="">

# dood

A free, browser-based two-player strategy game about pups and dogs nudging each
other around a yard. Play a friend on the same device or a bot (easy, normal or
hard). See [RULES.md](RULES.md) for how to play.

## Development

```sh
npm install
npm run dev       # local dev server
npm test          # rules + AI tests
npm run build     # typecheck + production build into dist/
```

## Project layout

| Path | What it is |
| --- | --- |
| `src/engine/` | Pure game logic, no DOM. `rules.ts` (moves, nudges, lines, wins), `board.ts` (geometry), `ai.ts` (bot), `notation.ts` (text boards for tests). |
| `src/ui/controller.ts` | Game history, undo and bot turns (the bot runs in a Web Worker, `ai-worker.ts`). |
| `src/ui/view.ts` | DOM rendering. Piece art lives in `pieceElement()`. |
| `src/style.css` | Placeholder styling: colours are CSS custom properties. |
| `tests/` | Vitest suites. |

The engine is immutable: `applyAction(state, action)` returns the next state
plus a list of events (`placed`, `nudged`, `fellOff`, `scored`, `retired`,
`won`), which the UI can use to drive animations.

## Deploying

Pushing to `master` runs `.github/workflows/deploy.yml`, which tests, builds and
publishes `dist/` to GitHub Pages. Once, in the repository settings, set
**Pages → Source** to **GitHub Actions**.
