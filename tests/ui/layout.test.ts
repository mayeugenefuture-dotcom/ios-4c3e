import { describe, expect, it } from 'vitest';
import { GRID_COLS, GRID_ROWS, LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../../src/core/types';
import { computeViewport, cssToLogical } from '../../src/core/viewport';
import {
  BOARD_X,
  BOARD_Y,
  CARD_H,
  CARD_W,
  CELL_H,
  CELL_W,
  PAUSE_RECT,
  WAVE_BAR_RECT,
  cardRect,
  cellAt,
  cellCenter,
  cooldownRatio,
  gridToScreen,
  hitIndex,
  inflate,
  levelButtonRect,
  pickNearest,
  pointInCircle,
  pointInRect,
  screenToGrid,
  shovelRect,
} from '../../src/ui/layout';

describe('棋盘坐标换算', () => {
  it('gridToScreen 与 screenToGrid 互逆', () => {
    for (const [gx, gy] of [[0, 0], [4.5, 2.5], [9.5, 4.2], [-0.3, 1]] as const) {
      const p = gridToScreen(gx, gy);
      const g = screenToGrid(p.x, p.y);
      expect(g.gx).toBeCloseTo(gx);
      expect(g.gy).toBeCloseTo(gy);
    }
  });

  it('cellAt 命中格子中心，棋盘外返回 null', () => {
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const p = cellCenter(r, c);
        expect(cellAt(p.x, p.y)).toEqual({ row: r, col: c });
      }
    }
    expect(cellAt(BOARD_X - 1, BOARD_Y + 10)).toBeNull();
    expect(cellAt(BOARD_X + 10, BOARD_Y - 1)).toBeNull();
    expect(cellAt(BOARD_X + CELL_W * GRID_COLS + 1, BOARD_Y + 10)).toBeNull();
    expect(cellAt(BOARD_X + 10, BOARD_Y + CELL_H * GRID_ROWS + 1)).toBeNull();
  });

  it('棋盘与怪物出生点都在画面内，HUD 不压棋盘', () => {
    expect(BOARD_Y + CELL_H * GRID_ROWS).toBeLessThanOrEqual(LOGICAL_HEIGHT);
    expect(gridToScreen(9.5, 0).x).toBeLessThan(LOGICAL_WIDTH);
    expect(cardRect(0).y + CARD_H).toBeLessThan(BOARD_Y);
  });
});

describe('HUD 布局', () => {
  it('卡片触控尺寸 ≥ 80 逻辑像素', () => {
    expect(CARD_W).toBeGreaterThanOrEqual(80);
    expect(CARD_H).toBeGreaterThanOrEqual(80);
    expect(PAUSE_RECT.w).toBeGreaterThanOrEqual(80);
    expect(shovelRect(6).w).toBeGreaterThanOrEqual(80);
  });

  it('6 张卡 + 铲子不与进度条/暂停按钮重叠', () => {
    const s = shovelRect(6);
    expect(s.x + s.w).toBeLessThan(WAVE_BAR_RECT.x);
    expect(WAVE_BAR_RECT.x + WAVE_BAR_RECT.w).toBeLessThan(PAUSE_RECT.x);
    for (let i = 0; i < 5; i++) expect(cardRect(i).x + CARD_W).toBeLessThan(cardRect(i + 1).x);
  });

  it('选关按钮全部在画面内且互不重叠', () => {
    const rects = Array.from({ length: 10 }, (_, i) => levelButtonRect(i, 10));
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(LOGICAL_WIDTH);
      expect(r.y + r.h).toBeLessThanOrEqual(LOGICAL_HEIGHT);
    }
    for (let i = 0; i < rects.length; i++) {
      const c = rects[i]!;
      expect(hitIndex(c.x + c.w / 2, c.y + c.h / 2, rects)).toBe(i);
    }
  });
});

describe('命中测试', () => {
  it('pointInRect / inflate / pointInCircle', () => {
    const r = { x: 10, y: 10, w: 20, h: 20 };
    expect(pointInRect(10, 10, r)).toBe(true);
    expect(pointInRect(31, 20, r)).toBe(false);
    expect(pointInRect(31, 20, inflate(r, 2))).toBe(true);
    expect(pointInCircle(3, 4, 0, 0, 5)).toBe(true);
    expect(pointInCircle(4, 4, 0, 0, 5)).toBe(false);
  });

  it('pickNearest 选择半径内最近的点', () => {
    const pts = [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 100, y: 100 }];
    expect(pickNearest(20, 0, pts, 50)).toBe(1);
    expect(pickNearest(5, 0, pts, 50)).toBe(0);
    expect(pickNearest(300, 300, pts, 50)).toBe(-1);
  });

  it('cooldownRatio 裁剪到 [0,1]', () => {
    expect(cooldownRatio(0, 7.5)).toBe(0);
    expect(cooldownRatio(3.75, 7.5)).toBeCloseTo(0.5);
    expect(cooldownRatio(10, 7.5)).toBe(1);
    expect(cooldownRatio(1, 0)).toBe(0);
  });
});

describe('屏幕 → 逻辑坐标（手机横屏）', () => {
  it('iPhone 横屏 844x390 等比缩放后点击格子正确', () => {
    const vp = computeViewport(844, 390, 3);
    const c = cellCenter(2, 4);
    const css = { x: vp.offsetX + c.x * vp.scale, y: vp.offsetY + c.y * vp.scale };
    const p = cssToLogical(vp, css.x, css.y);
    expect(cellAt(p.x, p.y)).toEqual({ row: 2, col: 4 });
    // 卡片在手机上的物理尺寸仍有约 46 CSS 像素
    expect(CARD_W * vp.scale).toBeGreaterThan(44);
  });
});
