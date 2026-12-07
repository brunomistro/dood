// PROTOTYPE variant C: "Ink & Paper". Calm, editorial, precise. A headline
// states the situation, the board is a ruled grid with printed coordinates, the
// supplies are a ledger under the board, and the move list is a scoresheet.
import type { Piece } from '../../../engine';
import { lifted, play, removeAfter, spawn } from './fx';
import type { FxContext, Variant } from './types';

const PAW = `<g class="paw"><ellipse cx="50" cy="60" rx="15" ry="12"/><ellipse cx="31" cy="44" rx="6" ry="8"/><ellipse cx="43" cy="34" rx="6" ry="8"/><ellipse cx="57" cy="34" rx="6" ry="8"/><ellipse cx="69" cy="44" rx="6" ry="8"/></g>`;

function pieceElement(piece: Piece): HTMLElement {
  const el = document.createElement('span');
  el.className = `piece ${piece.kind} p${piece.owner}`;
  el.innerHTML =
    piece.kind === 'dog'
      ? `<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="disc" cx="50" cy="50" r="44"/><circle class="rim" cx="50" cy="50" r="37"/>${PAW}</svg>`
      : `<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="ring" cx="50" cy="50" r="40"/>${PAW}</svg>`;
  return el;
}

const NIB = `
<svg class="bot-cursor-icon pp-nib" viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
  <path d="M3 33 L9 19 L25 3 L33 11 L17 27 Z"/><path class="slit" d="M3 33 L13 23"/><circle class="hole" cx="14" cy="22" r="2"/>
</svg>`;

/** An SVG overlay the size of the board, for strokes drawn across cells. */
function svgLayer(ctx: FxContext): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'fx-item pp-ink');
  svg.setAttribute('width', String(ctx.board.clientWidth));
  svg.setAttribute('height', String(ctx.board.clientHeight));
  svg.style.left = '0';
  svg.style.top = '0';
  ctx.fx.append(svg);
  return svg;
}

function stroke(svg: SVGSVGElement, d: string, cls: string): SVGPathElement {
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', d);
  p.setAttribute('class', cls);
  svg.append(p);
  const len = p.getTotalLength();
  p.style.strokeDasharray = String(len);
  p.style.strokeDashoffset = String(len);
  return p;
}

const draw = (p: SVGPathElement, duration: number, delay = 0) =>
  play(p, [{ strokeDashoffset: p.style.strokeDashoffset }, { strokeDashoffset: '0' }], {
    duration,
    delay,
    easing: 'cubic-bezier(.6,0,.3,1)',
    fill: 'forwards',
  });

export const paper: Variant = {
  key: 'C',
  name: 'Ink & Paper',
  className: 'v-paper',
  playerNames: { 0: 'Vermilion', 1: 'Indigo' },
  cursor: { svg: NIB, tipX: 3, tipY: 33 },
  pieceElement,

  template: () => `
    <div class="pp-shell">
      <header class="pp-mast">
        <h1>dood</h1>
        <nav class="pp-nav">
          <label>vs <select data-slot="mode"></select></label>
          <button type="button" data-slot="new-game">new game</button>
          <button type="button" data-slot="undo">undo</button>
        </nav>
      </header>
      <main class="pp-main">
        <div class="pp-play">
          <h2 class="pp-head" data-slot="status" role="status" aria-live="polite"></h2>
          <div class="pp-choices" data-slot="choices"></div>
          <div class="pp-figure">
            <div class="pp-cols" aria-hidden="true">${'ABCDEF'.split('').map((c) => `<span>${c}</span>`).join('')}</div>
            <div class="pp-rows" aria-hidden="true">${[1, 2, 3, 4, 5, 6].map((r) => `<span>${r}</span>`).join('')}</div>
            <div class="board" data-slot="board"></div>
          </div>
          <div class="pp-ledger">
            <section class="pp-side" data-slot="side-0"></section>
            <section class="pp-side" data-slot="side-1"></section>
          </div>
        </div>
        <aside class="pp-sheet">
          <h3>Scoresheet</h3>
          <ol data-slot="log"></ol>
        </aside>
      </main>
    </div>`,

  renderSide(el, info) {
    const owned = info.supply.dog + info.onBoard.dog;
    el.innerHTML = `
      <div class="pp-who"><span class="pp-swatch"></span>${info.name}${info.isBot ? ' <em>(bot)</em>' : ''}
        ${info.thinking ? '<span class="pp-think">considering…</span>' : ''}</div>
      <div class="pp-picks"></div>
      <div class="pp-owned">${owned}<small>/8 dogs</small></div>`;
    const picks = el.querySelector('.pp-picks')!;
    for (const kind of ['pup', 'dog'] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pp-pick';
      b.disabled = !info.canPick || info.supply[kind] === 0;
      b.setAttribute('aria-pressed', String(info.canPick && info.selected === kind));
      b.append(pieceElement({ owner: info.player, kind }));
      b.append(document.createTextNode(` ${info.supply[kind]} ${kind}${info.supply[kind] === 1 ? '' : 's'}`));
      b.addEventListener('click', () => info.pick(kind));
      picks.append(b);
    }
  },

  renderLog(el, lines) {
    // Group lines into numbered moves: a top-level line starts a move, indented lines annotate it.
    const moves: { head: string; notes: string[] }[] = [];
    for (const line of lines) {
      if (line.startsWith('  ') && moves.length) moves[moves.length - 1]!.notes.push(line.trim());
      else moves.push({ head: line, notes: [] });
    }
    el.replaceChildren(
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
    el.parentElement?.scrollTo({ top: el.parentElement.scrollHeight });
  },

  motion: {
    place: async (ctx, el, index) => {
      const { x, y } = ctx.center(index);
      const blot = spawn(ctx, `pp-blot p${el.classList.contains('p0') ? 0 : 1}`, x, y, ctx.cellSize() * 0.9);
      await Promise.all([
        lifted(el, () =>
          play(
            el,
            [
              { transform: 'scale(1.3) rotate(-8deg)', opacity: 0 },
              { transform: 'scale(0.97) rotate(1deg)', opacity: 1, offset: 0.65 },
              { transform: 'none' },
            ],
            { duration: 340, easing: 'cubic-bezier(.3,0,.2,1)' },
          ),
        ),
        removeAfter(blot, play(blot, [{ transform: 'scale(0.7)', opacity: 0.35 }, { transform: 'scale(1.45)', opacity: 0 }], { duration: 650, delay: 180, easing: 'ease-out' })),
      ]);
    },

    push: async () => {},

    slide: (_ctx, el, dx, dy) =>
      lifted(el, () =>
        play(el, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
          duration: 340,
          easing: 'cubic-bezier(.65,0,.35,1)',
        }),
      ),

    fall: (ctx, ghost, [dr, dc]) => {
      const s = ctx.cellSize();
      return play(
        ghost,
        [
          { transform: 'none', opacity: 1 },
          { transform: `translate(${dc * s}px, ${dr * s}px)`, opacity: 0 },
        ],
        { duration: 420, easing: 'cubic-bezier(.5,0,.75,0)' },
      );
    },

    score: async (ctx, ghosts, cells, target) => {
      // Strike the line through like a crossed-out entry, then file the pieces away.
      const svg = svgLayer(ctx);
      const a = ctx.center(cells[0]!);
      const b = ctx.center(cells[cells.length - 1]!);
      const ext = ctx.cellSize() * 0.45;
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const ex = Math.cos(ang) * ext;
      const ey = Math.sin(ang) * ext;
      const line = stroke(svg, `M${a.x - ex} ${a.y - ey} L${b.x + ex} ${b.y + ey}`, 'pp-strike');
      try {
        await draw(line, cells.length > 1 ? 380 : 200);
        await Promise.all(
          ghosts.map((g, i) => {
            const dx = target.x - (g.offsetLeft + g.offsetWidth / 2);
            const dy = target.y - (g.offsetTop + g.offsetHeight / 2);
            return play(
              g,
              [
                { transform: 'none', opacity: 1 },
                { transform: `translate(${dx}px, ${dy}px) scale(0.45)`, opacity: 0 },
              ],
              { duration: 520, delay: i * 60, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' },
            );
          }),
        );
        await play(svg, [{ opacity: 1 }, { opacity: 0 }], { duration: 200 });
      } finally {
        svg.remove();
      }
    },

    win: async (ctx, cells) => {
      // Circle the winning line by hand; the stroke stays until the next game.
      const svg = svgLayer(ctx);
      const pts = cells.map((c) => ctx.center(c));
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      const s = ctx.cellSize();
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
      const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      const rx = (Math.max(...xs) - Math.min(...xs)) / 2 + s * 0.62;
      const ry = (Math.max(...ys) - Math.min(...ys)) / 2 + s * 0.62;
      const ring = stroke(
        svg,
        `M${cx + rx} ${cy} A${rx} ${ry} 0 1 1 ${cx + rx * 0.98} ${cy - ry * 0.2} L${cx + rx * 1.05} ${cy - ry * 0.35}`,
        'pp-circle',
      );
      await draw(ring, 900);
    },
  },
};
