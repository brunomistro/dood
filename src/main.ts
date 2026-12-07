import './style.css';
import { GameController } from './ui/controller';
import { mountView } from './ui/view';

mountView(document.querySelector<HTMLElement>('#app')!, new GameController());
