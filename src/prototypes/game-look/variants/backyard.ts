// PROTOTYPE variant A: "Backyard". Warm, playful, bouncy. Single column with
// the opponent's kennel above the lawn and yours below it.
import type { Piece } from '../../../engine';
import { lifted, play, removeAfter, spawn, wait } from './fx';
import type { Variant } from './types';

const DOG_SVG = `
<svg viewBox="0 0 100 100" aria-hidden="true">
  <ellipse class="ear" cx="22" cy="46" rx="13" ry="24" transform="rotate(18 22 46)"/>
  <ellipse class="ear" cx="78" cy="46" rx="13" ry="24" transform="rotate(-18 78 46)"/>
  <circle class="coat" cx="50" cy="50" r="33"/>
  <rect class="collar" x="26" y="76" width="48" height="9" rx="4.5"/>
  <circle class="tag" cx="50" cy="88" r="6"/>
  <ellipse class="muzzle" cx="50" cy="63" rx="16" ry="12"/>
  <circle class="eye" cx="38" cy="45" r="4.5"/><circle class="eye" cx="62" cy="45" r="4.5"/>
  <ellipse class="nose" cx="50" cy="58" rx="6.5" ry="4.5"/>
</svg>`;

const PUP_SVG = `
<svg viewBox="0 0 100 100" aria-hidden="true">
  <ellipse class="ear" cx="20" cy="40" rx="11" ry="17" transform="rotate(30 20 40)"/>
  <ellipse class="ear" cx="80" cy="40" rx="11" ry="17" transform="rotate(-30 80 40)"/>
  <circle class="coat" cx="50" cy="54" r="34"/>
  <ellipse class="muzzle" cx="50" cy="68" rx="14" ry="10"/>
  <circle class="eye" cx="37" cy="50" r="6.5"/><circle class="eye" cx="63" cy="50" r="6.5"/>
  <circle class="shine" cx="39" cy="48" r="2"/><circle class="shine" cx="65" cy="48" r="2"/>
  <ellipse class="nose" cx="50" cy="63" rx="5" ry="3.5"/>
</svg>`;

const PAW_SVG = `
<svg class="bot-cursor-icon by-paw" viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">
  <ellipse cx="20" cy="26" rx="9" ry="7.5"/>
  <ellipse cx="9" cy="16" rx="4" ry="5"/><ellipse cx="16" cy="10" rx="4" ry="5"/>
  <ellipse cx="24" cy="10" rx="4" ry="5"/><ellipse cx="31" cy="16" rx="4" ry="5"/>
</svg>`;

function pieceElement(piece: Piece): HTMLElement {
  const el = document.createElement('span');
  el.className = `piece ${piece.kind} p${piece.owner}`;
  el.innerHTML = piece.kind === 'dog' ? DOG_SVG : PUP_SVG;
  return el;
}

const BONE = `<svg viewBox="0 0 24 12" aria-hidden="true"><path d="M5 2a3 3 0 0 0-3 3 3 3 0 0 0 3 3h0a3 3 0 0 0 3 2h8a3 3 0 0 0 3-2h0a3 3 0 0 0 3-3 3 3 0 0 0-3-3 3 3 0 0 0-3 2H8a3 3 0 0 0-3-2z"/></svg>`;

export const backyard: Variant = {
  key: 'A',
  name: 'Backyard',
  className: 'v-backyard',
  playerNames: { 0: 'Biscuit', 1: 'Cocoa' },
  cursor: { svg: PAW_SVG, tipX: 20, tipY: 22 },
  pieceElement,

  template: () => `
    <div class="by-shell">
      <header class="by-top">
        <h1 class="by-logo">dood<span>!</span></h1>
        <div class="by-menu">
          <select data-slot="mode" aria-label="Opponent"></select>
          <button type="button" data-slot="new-game">New game</button>
          <button type="button" data-slot="undo">Undo</button>
        </div>
      </header>
      <section class="by-kennel" data-slot="side-1"></section>
      <div class="by-bubble">
        <p data-slot="status" role="status" aria-live="polite"></p>
        <div class="by-choices" data-slot="choices"></div>
      </div>
      <div class="by-fence"><div class="board" data-slot="board"></div></div>
      <section class="by-kennel" data-slot="side-0"></section>
      <details class="by-log"><summary>What happened</summary><ol data-slot="log"></ol></details>
    </div>`,

  renderSide(el, info) {
    const owned = info.supply.dog + info.onBoard.dog;
    el.innerHTML = `
      <div class="by-kennel-head">
        <span class="by-name">${info.name}${info.isBot ? ' <small>(bot)</small>' : ''}</span>
        <span class="by-turn">${info.thinking ? 'sniffing around…' : info.isTurn ? 'your go!' : ''}</span>
      </div>
      <div class="by-kennel-body">
        <div class="by-picks"></div>
        <div class="by-bones" title="Dogs owned: ${owned} of 8">
          ${Array.from({ length: 8 }, (_, i) => `<span class="${i < owned ? 'on' : ''}">${BONE}</span>`).join('')}
        </div>
      </div>`;
    const picks = el.querySelector('.by-picks')!;
    for (const kind of ['pup', 'dog'] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'by-pick';
      b.disabled = !info.canPick || info.supply[kind] === 0;
      b.setAttribute('aria-pressed', String(info.canPick && info.selected === kind));
      b.setAttribute('aria-label', `${kind}, ${info.supply[kind]} left`);
      b.append(pieceElement({ owner: info.player, kind }));
      const n = document.createElement('b');
      n.textContent = `×${info.supply[kind]}`;
      b.append(n);
      b.addEventListener('click', () => info.pick(kind));
      picks.append(b);
    }
  },

  motion: {
    place: (_ctx, el) =>
      lifted(el, () =>
        play(
          el,
          [
            { transform: 'translateY(-70%) scale(0.9, 1.1)', opacity: 0 },
            { transform: 'translateY(0) scale(1.18, 0.78)', opacity: 1, offset: 0.55 },
            { transform: 'translateY(-8%) scale(0.94, 1.06)', offset: 0.78 },
            { transform: 'none' },
          ],
          { duration: 460, easing: 'ease-out' },
        ),
      ),

    push: async (ctx, origin) => {
      const { x, y } = ctx.center(origin);
      const size = ctx.cellSize();
      const ring = spawn(ctx, 'by-boing', x, y, size);
      const puffs = [0, 1, 2, 3, 4, 5].map((i) => {
        const p = spawn(ctx, 'by-puff', x, y, size * 0.22);
        const a = (i / 6) * Math.PI * 2 + 0.4;
        return removeAfter(
          p,
          play(
            p,
            [
              { transform: 'translate(0,0) scale(0.4)', opacity: 0.9 },
              { transform: `translate(${Math.cos(a) * size * 0.8}px, ${Math.sin(a) * size * 0.8}px) scale(1)`, opacity: 0 },
            ],
            { duration: 420, easing: 'cubic-bezier(.2,.7,.3,1)' },
          ),
        );
      });
      await Promise.all([
        removeAfter(ring, play(ring, [{ transform: 'scale(0.4)', opacity: 0.6 }, { transform: 'scale(2.6)', opacity: 0 }], { duration: 420, easing: 'ease-out' })),
        ...puffs,
      ]);
    },

    slide: (_ctx, el, dx, dy) =>
      lifted(el, () =>
        play(
          el,
          [
            { transform: `translate(${dx}px, ${dy}px)` },
            { transform: `translate(${dx * 0.5}px, ${dy * 0.5}px) translateY(-14%) rotate(${dx > 0 ? -8 : 8}deg)`, offset: 0.45 },
            { transform: 'none' },
          ],
          { duration: 420, easing: 'cubic-bezier(.34,1.56,.64,1)' },
        ),
      ),

    fall: (ctx, ghost, [dr, dc]) => {
      const s = ctx.cellSize();
      return play(
        ghost,
        [
          { transform: 'none', opacity: 1 },
          { transform: `translate(${dc * s * 0.9}px, ${dr * s * 0.9 - s * 0.5}px) rotate(${dc * 25 || 20}deg)`, opacity: 1, offset: 0.35 },
          { transform: `translate(${dc * s * 1.6}px, ${dr * s + s * 2.2}px) rotate(${dc * 120 || 90}deg) scale(0.7)`, opacity: 0 },
        ],
        { duration: 720, easing: 'cubic-bezier(.3,0,.7,1)' },
      );
    },

    score: async (_ctx, ghosts, _cells, target) => {
      // Happy hop in place, then a leaping arc home to the kennel.
      await Promise.all(
        ghosts.map((g, i) =>
          play(
            g,
            [{ transform: 'none' }, { transform: 'translateY(-30%) scale(1.15)' }, { transform: 'none' }],
            { duration: 320, delay: i * 80, easing: 'ease-out' },
          ),
        ),
      );
      await Promise.all(
        ghosts.map((g, i) => {
          const r = g.getBoundingClientRect();
          const parent = g.offsetParent!.getBoundingClientRect();
          const dx = target.x - (r.left - parent.left + r.width / 2);
          const dy = target.y - (r.top - parent.top + r.height / 2);
          return play(
            g,
            [
              { transform: 'none', opacity: 1 },
              { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 80}px) rotate(180deg) scale(0.9)`, opacity: 1, offset: 0.5 },
              { transform: `translate(${dx}px, ${dy}px) rotate(360deg) scale(0.4)`, opacity: 0 },
            ],
            { duration: 620, delay: i * 70, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' },
          );
        }),
      );
    },

    win: async (ctx, cells) => {
      const size = ctx.cellSize();
      const bounces = cells.map((c, i) => {
        const piece = ctx.cell(c).querySelector('.piece');
        return piece
          ? play(
              piece,
              [{ transform: 'none' }, { transform: 'translateY(-30%) scale(1.1)' }, { transform: 'none' }],
              { duration: 380, delay: i * 90, iterations: 3, easing: 'ease-in-out' },
            )
          : Promise.resolve();
      });
      const { x, y } = ctx.center(cells[1] ?? cells[0] ?? 14);
      const confetti = Array.from({ length: 28 }, (_, i) => {
        const bit = spawn(ctx, `by-confetti c${i % 4}`, x, y, size * 0.18);
        const a = Math.random() * Math.PI * 2;
        const d = size * (1.5 + Math.random() * 2);
        return removeAfter(
          bit,
          play(
            bit,
            [
              { transform: 'translate(0,0) rotate(0)', opacity: 1 },
              { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d - size}px) rotate(${Math.random() * 720}deg)`, opacity: 1, offset: 0.6 },
              { transform: `translate(${Math.cos(a) * d * 1.1}px, ${Math.sin(a) * d + size * 1.5}px) rotate(${Math.random() * 900}deg)`, opacity: 0 },
            ],
            { duration: 1400 + Math.random() * 400, easing: 'cubic-bezier(.2,.6,.4,1)' },
          ),
        );
      });
      await Promise.all([...bounces, ...confetti, wait(200)]);
    },
  },
};
