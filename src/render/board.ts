/**
 * 场地：野餐桌布 / 厨房台面风格的 5x9 格子，左侧为餐盘区（防线）。
 */
import { GRID_COLS, GRID_ROWS, LOGICAL_HEIGHT, LOGICAL_WIDTH, type LevelDef } from '../core/types';
import { BOARD_H, BOARD_W, BOARD_X, BOARD_Y, CELL_H, CELL_W } from '../ui/layout';
import { fillEllipse, fillRoundRect } from './shapes';

export type Theme = LevelDef['theme'];

interface ThemeColors {
  wall: [string, string];
  tableEdge: string;
  cellA: string;
  cellB: string;
  stripe: string;
  dim: number;
}

const THEMES: Record<Theme, ThemeColors> = {
  breakfast: { wall: ['#ffe9b8', '#ffcf86'], tableEdge: '#a8693a', cellA: '#fff6ea', cellB: '#f26b5b', stripe: '#f7a79c', dim: 0 },
  lunch: { wall: ['#d9f3ff', '#a8dcf0'], tableEdge: '#8b5a2b', cellA: '#fbfff2', cellB: '#6cbf5a', stripe: '#b5e0a5', dim: 0 },
  dinner: { wall: ['#ffd1a8', '#c97a6a'], tableEdge: '#6e3f24', cellA: '#fff4e0', cellB: '#4f7fc9', stripe: '#a8c0e8', dim: 0.08 },
  midnight: { wall: ['#2d2a4a', '#171530'], tableEdge: '#3e2a1e', cellA: '#c9c3e0', cellB: '#6a5aa8', stripe: '#9a8fcf', dim: 0.25 },
};

/** 背景缓存（按主题），避免每帧重绘大量格子纹理 */
const cache = new Map<string, HTMLCanvasElement>();

function paintBoard(ctx: CanvasRenderingContext2D, theme: Theme): void {
  const c = THEMES[theme];
  // 墙面 / 背景
  const g = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
  g.addColorStop(0, c.wall[0]);
  g.addColorStop(1, c.wall[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // 墙面瓷砖纹
  ctx.globalAlpha = 0.12;
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1;
  for (let x = 0; x < LOGICAL_WIDTH; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, BOARD_Y - 14);
    ctx.stroke();
  }
  for (let y = 0; y < BOARD_Y - 14; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(LOGICAL_WIDTH, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // 木质桌面（桌布下方露出的边）
  fillRoundRect(ctx, BOARD_X - 30, BOARD_Y - 16, BOARD_W + 120, BOARD_H + 40, 18, c.tableEdge);
  ctx.globalAlpha = 0.18;
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2;
  for (let y = BOARD_Y - 6; y < BOARD_Y + BOARD_H + 20; y += 22) {
    ctx.beginPath();
    ctx.moveTo(BOARD_X - 26, y);
    ctx.bezierCurveTo(BOARD_X + 300, y + 6, BOARD_X + 700, y - 6, BOARD_X + BOARD_W + 86, y + 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // 格纹桌布
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const x = BOARD_X + col * CELL_W;
      const y = BOARD_Y + r * CELL_H;
      const dark = (r + col) % 2 === 1;
      ctx.fillStyle = dark ? c.cellB : c.cellA;
      ctx.fillRect(x, y, CELL_W, CELL_H);
      // 编织条纹
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = c.stripe;
      ctx.fillRect(x, y + CELL_H / 2 - 9, CELL_W, 18);
      ctx.fillRect(x + CELL_W / 2 - 9, y, 18, CELL_H);
      ctx.globalAlpha = 1;
    }
  }
  // 桌布网格细线
  ctx.globalAlpha = 0.25;
  ctx.strokeStyle = '#5a3a20';
  ctx.lineWidth = 1.5;
  for (let r = 0; r <= GRID_ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(BOARD_X, BOARD_Y + r * CELL_H);
    ctx.lineTo(BOARD_X + BOARD_W, BOARD_Y + r * CELL_H);
    ctx.stroke();
  }
  for (let col = 0; col <= GRID_COLS; col++) {
    ctx.beginPath();
    ctx.moveTo(BOARD_X + col * CELL_W, BOARD_Y);
    ctx.lineTo(BOARD_X + col * CELL_W, BOARD_Y + BOARD_H);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // 桌布下摆的波浪边（顶部）
  ctx.fillStyle = c.cellA;
  ctx.beginPath();
  ctx.moveTo(BOARD_X, BOARD_Y);
  for (let x = BOARD_X; x <= BOARD_X + BOARD_W; x += 22) {
    ctx.quadraticCurveTo(x + 11, BOARD_Y - 10, x + 22, BOARD_Y);
  }
  ctx.fill();

  // 左侧防线：餐盘区
  const lx = 0;
  const lw = BOARD_X - 8;
  const lg = ctx.createLinearGradient(lx, 0, lw, 0);
  lg.addColorStop(0, '#7b4a2a');
  lg.addColorStop(1, '#a8693a');
  ctx.fillStyle = lg;
  ctx.fillRect(lx, BOARD_Y - 16, lw, BOARD_H + 40);
  // 餐盘（每行一个）
  for (let r = 0; r < GRID_ROWS; r++) {
    const cy = BOARD_Y + (r + 0.5) * CELL_H;
    const cx = lw / 2 + 6;
    fillEllipse(ctx, cx, cy + 6, 66, 40, 'rgba(0,0,0,0.18)');
    fillEllipse(ctx, cx, cy, 66, 40, '#f8f8f4', '#c9c2b0', 3);
    fillEllipse(ctx, cx, cy, 46, 26, '#ecebe4', '#d8d2c2', 2);
    // 盘中食物：小蛋糕
    fillRoundRect(ctx, cx - 18, cy - 14, 36, 22, 6, '#f6d38a', '#a8692a', 2);
    fillRoundRect(ctx, cx - 18, cy - 18, 36, 9, 5, '#ff9ec0', '#c0587a', 2);
    fillEllipse(ctx, cx, cy - 22, 5, 5, '#e2283c');
  }
  // 防线：红色虚线
  ctx.setLineDash([14, 10]);
  ctx.strokeStyle = '#d6263b';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(BOARD_X - 4, BOARD_Y - 10);
  ctx.lineTo(BOARD_X - 4, BOARD_Y + BOARD_H + 14);
  ctx.stroke();
  ctx.setLineDash([]);

  // 右侧怪物入口阴影
  const rg = ctx.createLinearGradient(BOARD_X + BOARD_W, 0, LOGICAL_WIDTH, 0);
  rg.addColorStop(0, 'rgba(0,0,0,0)');
  rg.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = rg;
  ctx.fillRect(BOARD_X + BOARD_W, BOARD_Y - 16, LOGICAL_WIDTH - BOARD_X - BOARD_W, BOARD_H + 40);

  // 夜间整体压暗
  if (c.dim > 0) {
    ctx.fillStyle = `rgba(10,8,40,${c.dim})`;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  }
}

/**
 * 绘制场地背景。在浏览器中会缓存到离屏画布（按 DPR 放大，保证高 DPI 清晰）。
 * @param pixelScale 逻辑像素 → 设备像素的缩放（viewport.scale * dpr）
 */
export function drawBoard(ctx: CanvasRenderingContext2D, theme: Theme, pixelScale = 1): void {
  const s = Math.max(1, Math.min(3, Math.ceil(pixelScale * 2) / 2));
  const key = `${theme}@${s}`;
  let canvas = cache.get(key);
  if (!canvas && typeof document !== 'undefined') {
    canvas = document.createElement('canvas');
    canvas.width = Math.round(LOGICAL_WIDTH * s);
    canvas.height = Math.round(LOGICAL_HEIGHT * s);
    const c2 = canvas.getContext('2d');
    if (c2) {
      c2.scale(s, s);
      paintBoard(c2, theme);
      cache.clear();
      cache.set(key, canvas);
    } else {
      canvas = undefined;
    }
  }
  if (canvas) ctx.drawImage(canvas, 0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  else paintBoard(ctx, theme);
}

/** 根据当前 ctx 变换估算逻辑→设备像素缩放 */
export function currentPixelScale(ctx: CanvasRenderingContext2D): number {
  const m = ctx.getTransform();
  return Math.hypot(m.a, m.b) || 1;
}
