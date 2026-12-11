/**
 * 粒子特效系统（命中碎屑、爆炸、尘土、能量飞行等）。
 */
import { drawEnergyStar } from './items';
import { fillCircle, outlinedText } from './shapes';

export type ParticleKind = 'dot' | 'ring' | 'flash' | 'shard' | 'text';

export interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 重力（px/s²） */
  g: number;
  life: number;
  maxLife: number;
  size: number;
  /** ring: 最终半径 */
  size2: number;
  color: string;
  rot: number;
  vrot: number;
  text?: string;
}

/** 飞向能量计数器的能量星 */
export interface Flyer {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t: number;
  dur: number;
  onArrive?: () => void;
}

export class Effects {
  particles: Particle[] = [];
  flyers: Flyer[] = [];
  /** 屏幕震动剩余强度 */
  shake = 0;
  private rand: () => number;

  constructor(rand: () => number = Math.random) {
    this.rand = rand;
  }

  private r(a: number, b: number): number {
    return a + this.rand() * (b - a);
  }

  add(p: Partial<Particle> & Pick<Particle, 'kind' | 'x' | 'y' | 'maxLife'>): void {
    this.particles.push({
      vx: 0,
      vy: 0,
      g: 0,
      size: 4,
      size2: 0,
      color: '#ffffff',
      rot: 0,
      vrot: 0,
      life: p.maxLife,
      ...p,
    });
  }

  burst(x: number, y: number, n: number, colors: readonly string[], speed = 160, size = 5, g = 300, life = 0.5): void {
    for (let i = 0; i < n; i++) {
      const a = this.r(0, Math.PI * 2);
      const s = this.r(speed * 0.3, speed);
      this.add({
        kind: 'dot',
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - speed * 0.3,
        g,
        size: this.r(size * 0.6, size * 1.3),
        color: colors[i % colors.length]!,
        maxLife: this.r(life * 0.6, life * 1.2),
      });
    }
  }

  hit(x: number, y: number, colors: readonly string[]): void {
    this.burst(x, y, 6, colors, 140, 4, 200, 0.35);
    this.add({ kind: 'flash', x, y, size: 16, maxLife: 0.12, color: '#ffffff' });
  }

  explosion(x: number, y: number, radiusPx: number): void {
    this.add({ kind: 'flash', x, y, size: radiusPx * 1.1, maxLife: 0.25, color: '#fff6c0' });
    this.add({ kind: 'ring', x, y, size: 20, size2: radiusPx * 1.3, maxLife: 0.45, color: '#ff8a2a' });
    this.add({ kind: 'ring', x, y, size: 10, size2: radiusPx, maxLife: 0.35, color: '#ffd23f' });
    this.burst(x, y, 36, ['#ff3b1f', '#ff8a2a', '#ffd23f', '#5a2a10'], radiusPx * 2.2, 9, 260, 0.8);
    // 烟
    for (let i = 0; i < 10; i++) {
      this.add({
        kind: 'dot',
        x: x + this.r(-radiusPx, radiusPx) * 0.6,
        y: y + this.r(-radiusPx, radiusPx) * 0.6,
        vx: this.r(-30, 30),
        vy: this.r(-80, -30),
        size: this.r(14, 26),
        color: '#6a5a50',
        maxLife: this.r(0.6, 1.1),
      });
    }
    this.shake = Math.max(this.shake, 12);
  }

  shards(x: number, y: number, color: string, n = 8): void {
    for (let i = 0; i < n; i++) {
      this.add({
        kind: 'shard',
        x,
        y,
        vx: this.r(-160, 160),
        vy: this.r(-260, -80),
        g: 700,
        size: this.r(5, 10),
        color,
        rot: this.r(0, 6),
        vrot: this.r(-12, 12),
        maxLife: 0.8,
      });
    }
  }

  puff(x: number, y: number, color = '#e8dcc8', n = 8): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.add({
        kind: 'dot',
        x,
        y,
        vx: Math.cos(a) * this.r(40, 90),
        vy: Math.sin(a) * this.r(10, 30) - 10,
        size: this.r(7, 12),
        color,
        maxLife: this.r(0.35, 0.6),
      });
    }
  }

  floatText(x: number, y: number, text: string, color = '#fff8e8'): void {
    this.add({ kind: 'text', x, y, vy: -50, text, color, size: 26, maxLife: 0.9 });
  }

  fly(f: Omit<Flyer, 't'>): void {
    this.flyers.push({ ...f, t: 0 });
  }

  update(dt: number): void {
    for (const p of this.particles) {
      p.life -= dt;
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const f of this.flyers) {
      f.t += dt;
      if (f.t >= f.dur) f.onArrive?.();
    }
    this.flyers = this.flyers.filter((f) => f.t < f.dur);
    this.shake = Math.max(0, this.shake - dt * 40);
  }

  /** 屏幕震动偏移 */
  shakeOffset(t: number): { x: number; y: number } {
    if (this.shake <= 0) return { x: 0, y: 0 };
    return { x: Math.sin(t * 90) * this.shake * 0.6, y: Math.cos(t * 77) * this.shake * 0.5 };
  }

  render(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const k = Math.max(0, p.life / p.maxLife);
      ctx.save();
      switch (p.kind) {
        case 'dot':
          ctx.globalAlpha = Math.min(1, k * 1.5);
          fillCircle(ctx, p.x, p.y, p.size * (0.5 + k * 0.5), p.color);
          break;
        case 'flash':
          ctx.globalAlpha = k * 0.85;
          fillCircle(ctx, p.x, p.y, p.size * (1.2 - k * 0.2), p.color);
          break;
        case 'ring':
          ctx.globalAlpha = k;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 4 + k * 8;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size + (p.size2 - p.size) * (1 - k), 0, Math.PI * 2);
          ctx.stroke();
          break;
        case 'shard':
          ctx.globalAlpha = Math.min(1, k * 2);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(-p.size, -p.size * 0.4);
          ctx.lineTo(p.size, -p.size * 0.6);
          ctx.lineTo(p.size * 0.2, p.size * 0.6);
          ctx.closePath();
          ctx.fill();
          break;
        case 'text':
          ctx.globalAlpha = Math.min(1, k * 2);
          outlinedText(ctx, p.text ?? '', p.x, p.y, p.size, p.color, '#5a2a10', 5);
          break;
      }
      ctx.restore();
    }
  }

  /** 绘制飞行中的能量星（放在 HUD 之上） */
  renderFlyers(ctx: CanvasRenderingContext2D, time: number): void {
    for (const f of this.flyers) {
      const k = Math.min(1, f.t / f.dur);
      const e = 1 - (1 - k) * (1 - k) * (1 - k); // easeOutCubic
      const x = f.x0 + (f.x1 - f.x0) * e;
      const y = f.y0 + (f.y1 - f.y0) * e - Math.sin(k * Math.PI) * 60;
      drawEnergyStar(ctx, x, y, time, 1 - k * 0.45, 1 - k * 0.3);
    }
  }
}
