/**
 * 菜单场景的背景：暖色渐变 + 斜向格纹桌布 + 漂浮的小食物装饰。
 */
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../core/types';
import { fillCircle, starPath } from './shapes';

export function drawMenuBackground(ctx: CanvasRenderingContext2D, t: number): void {
  const g = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
  g.addColorStop(0, '#ffe2a0');
  g.addColorStop(1, '#ff9f5a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // 缓慢移动的格纹
  ctx.save();
  ctx.globalAlpha = 0.13;
  ctx.fillStyle = '#d6263b';
  const s = 64;
  const off = (t * 12) % (s * 2);
  for (let y = -s * 2; y < LOGICAL_HEIGHT + s; y += s) {
    for (let x = -s * 2; x < LOGICAL_WIDTH + s; x += s) {
      if (((x + y) / s) % 2 === 0) ctx.fillRect(x + off, y + off * 0.5, s, s);
    }
  }
  ctx.restore();

  // 漂浮的星星与面包屑
  ctx.save();
  for (let i = 0; i < 14; i++) {
    const x = (i * 97 + t * (10 + (i % 4) * 6)) % (LOGICAL_WIDTH + 80) - 40;
    const y = 60 + ((i * 151) % 600) + Math.sin(t + i) * 12;
    ctx.globalAlpha = 0.35;
    if (i % 3 === 0) {
      starPath(ctx, x, y, 12, 5, t * 0.5 + i);
      ctx.fillStyle = '#fff3a8';
      ctx.fill();
    } else {
      fillCircle(ctx, x, y, 4 + (i % 3) * 2, '#fff6e0');
    }
  }
  ctx.restore();
}
