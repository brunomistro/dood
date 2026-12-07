// PROTOTYPE variant B: "Neon Arcade". Dark, snappy, impact-driven. Board on the
// left, a HUD column on the right with big counters and a live terminal feed.
import type { Piece } from '../../../engine';
import { lifted, play, removeAfter, spawn } from './fx';
import type { Variant } from './types';

// P1 pieces are circles, P2 pieces are diamonds, so colour isn't the only cue.
const SHAPES = {
  0: {
    pup: `<circle cx="50" cy="50" r="30" class="stroke"/><circle cx="50" cy="50" r="8" class="fill"/>`,
    dog: `<circle cx="50" cy="50" r="40" class="fill"/><path class="glyph" d="M33 44a6 6 0 1 1 7-5h20a6 6 0 1 1 7 5 6 6 0 1 1-7 5H40a6 6 0 1 1-7-5z"/>`,
  },
  1: {
    pup: `<rect x="29" y="29" width="42" height="42" rx="4" transform="rotate(45 50 50)" class="stroke"/><rect x="43" y="43" width="14" height="14" transform="rotate(45 50 50)" class="fill"/>`,
    dog: `<rect x="22" y="22" width="56" height="56" rx="6" transform="rotate(45 50 50)" class="fill"/><path class="glyph" d="M33 44a6 6 0 1 1 7-5h20a6 6 0 1 1 7 5 6 6 0 1 1-7 5H40a6 6 0 1 1-7-5z"/>`,
  },
} as const;

function pieceElement(piece: Piece): HTMLElement {
  const el = document.createElement('span');
  el.className = `piece ${piece.kind} p${piece.owner}`;
  el.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${SHAPES[piece.owner][piece.kind]}</svg>`;
  return el;
}

const RETICLE = `
<svg class="bot-cursor-icon ar-reticle" viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">
  <circle cx="20" cy="20" r="11"/><path d="M20 2v10M20 28v10M2 20h10M28 20h10"/>
</svg>`;

const pad = (n: number) => String(n).padStart(2, '0');

export const arcade: Variant = {
  key: 'B',
  name: 'Neon Arcade',
  className: 'v-arcade',
  playerNames: { 0: 'P1', 1: 'P2' },
  cursor: { svg: RETICLE, tipX: 20, tipY: 20 },
  pieceElement,

  template: () => `
    <div class="ar-shell">
      <div class="ar-stage">
        <div class="board" data-slot="board"></div>
      </div>
      <aside class="ar-hud">
        <h1 class="ar-logo" data-text="DOOD">DOOD</h1>
        <p class="ar-status" data-slot="status" role="status" aria-live="polite"></p>
        <div class="ar-choices" data-slot="choices"></div>
        <section class="ar-card" data-slot="side-0"></section>
        <section class="ar-card" data-slot="side-1"></section>
        <div class="ar-controls">
          <select data-slot="mode" aria-label="Opponent"></select>
          <button type="button" data-slot="new-game">New</button>
          <button type="button" data-slot="undo">Undo</button>
        </div>
        <div class="ar-term"><ol data-slot="log"></ol></div>
      </aside>
    </div>`,

  renderSide(el, info) {
    const owned = info.supply.dog + info.onBoard.dog;
    el.innerHTML = `
      <header><span class="ar-tag">${info.name}${info.isBot ? ' · CPU' : ''}</span>
        <span class="ar-flag">${info.thinking ? 'COMPUTING' : info.isTurn ? '▶ TURN' : ''}</span></header>
      <div class="ar-counters"></div>
      <div class="ar-meter" aria-label="Dogs owned ${owned} of 8">
        ${Array.from({ length: 8 }, (_, i) => `<i class="${i < owned ? 'on' : ''}"></i>`).join('')}
      </div>`;
    const counters = el.querySelector('.ar-counters')!;
    for (const kind of ['pup', 'dog'] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ar-counter';
      b.disabled = !info.canPick || info.supply[kind] === 0;
      b.setAttribute('aria-pressed', String(info.canPick && info.selected === kind));
      b.setAttribute('aria-label', `${kind}, ${info.supply[kind]} left`);
      b.innerHTML = `<span class="ar-kind">${kind.toUpperCase()}</span><span class="ar-num">${pad(info.supply[kind])}</span>`;
      b.prepend(pieceElement({ owner: info.player, kind }));
      b.addEventListener('click', () => info.pick(kind));
      counters.append(b);
    }
  },

  renderLog(el, lines) {
    el.replaceChildren(
      ...lines.slice(-9).map((t) => {
        const li = document.createElement('li');
        li.textContent = `> ${t.trim().toUpperCase()}`;
        return li;
      }),
    );
  },

  motion: {
    place: (_ctx, el) =>
      lifted(el, () =>
        play(
          el,
          [
            { transform: 'scale(1.9)', opacity: 0, filter: 'brightness(3) blur(2px)' },
            { transform: 'scale(0.92)', opacity: 1, filter: 'brightness(1.6) blur(0)', offset: 0.7 },
            { transform: 'none', filter: 'none' },
          ],
          { duration: 200, easing: 'cubic-bezier(.2,.9,.3,1)' },
        ),
      ),

    push: async (ctx, origin, kind, anyFell) => {
      const { x, y } = ctx.center(origin);
      const s = ctx.cellSize();
      const wave = spawn(ctx, `ar-wave ${kind}`, x, y, s);
      const tasks = [
        removeAfter(
          wave,
          play(wave, [{ transform: 'scale(0.6)', opacity: 1 }, { transform: 'scale(3.1)', opacity: 0 }], {
            duration: 280,
            easing: 'cubic-bezier(.1,.8,.3,1)',
          }),
        ),
      ];
      if (anyFell) {
        tasks.push(
          play(
            ctx.board,
            [
              { transform: 'none' },
              { transform: 'translate(-6px, 3px)' },
              { transform: 'translate(5px, -4px)' },
              { transform: 'translate(-3px, -2px)' },
              { transform: 'translate(2px, 2px)' },
              { transform: 'none' },
            ],
            { duration: 260, easing: 'linear' },
          ),
        );
      }
      await Promise.all(tasks);
    },

    slide: (_ctx, el, dx, dy) =>
      lifted(el, () =>
        play(
          el,
          [
            { transform: `translate(${dx}px, ${dy}px)`, filter: 'blur(2px) brightness(1.8)' },
            { transform: 'none', filter: 'none' },
          ],
          { duration: 150, easing: 'cubic-bezier(.2,.9,.3,1)' },
        ),
      ),

    fall: (ctx, ghost, [dr, dc]) => {
      const s = ctx.cellSize();
      return play(
        ghost,
        [
          { transform: 'none', opacity: 1, filter: 'brightness(2)' },
          { transform: `translate(${dc * s * 2.5}px, ${dr * s * 2.5}px) scale(${dc ? 1.6 : 0.5}, ${dr ? 1.6 : 0.5})`, opacity: 0, filter: 'brightness(3) blur(3px)' },
        ],
        { duration: 240, easing: 'cubic-bezier(.5,0,.9,.5)' },
      );
    },

    score: async (ctx, ghosts, cells, target) => {
      // A beam fires through the line, the pieces blink, then zap to the HUD.
      const a = ctx.center(cells[0]!);
      const b = ctx.center(cells[cells.length - 1]!);
      const beam = document.createElement('div');
      beam.className = 'fx-item ar-beam';
      const len = Math.hypot(b.x - a.x, b.y - a.y) + ctx.cellSize() * 0.8;
      beam.style.left = `${(a.x + b.x) / 2 - len / 2}px`;
      beam.style.top = `${(a.y + b.y) / 2 - 3}px`;
      beam.style.width = `${len}px`;
      beam.style.transform = `rotate(${Math.atan2(b.y - a.y, b.x - a.x)}rad)`;
      ctx.fx.append(beam);
      const rot = beam.style.transform;
      await Promise.all([
        removeAfter(
          beam,
          play(beam, [{ transform: `${rot} scaleX(0)`, opacity: 1 }, { transform: `${rot} scaleX(1)`, opacity: 1, offset: 0.4 }, { transform: `${rot} scaleX(1)`, opacity: 0 }], {
            duration: 420,
          }),
        ),
        ...ghosts.map((g) => play(g, [{ opacity: 1 }, { opacity: 0.2 }, { opacity: 1 }, { opacity: 0.2 }, { opacity: 1 }], { duration: 360, easing: 'steps(5)' })),
      ]);
      await Promise.all(
        ghosts.map((g, i) => {
          const dx = target.x - (g.offsetLeft + g.offsetWidth / 2);
          const dy = target.y - (g.offsetTop + g.offsetHeight / 2);
          return play(
            g,
            [
              { transform: 'none', opacity: 1, filter: 'brightness(2)' },
              { transform: `translate(${dx}px, ${dy}px) scale(0.3)`, opacity: 0.2, filter: 'brightness(3) blur(2px)' },
            ],
            { duration: 180, delay: i * 50, easing: 'cubic-bezier(.6,0,.9,.4)', fill: 'forwards' },
          );
        }),
      );
    },

    win: async (ctx, cells) => {
      await Promise.all([
        play(
          ctx.board,
          [
            { filter: 'none', transform: 'none' },
            { filter: 'hue-rotate(90deg) brightness(1.6)', transform: 'translate(-4px,0) skewX(-2deg)' },
            { filter: 'hue-rotate(-60deg) brightness(1.3)', transform: 'translate(4px,0) skewX(2deg)' },
            { filter: 'none', transform: 'none' },
          ],
          { duration: 420, iterations: 2, easing: 'steps(4)' },
        ),
        ...cells.map((c, i) =>
          play(ctx.cell(c), [{ boxShadow: '0 0 0 0 #fff' }, { boxShadow: '0 0 30px 8px #fff' }, { boxShadow: '0 0 0 0 #fff' }], {
            duration: 500,
            delay: i * 80,
          }),
        ),
      ]);
    },
  },
};
