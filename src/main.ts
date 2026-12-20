import './styles/main.css';
import { GameEngine } from './core/GameEngine';
import { UIManager } from './ui/UIManager';

const canvasHost = document.getElementById('game-canvas-host');
const uiRoot = document.getElementById('ui-root');

if (canvasHost && uiRoot) {
  const engine = new GameEngine(canvasHost);
  new UIManager(engine, uiRoot);

  // Clean up on page unload
  window.addEventListener('beforeunload', () => engine.dispose());
}
