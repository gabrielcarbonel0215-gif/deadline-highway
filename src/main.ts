import './styles/main.css';
import { GameEngine } from './core/GameEngine';
import { UIManager } from './ui/UIManager';

const canvasHost = document.getElementById('game-canvas-host');
const uiRoot = document.getElementById('ui-root');
const bootCurtain = document.getElementById('boot-curtain');

if (canvasHost && uiRoot) {
  // Let browser paint the instant boot curtain on frame 0 before heavy WebGL init runs
  requestAnimationFrame(() => {
    const engine = new GameEngine(canvasHost);
    new UIManager(engine, uiRoot);

    engine.onBootReady(() => {
      if (!bootCurtain) return;
      bootCurtain.classList.add('fade-out');
      window.setTimeout(() => {
        bootCurtain.remove();
      }, 480);
    });

    // Clean up on page unload
    window.addEventListener('beforeunload', () => engine.dispose());
  });
}
