/**
 * 战斗 HUD 绘制：能量计数、卡片栏、铲子、波次进度条、暂停按钮。
 */
import { drawDefender } from '../render/defenders';
import { drawEnergyStar } from '../render/items';
import { fillCircle, fillEllipse, fillRoundRect, font, outlinedText, roundRectPath } from '../render/shapes';
import type { CardView } from './battleLogic';
import { ENERGY_ICON, ENERGY_RECT, PAUSE_RECT, WAVE_BAR_RECT, type Rect } from './layout';
import { drawButtonBase } from './widgets';

/** 顶部木质托盘 */
export function drawTray(ctx: CanvasRenderingContext2D, right: number): void {
  fillRoundRect(ctx, 4, 4, right, 112, 18, '#7b4a2a', '#4a2a14', 4);
  fillRoundRect(ctx, 10, 8, right - 12, 10, 5, 'rgba(255,255,255,0.15)');
}

export function drawEnergyBox(ctx: CanvasRenderingContext2D, energy: number, t: number, bump: number): void {
  const r = ENERGY_RECT;
  fillRoundRect(ctx, r.x, r.y, r.w, r.h, 16, '#fff3dc', '#8a4a1c', 4);
  drawEnergyStar(ctx, ENERGY_ICON.x, ENERGY_ICON.y, t, 0.9 + bump * 0.35);
  fillRoundRect(ctx, r.x + 8, r.y + r.h - 34, r.w - 16, 28, 10, '#f6e0b8');
  ctx.save();
  ctx.translate(r.x + r.w / 2, r.y + r.h - 20);
  ctx.scale(1 + bump * 0.25, 1 + bump * 0.25);
  ctx.font = font(26);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#5a2a05';
  ctx.fillText(String(Math.floor(energy)), 0, 1);
  ctx.restore();
}

export function drawCard(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  view: CardView,
  selected: boolean,
  t: number,
  denied: number,
): void {
  const lift = selected ? -6 : 0;
  const y = r.y + lift;
  const usable = view.status === 'ready';
  // 卡片底
  fillRoundRect(ctx, r.x, y + 4, r.w, r.h, 12, 'rgba(0,0,0,0.3)');
  fillRoundRect(ctx, r.x, y, r.w, r.h, 12, usable ? '#fff6e4' : '#d8cfc0', selected ? '#ffcf2a' : '#6e3f24', selected ? 5 : 3);
  fillRoundRect(ctx, r.x + 6, y + 6, r.w - 12, r.h - 38, 8, usable ? '#bfe6a0' : '#a8b59a');
  // 防御者缩略图
  ctx.save();
  roundRectPath(ctx, r.x + 6, y + 6, r.w - 12, r.h - 38, 8);
  ctx.clip();
  drawDefender(
    ctx,
    view.id,
    r.x + r.w / 2,
    y + 40,
    { t: selected ? t : 0, phase: 0, shadow: false, tint: { white: 0, blue: 0, dark: usable ? 0 : 0.8 } },
    0.5,
  );
  ctx.restore();
  // 花费
  ctx.font = font(22);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = view.status === 'expensive' ? '#d6263b' : '#5a2a05';
  ctx.fillText(String(view.cost), r.x + r.w / 2, y + r.h - 16);
  // 冷却遮罩（从上往下收起）
  if (view.cooldown > 0) {
    ctx.save();
    roundRectPath(ctx, r.x, y, r.w, r.h, 12);
    ctx.clip();
    ctx.fillStyle = 'rgba(30,20,10,0.55)';
    ctx.fillRect(r.x, y, r.w, r.h * view.cooldown);
    ctx.restore();
  }
  if (view.status !== 'ready') {
    ctx.save();
    ctx.globalAlpha = 0.25;
    fillRoundRect(ctx, r.x, y, r.w, r.h, 12, '#3a3a3a');
    ctx.restore();
  }
  if (denied > 0) {
    ctx.save();
    ctx.globalAlpha = denied;
    roundRectPath(ctx, r.x, y, r.w, r.h, 12);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#ff3030';
    ctx.stroke();
    ctx.restore();
  }
  if (selected) {
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.25 * Math.sin(t * 8);
    roundRectPath(ctx, r.x - 3, y - 3, r.w + 6, r.h + 6, 14);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();
  }
}

/** 铲子图标 */
export function drawShovelIcon(ctx: CanvasRenderingContext2D, x: number, y: number, s = 1, rot = -0.6): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.rotate(rot);
  fillRoundRect(ctx, -4, -38, 8, 44, 3, '#a8693a', '#4a2a14', 2.5);
  fillRoundRect(ctx, -11, -44, 22, 9, 4, '#a8693a', '#4a2a14', 2.5);
  ctx.beginPath();
  ctx.moveTo(-15, 4);
  ctx.lineTo(15, 4);
  ctx.lineTo(13, 26);
  ctx.quadraticCurveTo(0, 40, -13, 26);
  ctx.closePath();
  ctx.fillStyle = '#c9d2da';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#4a5560';
  ctx.stroke();
  fillEllipse(ctx, -5, 14, 3, 8, 'rgba(255,255,255,0.7)');
  ctx.restore();
}

export function drawShovelButton(ctx: CanvasRenderingContext2D, r: Rect, selected: boolean): void {
  fillRoundRect(ctx, r.x, r.y + 4, r.w, r.h, 14, 'rgba(0,0,0,0.3)');
  fillRoundRect(ctx, r.x, r.y, r.w, r.h, 14, selected ? '#ffe7a0' : '#e8d8bc', selected ? '#ffcf2a' : '#6e3f24', selected ? 5 : 3);
  if (!selected) drawShovelIcon(ctx, r.x + r.w / 2, r.y + r.h / 2 - 4, 1);
  ctx.font = font(18);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#5a2a05';
  ctx.fillText('铲子', r.x + r.w / 2, r.y + r.h - 14);
}

export function drawPauseButton(ctx: CanvasRenderingContext2D, pressed: boolean): void {
  const r = PAUSE_RECT;
  drawButtonBase(ctx, r, 'ghost', pressed);
  const dy = pressed ? 3 : 0;
  fillRoundRect(ctx, r.x + r.w / 2 - 18, r.y + 24 + dy, 12, 40, 4, '#6e3f24');
  fillRoundRect(ctx, r.x + r.w / 2 + 6, r.y + 24 + dy, 12, 40, 4, '#6e3f24');
}

export function drawWaveBar(
  ctx: CanvasRenderingContext2D,
  progress: number,
  flags: readonly number[],
  waveText: string,
  levelName: string,
  t: number,
): void {
  const r = WAVE_BAR_RECT;
  const p = Math.max(0, Math.min(1, progress));
  outlinedText(ctx, levelName, r.x + r.w / 2, r.y - 28, 22, '#fff8e8', '#4a2a14', 5);
  fillRoundRect(ctx, r.x - 4, r.y - 4, r.w + 8, r.h + 8, 14, '#4a2a14');
  fillRoundRect(ctx, r.x, r.y, r.w, r.h, 11, '#2a1a10');
  // 进度从右往左（怪物由右向左推进）
  if (p > 0) {
    const g = ctx.createLinearGradient(r.x + r.w, 0, r.x, 0);
    g.addColorStop(0, '#8fd14f');
    g.addColorStop(1, '#e0473c');
    ctx.save();
    roundRectPath(ctx, r.x + r.w * (1 - p), r.y, Math.max(r.h, r.w * p), r.h, 11);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }
  // 旗帜
  for (const f of flags) {
    const fx = r.x + r.w * (1 - f);
    const raised = p >= f - 0.001;
    const fy = r.y - (raised ? 12 : 2);
    ctx.strokeStyle = '#3a2a1a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(fx, r.y + r.h);
    ctx.lineTo(fx, fy - 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(fx, fy - 6);
    ctx.lineTo(fx + 18 + Math.sin(t * 6) * 2, fy);
    ctx.lineTo(fx, fy + 6);
    ctx.closePath();
    ctx.fillStyle = raised ? '#ff3b3b' : '#c9a27a';
    ctx.fill();
  }
  // 头像标记（小怪物脸）
  const hx = r.x + r.w * (1 - p);
  const hy = r.y + r.h / 2;
  fillCircle(ctx, hx, hy, 16, '#7cc242', '#2a1630', 3);
  fillCircle(ctx, hx - 5, hy - 3, 4, '#ffffff');
  fillCircle(ctx, hx + 5, hy - 3, 4, '#ffffff');
  fillCircle(ctx, hx - 6, hy - 3, 2, '#2a1630');
  fillCircle(ctx, hx + 4, hy - 3, 2, '#2a1630');
  fillEllipse(ctx, hx, hy + 6, 5, 2.5, '#5a0f22');
  outlinedText(ctx, waveText, r.x + r.w / 2, r.y + r.h + 24, 20, '#fff8e8', '#4a2a14', 5);
}
