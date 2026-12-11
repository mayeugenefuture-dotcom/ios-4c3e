/**
 * 入口：创建 SceneManager 并显示标题占位场景。
 * UI 子任务会在 src/ui/ 下实现真正的场景，并在此注册。
 */
import { appEvents } from './core/events';
import { SceneManager, type Scene } from './core/scene';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from './core/types';

export type { Scene } from './core/scene';
export { SceneManager } from './core/scene';

/** 标题占位场景 */
class TitlePlaceholderScene implements Scene {
  private t = 0;
  private lastTap: { x: number; y: number } | null = null;

  update(dt: number): void {
    this.t += dt;
  }

  render(ctx: CanvasRenderingContext2D): void {
    const g = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    g.addColorStop(0, '#ffcf73');
    g.addColorStop(1, '#e8743b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const bob = Math.sin(this.t * 2) * 6;
    ctx.font = 'bold 96px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#6b2e10';
    ctx.strokeText('美食守卫战', LOGICAL_WIDTH / 2, 300 + bob);
    ctx.fillStyle = '#fff6e0';
    ctx.fillText('美食守卫战', LOGICAL_WIDTH / 2, 300 + bob);

    ctx.font = '32px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#6b2e10';
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(this.t * 3);
    ctx.fillText('Food Guard War · 开发中', LOGICAL_WIDTH / 2, 430);
    ctx.globalAlpha = 1;

    if (this.lastTap) {
      ctx.beginPath();
      ctx.arc(this.lastTap.x, this.lastTap.y, 18, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fill();
    }
  }

  onPointerDown(x: number, y: number): void {
    this.lastTap = { x, y };
  }
}

function boot(): void {
  const canvas = document.getElementById('game');
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('canvas#game not found');
  const manager = new SceneManager(canvas);
  manager.register('title', () => new TitlePlaceholderScene());
  appEvents.on('scene:change', ({ name, params }) => manager.goto(name, params));
  manager.goto('title');
  manager.start();
}

boot();
