/**
 * 基础绘图辅助。
 */
import { tint, type Tint } from './color';

export type Paint = (hex: string) => string;

export function painter(t: Tint): Paint {
  return (hex) => tint(hex, t);
}

export function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

export function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string,
  lw = 3,
): void {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

export function fillEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill: string,
  stroke?: string,
  lw = 3,
  rot = 0,
): void {
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

export function fillCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string, stroke?: string, lw = 3): void {
  fillEllipse(ctx, cx, cy, r, r, fill, stroke, lw);
}

/** 卡通眼睛：白眼球 + 黑瞳孔 + 高光；look 为瞳孔偏移方向（-1~1），blink 0~1 */
export function eye(
  ctx: CanvasRenderingContext2D,
  P: Paint,
  x: number,
  y: number,
  r: number,
  lookX = 0.3,
  lookY = 0,
  blink = 0,
): void {
  const ry = r * (1 - 0.9 * blink);
  fillEllipse(ctx, x, y, r, ry, P('#ffffff'), P('#2b1a12'), Math.max(1.5, r * 0.18));
  if (blink < 0.7) {
    const pr = r * 0.52;
    fillEllipse(ctx, x + lookX * r * 0.4, y + lookY * r * 0.4, pr, pr * (1 - blink), P('#2b1a12'));
    fillCircle(ctx, x + lookX * r * 0.4 - pr * 0.35, y + lookY * r * 0.4 - pr * 0.4, pr * 0.32, '#ffffff');
  }
}

/** 腮红 */
export function blush(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.globalAlpha *= 0.45;
  fillEllipse(ctx, x, y, r, r * 0.6, '#ff6f7d');
  ctx.globalAlpha /= 0.45;
}

/** 绘制五角星路径 */
export function starPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, outer: number, inner: number, rot = 0): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rot - Math.PI / 2 + (i * Math.PI) / 5;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** 地面阴影 */
export function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, alpha = 0.22): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  fillEllipse(ctx, x, y, rx, ry, '#000000');
  ctx.restore();
}

/** 统一字体 */
export function font(size: number, weight: 'normal' | 'bold' = 'bold'): string {
  return `${weight} ${Math.round(size)}px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`;
}

/** 带描边文字 */
export function outlinedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  fill = '#fff8e8',
  stroke = '#5a2a10',
  lw = 6,
  align: CanvasTextAlign = 'center',
): void {
  ctx.font = font(size);
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = lw;
  ctx.strokeStyle = stroke;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}
