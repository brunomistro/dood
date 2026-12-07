import './style.css';
import { GameController } from './ui/controller';
import { mountView } from './ui/view';

const game = new GameController();

if (import.meta.env.DEV) {
  // Dev-only stress data: ?data=worst | won | empty. Tree-shaken out of production builds.
  const { FIXTURES, applyFixture, mountFixtureToggle } = await import('./dev/fixtures');
  const requested = new URLSearchParams(location.search).get('data');
  const fixture = FIXTURES.find((f) => f === requested) ?? 'demo';
  applyFixture(game, fixture);
  mountFixtureToggle(fixture);
}

mountView(document.querySelector<HTMLElement>('#app')!, game);
