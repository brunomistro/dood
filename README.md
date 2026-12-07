<img src="public/assets/icon.svg" width="64" height="64" alt="">

# dood

A free, browser-based two-player strategy game about pups and dogs nudging each
other around a yard. No account and nothing to install: the whole game runs in
your browser.

**Play:** <https://brunomistro.github.io/dood/> · **Rules:** [RULES.md](RULES.md)

- Play a friend on the same device, or a bot (easy, normal or hard).
- Tabletop mode: lay the phone or tablet flat and sit at opposite ends.
- Undo, and a scoresheet of every move.
- Light and dark themes follow your system, and reduced motion is respected.

Needs Chrome or Edge 111+, Firefox 128+ or Safari 16.4+.

## Development

Needs Node.js 22.12+ or 24+.

```sh
npm install
npm run dev         # local dev server
npm test            # rules + AI tests
npm run test:watch  # tests, re-run on change
npm run typecheck   # TypeScript only
npm run build       # typecheck + production build into dist/
npm run preview     # serve the production build
```

The game is TypeScript with no UI framework, styled with
[Tailwind CSS](https://tailwindcss.com) v4 and built with Vite.

On the dev server, `?data=worst`, `?data=won` or `?data=empty` loads stress-test
positions (long names, a long game, overlapping lines). They are left out of
production builds.

## Project layout

| Path | What it is |
| --- | --- |
| `src/engine/` | Pure game logic, no DOM. `rules.ts` (moves, nudges, lines, wins), `board.ts` (geometry), `ai.ts` (bot), `notation.ts` (text boards for tests). |
| `src/ui/controller.ts` | Game history, undo and bot turns (the bot runs in a Web Worker, `ai-worker.ts`). |
| `src/ui/view.ts` | Page markup, rendering and input. |
| `src/ui/theme.ts` | Player names, and the piece, bone and paw art. |
| `src/ui/animator.ts`, `motion.ts`, `fx.ts` | Replays each move's events as animation. |
| `src/ui/bot-cursor.ts` | The paw that shows the bot thinking. |
| `src/style.css` | Tailwind theme: colours, easings, breakpoints, animations and the tabletop variants. |
| `src/dev/` | Dev-only stress-test data. |
| `tests/` | Vitest suites. |

The engine is immutable: `applyAction(state, action)` returns the next state
plus a list of events (`placed`, `nudged`, `fellOff`, `scored`, `retired`,
`won`, `turnPassed`), which the UI uses to drive animations.

## Styling

Styles are Tailwind utility classes written next to the markup they style. Sets
that repeat are constants at the top of `view.ts`. Element state is set as data
attributes (`data-win`, `data-active`) and styled with variants (`data-win:`).

- **Variants:** `tabletop:` applies in tabletop mode, and `tabletop-side:` in
  tabletop mode on a short landscape screen.
- **Breakpoints** replace Tailwind's defaults, so there is no `sm:` or `md:`:
  `wide:` (900px and up), `max-wide:` (up to 899px), `max-phone:` (up to 560px)
  and `max-tiny:` (up to 400px).
- **Write class names out in full.** Tailwind reads the source as plain text, so
  a name assembled from parts, or one containing `\'`, produces no CSS. Only
  `src/` and `index.html` are scanned.
- **Use `p-[…]` on the player panels and their buttons.** `px-*` and `py-*` are
  logical properties, which turn with the text when a panel is set vertically.
- **Put delays inside `[transition:…]`.** The shorthand resets a separate
  `transition-delay`.

## Deploying

Pushing to `master` runs `.github/workflows/deploy.yml`, which tests, builds and
publishes `dist/` to <https://brunomistro.github.io/dood/>. It can also be run by
hand from the **Actions** tab.

One-time setup, before the first deploy can succeed:

1. GitHub Pages needs a public repository, or a paid plan (Pro, Team or
   Enterprise) for a private one. The published site is public in both cases.
2. In the repository, open **Settings → Pages** and set **Source** to
   **GitHub Actions**.

To check a build before releasing it, run `npm run build && npm run preview`.
