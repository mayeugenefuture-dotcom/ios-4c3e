/**
 * 逻辑分辨率 ↔ 屏幕坐标换算（纯函数，不依赖 DOM，可单测）。
 * 采用等比缩放 + 居中留黑边（letterbox）。
 */
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from './types';

export interface Viewport {
  /** 画布 CSS 尺寸 */
  cssWidth: number;
  cssHeight: number;
  /** 设备像素比 */
  dpr: number;
  /** 逻辑像素 → CSS 像素的缩放 */
  scale: number;
  /** 逻辑画面左上角在画布中的 CSS 偏移 */
  offsetX: number;
  offsetY: number;
}

/** 根据画布 CSS 尺寸计算视口 */
export function computeViewport(
  cssWidth: number,
  cssHeight: number,
  dpr = 1,
  logicalWidth = LOGICAL_WIDTH,
  logicalHeight = LOGICAL_HEIGHT,
): Viewport {
  const w = Math.max(1, cssWidth);
  const h = Math.max(1, cssHeight);
  const scale = Math.min(w / logicalWidth, h / logicalHeight);
  return {
    cssWidth: w,
    cssHeight: h,
    dpr: dpr > 0 ? dpr : 1,
    scale,
    offsetX: (w - logicalWidth * scale) / 2,
    offsetY: (h - logicalHeight * scale) / 2,
  };
}

/** CSS 坐标（相对画布左上角）→ 逻辑坐标 */
export function cssToLogical(vp: Viewport, cssX: number, cssY: number): { x: number; y: number } {
  return { x: (cssX - vp.offsetX) / vp.scale, y: (cssY - vp.offsetY) / vp.scale };
}

/** 逻辑坐标是否在逻辑画面内 */
export function inLogicalBounds(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x <= LOGICAL_WIDTH && y <= LOGICAL_HEIGHT;
}
