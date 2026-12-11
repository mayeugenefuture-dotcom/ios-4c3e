/**
 * 子弹与能量星。
 */
import type { ProjectileKind } from '../core/types';
import { fillCircle, fillEllipse, fillRoundRect, starPath } from './shapes';

export function drawProjectile(ctx: CanvasRenderingContext2D, kind: ProjectileKind, x: number, y: number, t: number): void {
  ctx.save();
  ctx.translate(x, y);
  switch (kind) {
    case 'corn': {
      // 玉米粒：黄色水滴
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.bezierCurveTo(9, -6, 9, 8, 0, 9);
      ctx.bezierCurveTo(-9, 8, -9, -6, 0, -11);
      ctx.fillStyle = '#ffd23f';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#a8740a';
      ctx.stroke();
      fillEllipse(ctx, -2, 2, 2.5, 4, '#fff3b0');
      break;
    }
    case 'ice': {
      // 冰球 + 拖尾
      ctx.globalAlpha = 0.35;
      fillEllipse(ctx, -14, 0, 16, 7, '#bfe8ff');
      ctx.globalAlpha = 1;
      fillCircle(ctx, 0, 0, 11, '#8fd3ff', '#3a87c0', 2);
      fillCircle(ctx, -3, -3, 4, '#ffffff');
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1.5;
      ctx.rotate(t * 4);
      for (let i = 0; i < 3; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(-6, 0);
        ctx.lineTo(6, 0);
        ctx.stroke();
      }
      break;
    }
    case 'sushi': {
      // 迷你握寿司，飞行时旋转
      ctx.rotate(t * 10);
      fillRoundRect(ctx, -10, -6, 20, 12, 5, '#fbf7ee', '#5a3a20', 1.5);
      fillRoundRect(ctx, -11, -9, 22, 7, 4, '#ff8a5c', '#a8452a', 1.5);
      ctx.fillStyle = '#1f3a2a';
      ctx.fillRect(-2, -9, 4, 15);
      break;
    }
  }
  ctx.restore();
}

/** 能量星（带光晕与旋转） */
export function drawEnergyStar(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, scale = 1, alpha = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.globalAlpha *= alpha;
  const pulse = 1 + Math.sin(t * 5) * 0.06;
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 42);
  glow.addColorStop(0, 'rgba(255,240,140,0.9)');
  glow.addColorStop(1, 'rgba(255,200,40,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 42 * pulse, 0, Math.PI * 2);
  ctx.fill();
  // 光芒
  ctx.save();
  ctx.rotate(t * 0.8);
  ctx.fillStyle = 'rgba(255,230,120,0.5)';
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(-3, 0);
    ctx.lineTo(0, -38 * pulse);
    ctx.lineTo(3, 0);
    ctx.fill();
  }
  ctx.restore();
  starPath(ctx, 0, 0, 24 * pulse, 11 * pulse, Math.sin(t * 2) * 0.15);
  ctx.fillStyle = '#ffd23f';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#c47a00';
  ctx.stroke();
  starPath(ctx, -2, -2, 12 * pulse, 5.5 * pulse, Math.sin(t * 2) * 0.15);
  ctx.fillStyle = '#fff3a8';
  ctx.fill();
  // 小脸
  fillCircle(ctx, -5, 2, 2, '#7a4a00');
  fillCircle(ctx, 5, 2, 2, '#7a4a00');
  ctx.restore();
}
