import type { Piece, Player } from '../engine';

/** Player identities. Player 0 moves first. */
export const PLAYER_NAMES: Record<Player, string> = { 0: 'Biscuit', 1: 'Cocoa' };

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

/** A pup or dog face token, coloured per player through CSS custom properties. */
export function pieceElement(piece: Piece): HTMLElement {
  const el = document.createElement('span');
  el.className = `piece ${piece.kind} p${piece.owner}`;
  el.innerHTML = piece.kind === 'dog' ? DOG_SVG : PUP_SVG;
  return el;
}

export const BONE_SVG = `<svg viewBox="0 0 24 12" aria-hidden="true"><path d="M5 2a3 3 0 0 0-3 3 3 3 0 0 0 3 3h0a3 3 0 0 0 3 2h8a3 3 0 0 0 3-2h0a3 3 0 0 0 3-3 3 3 0 0 0-3-3 3 3 0 0 0-3 2H8a3 3 0 0 0-3-2z"/></svg>`;

export interface CursorSpec {
  svg: string;
  /** Point inside the icon (px) that lands on the target. */
  tipX: number;
  tipY: number;
}

/** The bot's "hand": a paw that pats around the board while it thinks. */
export const PAW_CURSOR: CursorSpec = {
  svg: `
<svg class="bot-cursor-icon paw" viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">
  <ellipse cx="20" cy="26" rx="9" ry="7.5"/>
  <ellipse cx="9" cy="16" rx="4" ry="5"/><ellipse cx="16" cy="10" rx="4" ry="5"/>
  <ellipse cx="24" cy="10" rx="4" ry="5"/><ellipse cx="31" cy="16" rx="4" ry="5"/>
</svg>`,
  tipX: 20,
  tipY: 22,
};
