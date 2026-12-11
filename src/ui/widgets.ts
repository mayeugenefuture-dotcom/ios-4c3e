/**
 * 简单 UI 组件：按钮 / 面板 / 按钮组（统一处理按下-抬起的点击判定）。
 */
import { fillRoundRect, font, outlinedText, roundRectPath } from '../render/shapes';
import { playSfx } from './audioHooks';
import { inflate, pointInRect, type Rect } from './layout';

export type ButtonStyle = 'primary' | 'secondary' | 'danger' | 'ghost';

const STYLE_COLORS: Record<ButtonStyle, { top: string; bottom: string; border: string; text: string }> = {
  primary: { top: '#ffd25a', bottom: '#f39a1e', border: '#8a4a0c', text: '#5a2a05' },
  secondary: { top: '#a8e07a', bottom: '#5fae3a', border: '#2f6a1c', text: '#1f4210' },
  danger: { top: '#ff9a8a', bottom: '#e0473c', border: '#7a1a14', text: '#ffffff' },
  ghost: { top: '#fff6e4', bottom: '#f0dcbc', border: '#8a5a30', text: '#5a3415' },
};

export interface ButtonOptions {
  rect: Rect;
  label?: string;
  style?: ButtonStyle;
  fontSize?: number;
  enabled?: boolean;
  visible?: boolean;
  /** 触控热区外扩 */
  hitPad?: number;
  onClick?: () => void;
  /** 自定义绘制内容（在按钮底板之上） */
  drawContent?: (ctx: CanvasRenderingContext2D, rect: Rect, btn: Button) => void;
}

export class Button {
  rect: Rect;
  label: string;
  style: ButtonStyle;
  fontSize: number;
  enabled: boolean;
  visible: boolean;
  hitPad: number;
  onClick?: () => void;
  drawContent?: ButtonOptions['drawContent'];
  pressed = false;
  hover = false;

  constructor(o: ButtonOptions) {
    this.rect = o.rect;
    this.label = o.label ?? '';
    this.style = o.style ?? 'primary';
    this.fontSize = o.fontSize ?? 30;
    this.enabled = o.enabled ?? true;
    this.visible = o.visible ?? true;
    this.hitPad = o.hitPad ?? 6;
    this.onClick = o.onClick;
    this.drawContent = o.drawContent;
  }

  hit(x: number, y: number): boolean {
    return this.visible && pointInRect(x, y, inflate(this.rect, this.hitPad));
  }

  render(ctx: CanvasRenderingContext2D): void {
    if (!this.visible) return;
    drawButtonBase(ctx, this.rect, this.style, this.pressed, this.enabled, this.hover);
    const r = this.rect;
    const dy = this.pressed ? 3 : 0;
    if (this.label) {
      const c = STYLE_COLORS[this.style];
      ctx.font = font(this.fontSize);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = this.enabled ? c.text : '#7a7a7a';
      ctx.fillText(this.label, r.x + r.w / 2, r.y + r.h / 2 + dy - 1);
    }
    if (this.drawContent) {
      ctx.save();
      ctx.translate(0, dy);
      this.drawContent(ctx, r, this);
      ctx.restore();
    }
  }
}

export function drawButtonBase(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  style: ButtonStyle,
  pressed = false,
  enabled = true,
  hover = false,
): void {
  const c = STYLE_COLORS[style];
  const radius = Math.min(22, r.h / 3);
  const dy = pressed ? 3 : 0;
  // 底部厚度
  fillRoundRect(ctx, r.x, r.y + 5, r.w, r.h, radius, enabled ? c.border : '#555555');
  const g = ctx.createLinearGradient(0, r.y + dy, 0, r.y + dy + r.h);
  g.addColorStop(0, enabled ? c.top : '#d0d0d0');
  g.addColorStop(1, enabled ? c.bottom : '#9a9a9a');
  roundRectPath(ctx, r.x, r.y + dy, r.w, r.h, radius);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = enabled ? c.border : '#555555';
  ctx.stroke();
  // 高光
  ctx.save();
  ctx.globalAlpha = hover && enabled ? 0.45 : 0.3;
  fillRoundRect(ctx, r.x + 8, r.y + dy + 5, r.w - 16, Math.min(14, r.h * 0.25), 7, '#ffffff');
  ctx.restore();
}

/** 面板（弹窗底板） */
export function drawPanel(ctx: CanvasRenderingContext2D, r: Rect, title?: string): void {
  fillRoundRect(ctx, r.x + 6, r.y + 10, r.w, r.h, 28, 'rgba(0,0,0,0.3)');
  fillRoundRect(ctx, r.x, r.y, r.w, r.h, 28, '#fff3dc', '#8a4a1c', 6);
  // 格纹装饰边
  ctx.save();
  roundRectPath(ctx, r.x + 14, r.y + 14, r.w - 28, r.h - 28, 18);
  ctx.setLineDash([12, 8]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#f2a65a';
  ctx.stroke();
  ctx.restore();
  if (title) {
    const tw = Math.max(220, title.length * 46 + 60);
    fillRoundRect(ctx, r.x + r.w / 2 - tw / 2, r.y - 34, tw, 68, 26, '#e2473c', '#7a1a14', 5);
    outlinedText(ctx, title, r.x + r.w / 2, r.y, 40, '#fff8e8', '#7a1a14', 6);
  }
}

/** 全屏半透明遮罩 */
export function drawDim(ctx: CanvasRenderingContext2D, alpha = 0.5): void {
  ctx.fillStyle = `rgba(20,10,5,${alpha})`;
  ctx.fillRect(0, 0, 1280, 720);
}

/**
 * 按钮组：在 pointerdown 时记录按下的按钮，pointerup 时若仍在同一按钮上则触发点击。
 * 返回值表示事件是否被按钮消费。
 */
export class ButtonGroup {
  buttons: Button[] = [];
  private active: Button | null = null;

  add(b: Button | ButtonOptions): Button {
    const btn = b instanceof Button ? b : new Button(b);
    this.buttons.push(btn);
    return btn;
  }

  clear(): void {
    this.buttons = [];
    this.active = null;
  }

  private find(x: number, y: number): Button | null {
    for (let i = this.buttons.length - 1; i >= 0; i--) {
      const b = this.buttons[i]!;
      if (b.hit(x, y)) return b;
    }
    return null;
  }

  down(x: number, y: number): boolean {
    const b = this.find(x, y);
    if (!b) return false;
    if (b.enabled) {
      this.active = b;
      b.pressed = true;
    }
    return true;
  }

  move(x: number, y: number): void {
    for (const b of this.buttons) b.hover = b.hit(x, y);
    if (this.active) this.active.pressed = this.active.hit(x, y);
  }

  up(x: number, y: number): boolean {
    const b = this.active;
    this.active = null;
    if (!b) return false;
    b.pressed = false;
    if (b.hit(x, y) && b.enabled) {
      playSfx('click');
      b.onClick?.();
      return true;
    }
    return false;
  }

  render(ctx: CanvasRenderingContext2D): void {
    for (const b of this.buttons) b.render(ctx);
  }
}
