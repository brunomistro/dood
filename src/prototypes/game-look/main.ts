// PROTOTYPE harness: "What should dood look and move like?"
// Three variants of the game screen behind the picker. Open /prototypes/game-look/.
// Isolated from production: nothing outside src/prototypes imports from here.
import './base.css';
import './picker.css';
import { GameController } from '../../ui/controller';
import { mountPicker } from './picker';
import { VARIANTS } from './variants';
import { mountView } from './view';

const root = document.querySelector<HTMLElement>('#app')!;
// One game shared by every variant, so they can be compared on the same position.
const game = new GameController();
let dispose: (() => void) | null = null;

mountPicker(
  VARIANTS.map((v) => v.name),
  (i) => {
    dispose?.();
    dispose = mountView(root, game, VARIANTS[i]!, { replayLastMove: true });
  },
);
