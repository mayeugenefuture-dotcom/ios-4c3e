/**
 * 入口：创建 SceneManager，注册标题 / 选关 / 战斗场景，启动标题场景。
 */
import { installWiring } from './app/wiring';
import { appEvents } from './core/events';
import { SceneManager } from './core/scene';
import { BattleScene } from './ui/battleScene';
import { LevelSelectScene } from './ui/levelSelectScene';
import { SCENE } from './ui/nav';
import { TitleScene } from './ui/titleScene';

export type { Scene } from './core/scene';
export { SceneManager } from './core/scene';

function boot(): void {
  const canvas = document.getElementById('game');
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('canvas#game not found');
  // 接入真实存档（src/save）与音效（src/audio）；首次手势解锁音频
  installWiring(window);
  const manager = new SceneManager(canvas, { barColor: '#1a0f08' });
  manager
    .register(SCENE.title, () => new TitleScene())
    .register(SCENE.levelSelect, () => new LevelSelectScene())
    .register(SCENE.battle, () => new BattleScene());
  appEvents.on('scene:change', ({ name, params }) => manager.goto(name, params));
  manager.goto(SCENE.title);
  manager.start();
}

boot();
