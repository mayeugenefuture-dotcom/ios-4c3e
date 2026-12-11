/**
 * 屏幕布局与命中测试（纯函数，不依赖 DOM，可单测）。
 * 所有坐标均为 1280x720 逻辑像素。
 */
import { GRID_COLS, GRID_ROWS, LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../core/types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Cell {
  row: number;
  col: number;
}

// ───────────── 棋盘 ─────────────

/** 棋盘左上角 */
export const BOARD_X = 190;
export const BOARD_Y = 128;
/** 单格尺寸 */
export const CELL_W = 110;
export const CELL_H = 114;
export const BOARD_W = CELL_W * GRID_COLS;
export const BOARD_H = CELL_H * GRID_ROWS;
export const BOARD_RECT: Rect = { x: BOARD_X, y: BOARD_Y, w: BOARD_W, h: BOARD_H };

/** 浮点格坐标 → 屏幕坐标（x 列方向，y 行方向；格中心为 col+0.5 / row+0.5） */
export function gridToScreen(gx: number, gy: number): { x: number; y: number } {
  return { x: BOARD_X + gx * CELL_W, y: BOARD_Y + gy * CELL_H };
}

/** 屏幕坐标 → 浮点格坐标 */
export function screenToGrid(x: number, y: number): { gx: number; gy: number } {
  return { gx: (x - BOARD_X) / CELL_W, gy: (y - BOARD_Y) / CELL_H };
}

/** 格子中心的屏幕坐标 */
export function cellCenter(row: number, col: number): { x: number; y: number } {
  return gridToScreen(col + 0.5, row + 0.5);
}

/** 屏幕坐标落在哪个格子；棋盘外返回 null */
export function cellAt(x: number, y: number): Cell | null {
  const { gx, gy } = screenToGrid(x, y);
  const col = Math.floor(gx);
  const row = Math.floor(gy);
  if (row < 0 || row >= GRID_ROWS || col < 0 || col >= GRID_COLS) return null;
  return { row, col };
}

/** 某行怪物/子弹脚下的 y（略低于格中心，看起来站在格子上） */
export function laneY(row: number): number {
  return BOARD_Y + (row + 0.5) * CELL_H;
}

// ───────────── 顶部 HUD ─────────────

export const TOPBAR_H = 116;
/** 能量计数框 */
export const ENERGY_RECT: Rect = { x: 12, y: 10, w: 108, h: 100 };
/** 能量星图标中心（收集动画飞向此处） */
export const ENERGY_ICON = { x: ENERGY_RECT.x + ENERGY_RECT.w / 2, y: ENERGY_RECT.y + 36 };
/** 卡片尺寸（≥ 80 逻辑像素，便于触屏） */
export const CARD_W = 88;
export const CARD_H = 100;
export const CARD_GAP = 8;
export const CARD_X0 = 132;
export const CARD_Y = 10;

/** 第 i 张卡片的矩形 */
export function cardRect(i: number): Rect {
  return { x: CARD_X0 + i * (CARD_W + CARD_GAP), y: CARD_Y, w: CARD_W, h: CARD_H };
}

/** 铲子按钮（紧跟在卡片后） */
export function shovelRect(cardCount: number): Rect {
  const last = cardRect(cardCount);
  return { x: last.x + 10, y: CARD_Y, w: 92, h: CARD_H };
}

/** 暂停按钮（右上角） */
export const PAUSE_RECT: Rect = { x: LOGICAL_WIDTH - 102, y: 14, w: 88, h: 88 };
/** 波次进度条 */
export const WAVE_BAR_RECT: Rect = { x: LOGICAL_WIDTH - 400, y: 50, w: 280, h: 26 };

// ───────────── 命中测试 ─────────────

export function pointInRect(x: number, y: number, r: Rect): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export function pointInCircle(x: number, y: number, cx: number, cy: number, radius: number): boolean {
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius;
}

/** 将矩形向外扩展 pad（用于放大触控热区） */
export function inflate(r: Rect, pad: number): Rect {
  return { x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 };
}

/** 返回第一个命中的矩形下标，未命中返回 -1 */
export function hitIndex(x: number, y: number, rects: readonly Rect[]): number {
  for (let i = 0; i < rects.length; i++) if (pointInRect(x, y, rects[i]!)) return i;
  return -1;
}

/** 以 (cx, cy) 为中心的矩形 */
export function centeredRect(cx: number, cy: number, w: number, h: number): Rect {
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

// ───────────── 选关 ─────────────

export const LEVEL_BTN_SIZE = 150;
export const LEVEL_COLS = 5;

/** 选关按钮矩形（5 列居中排布） */
export function levelButtonRect(i: number, total = 10): Rect {
  const gap = 36;
  const cols = Math.min(LEVEL_COLS, total);
  const rows = Math.ceil(total / LEVEL_COLS);
  const gridW = cols * LEVEL_BTN_SIZE + (cols - 1) * gap;
  const gridH = rows * LEVEL_BTN_SIZE + (rows - 1) * gap;
  const x0 = (LOGICAL_WIDTH - gridW) / 2;
  const y0 = (LOGICAL_HEIGHT - gridH) / 2 + 30;
  const c = i % LEVEL_COLS;
  const r = Math.floor(i / LEVEL_COLS);
  return { x: x0 + c * (LEVEL_BTN_SIZE + gap), y: y0 + r * (LEVEL_BTN_SIZE + gap), w: LEVEL_BTN_SIZE, h: LEVEL_BTN_SIZE };
}

// ───────────── 能量拾取 ─────────────

/** 能量掉落物触控半径（逻辑像素） */
export const ENERGY_PICK_RADIUS = 52;

/** 在一组掉落物中找最近且在半径内的（返回下标，未命中 -1）；后绘制的（数组靠后）在相同距离时优先 */
export function pickNearest(
  x: number,
  y: number,
  points: ReadonlyArray<{ x: number; y: number }>,
  radius: number,
): number {
  let best = -1;
  let bestD = radius * radius;
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!;
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d <= bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** 冷却遮罩比例：剩余冷却 / 总冷却，裁剪到 [0,1] */
export function cooldownRatio(remaining: number, total: number): number {
  if (!(total > 0) || !(remaining > 0)) return 0;
  return Math.min(1, remaining / total);
}
