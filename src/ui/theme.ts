import type { Piece, Player } from '../engine';

/** Player identities. Player 0 moves first. */
export const PLAYER_NAMES: Record<Player, string> = { 0: 'Biscuit', 1: 'Cocoa' };

const DOG_SVG = `
<svg class="size-full overflow-visible [filter:drop-shadow(0_3px_0_rgba(0,0,0,0.18))]" viewBox="0 0 100 100" aria-hidden="true">
  <ellipse class="fill-(--ear)" cx="22" cy="46" rx="13" ry="24" transform="rotate(18 22 46)"/>
  <ellipse class="fill-(--ear)" cx="78" cy="46" rx="13" ry="24" transform="rotate(-18 78 46)"/>
  <circle class="fill-(--coat)" cx="50" cy="50" r="33"/>
  <rect class="fill-(--collar)" x="26" y="76" width="48" height="9" rx="4.5"/>
  <circle class="fill-[#ffd166]" cx="50" cy="88" r="6"/>
  <ellipse class="fill-(--muzzle)" cx="50" cy="63" rx="16" ry="12"/>
  <circle class="fill-[#1f140c]" cx="38" cy="45" r="4.5"/><circle class="fill-[#1f140c]" cx="62" cy="45" r="4.5"/>
  <ellipse class="fill-[#1f140c]" cx="50" cy="58" rx="6.5" ry="4.5"/>
</svg>`;

const PUP_SVG = `
<svg class="size-full overflow-visible [filter:drop-shadow(0_3px_0_rgba(0,0,0,0.18))]" viewBox="0 0 100 100" aria-hidden="true">
  <ellipse class="fill-(--ear)" cx="20" cy="40" rx="11" ry="17" transform="rotate(30 20 40)"/>
  <ellipse class="fill-(--ear)" cx="80" cy="40" rx="11" ry="17" transform="rotate(-30 80 40)"/>
  <circle class="fill-(--coat)" cx="50" cy="54" r="34"/>
  <ellipse class="fill-(--muzzle)" cx="50" cy="68" rx="14" ry="10"/>
  <circle class="fill-[#1f140c]" cx="37" cy="50" r="6.5"/><circle class="fill-[#1f140c]" cx="63" cy="50" r="6.5"/>
  <circle class="fill-white" cx="39" cy="48" r="2"/><circle class="fill-white" cx="65" cy="48" r="2"/>
  <ellipse class="fill-[#1f140c]" cx="50" cy="63" rx="5" ry="3.5"/>
</svg>`;

const KIND_SIZE = { dog: 'size-[88%]', pup: 'size-[66%]' } as const;

const COATS: Record<Player, string> = {
  0: '[--coat:#f2c46d] [--ear:#c98a2e] [--muzzle:#fff1d6] [--collar:#d94b3d]',
  1: '[--coat:#6b4430] [--ear:#3e2619] [--muzzle:#d9b99b] [--collar:#2a9d8f]',
};

/** A pup or dog face token, coloured per player through CSS custom properties. */
export function pieceElement(piece: Piece): HTMLElement {
  const el = document.createElement('span');
  el.dataset.piece = piece.kind;
  el.className = `pointer-events-none relative grid place-items-center select-none ${KIND_SIZE[piece.kind]} ${COATS[piece.owner]}`;
  el.innerHTML = piece.kind === 'dog' ? DOG_SVG : PUP_SVG;
  return el;
}

export const BONE_SVG = `<svg class="inline h-[9px] w-[18px] fill-line align-baseline group-data-on:fill-hi max-phone:h-[7px] max-phone:w-[14px]" viewBox="0 0 24 12" aria-hidden="true"><path d="M5 2a3 3 0 0 0-3 3 3 3 0 0 0 3 3h0a3 3 0 0 0 3 2h8a3 3 0 0 0 3-2h0a3 3 0 0 0 3-3 3 3 0 0 0-3-3 3 3 0 0 0-3 2H8a3 3 0 0 0-3-2z"/></svg>`;

export interface CursorSpec {
  svg: string;
  /** Point inside the icon (px) that lands on the target. */
  tipX: number;
  tipY: number;
}

/** The bot's "hand": a paw that pats around the board while it thinks. */
export const PAW_CURSOR: CursorSpec = {
  svg: `
<svg class="block origin-[20px_22px] fill-p1 stroke-white stroke-[1.5] [filter:drop-shadow(0_2px_2px_rgba(0,0,0,0.35))] group-data-[player=0]:fill-p0 motion-safe:group-not-data-tapping:animate-pat motion-safe:group-data-tapping:animate-tap" viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">
  <ellipse cx="20" cy="26" rx="9" ry="7.5"/>
  <ellipse cx="9" cy="16" rx="4" ry="5"/><ellipse cx="16" cy="10" rx="4" ry="5"/>
  <ellipse cx="24" cy="10" rx="4" ry="5"/><ellipse cx="31" cy="16" rx="4" ry="5"/>
</svg>`,
  tipX: 20,
  tipY: 22,
};
