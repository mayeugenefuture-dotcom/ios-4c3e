/**
 * 原创食物防御者的程序化绘制。
 * 约定：原点为格子中心，角色脚底约在 y = +42，整体高度约 90 逻辑像素，朝右。
 */
import type { DefenderId } from '../core/types';
import { NO_TINT, type Tint } from './color';
import { blush, eye, fillCircle, fillEllipse, fillRoundRect, painter, shadow, type Paint } from './shapes';

export interface DefenderPose {
  /** 动画时间（秒），用于呼吸 */
  t: number;
  /** 相位偏移，避免所有角色同步呼吸 */
  phase?: number;
  tint?: Tint;
  /** 开火后坐力 0~1 */
  recoil?: number;
  /** 蓄力进度 0~1（吐司机将弹出吐司 / 辣椒炸弹将爆炸） */
  charge?: number;
  /** 剩余血量比例 0~1（菠萝盾显示裂纹） */
  hpRatio?: number;
  /** 被啃咬时的抖动 0~1 */
  shake?: number;
  /** 是否绘制地面阴影 */
  shadow?: boolean;
}

type DrawFn = (ctx: CanvasRenderingContext2D, P: Paint, pose: Required<Omit<DefenderPose, 'tint'>>) => void;

const OUTLINE = '#3b2416';

function blinkAt(t: number, phase: number): number {
  const c = (t + phase * 3.7) % 4.2;
  return c < 0.12 ? Math.sin((c / 0.12) * Math.PI) : 0;
}

// ───────────── 吐司机 ─────────────
const drawToaster: DrawFn = (ctx, P, p) => {
  // 吐司片（在机身后面），随蓄力升起
  const rise = 6 + p.charge * 22;
  for (const sx of [-15, 9]) {
    fillRoundRect(ctx, sx - 2, -26 - rise, 22, 30, 8, P('#f3c27a'), P('#a8662a'), 2.5);
    fillRoundRect(ctx, sx + 2, -22 - rise, 14, 22, 5, P('#ffe3ad'));
  }
  // 机身
  fillRoundRect(ctx, -34, -24, 68, 58, 16, P('#e2473c'), P(OUTLINE), 3);
  // 顶部金属面板
  fillRoundRect(ctx, -30, -24, 60, 12, 6, P('#c9d2da'), P(OUTLINE), 2);
  ctx.fillStyle = P('#3b2416');
  ctx.fillRect(-16, -21, 20, 4);
  ctx.fillRect(8, -21, 16, 4);
  // 侧面拉杆
  fillRoundRect(ctx, 32, -6, 10, 8, 3, P('#c9d2da'), P(OUTLINE), 2);
  // 高光
  ctx.globalAlpha *= 0.35;
  fillRoundRect(ctx, -28, -8, 8, 30, 4, '#ffffff');
  ctx.globalAlpha /= 0.35;
  // 脸
  const blink = blinkAt(p.t, p.phase);
  eye(ctx, P, -9, 4, 7, 0.4, 0, blink);
  eye(ctx, P, 11, 4, 7, 0.4, 0, blink);
  blush(ctx, -20, 16, 5);
  blush(ctx, 24, 16, 5);
  ctx.beginPath();
  ctx.arc(2, 15, 6, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = P(OUTLINE);
  ctx.stroke();
  // 小脚
  fillRoundRect(ctx, -26, 32, 14, 9, 4, P('#7b5134'), P(OUTLINE), 2);
  fillRoundRect(ctx, 12, 32, 14, 9, 4, P('#7b5134'), P(OUTLINE), 2);
  // 快弹出时冒热气
  if (p.charge > 0.75) {
    ctx.save();
    ctx.globalAlpha *= Math.min(1, (p.charge - 0.75) * 4) * 0.8;
    for (let i = 0; i < 3; i++) {
      const k = (p.t * 0.8 + i / 3) % 1;
      fillCircle(ctx, -6 + i * 8 + Math.sin(k * 6 + i) * 4, -40 - rise - k * 18, 4 + k * 3, '#ffffff');
    }
    ctx.restore();
  }
};

// ───────────── 玉米炮手 ─────────────
const drawCornShooter: DrawFn = (ctx, P, p) => {
  const back = -p.recoil * 6;
  ctx.translate(back, 0);
  // 叶子（底部）
  ctx.fillStyle = P('#4caf50');
  ctx.strokeStyle = P('#2e6b2f');
  ctx.lineWidth = 2.5;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, 40);
    ctx.quadraticCurveTo(s * 34, 20, s * 26, -12);
    ctx.quadraticCurveTo(s * 14, 14, 0, 40);
    ctx.fill();
    ctx.stroke();
  }
  // 玉米棒
  fillEllipse(ctx, 0, -6, 24, 40, P('#ffd23f'), P('#b07d12'), 3);
  // 玉米粒网格
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, -6, 22, 38, 0, 0, Math.PI * 2);
  ctx.clip();
  for (let r = -5; r <= 5; r++) {
    for (let c = -3; c <= 3; c++) {
      const kx = c * 8 + (r % 2 ? 4 : 0);
      const ky = -6 + r * 8;
      fillEllipse(ctx, kx, ky, 3.4, 3, P('#ffe680'));
    }
  }
  ctx.restore();
  // 炮口（嘴）
  fillRoundRect(ctx, 14, -10, 22 + p.recoil * 4, 16, 7, P('#f5a623'), P(OUTLINE), 3);
  fillEllipse(ctx, 36 + p.recoil * 4, -2, 4, 6, P('#5b3200'));
  // 眼睛
  const blink = blinkAt(p.t, p.phase);
  eye(ctx, P, -6, -22, 7, 0.6, 0, blink);
  eye(ctx, P, 9, -22, 6, 0.6, 0, blink);
  // 眉毛
  ctx.strokeStyle = P(OUTLINE);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-12, -33);
  ctx.lineTo(-1, -31);
  ctx.moveTo(4, -31);
  ctx.lineTo(14, -33);
  ctx.stroke();
  ctx.translate(-back, 0);
};

// ───────────── 冰淇淋筒 ─────────────
const drawIceCream: DrawFn = (ctx, P, p) => {
  const back = -p.recoil * 5;
  // 蛋筒
  ctx.beginPath();
  ctx.moveTo(-22, -2);
  ctx.lineTo(22, -2);
  ctx.lineTo(0, 42);
  ctx.closePath();
  ctx.fillStyle = P('#d99a4e');
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = P('#a8692a');
  ctx.lineWidth = 2;
  for (let i = -40; i <= 40; i += 9) {
    ctx.beginPath();
    ctx.moveTo(i, -4);
    ctx.lineTo(i + 40, 44);
    ctx.moveTo(i, -4);
    ctx.lineTo(i - 40, 44);
    ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(-22, -2);
  ctx.lineTo(22, -2);
  ctx.lineTo(0, 42);
  ctx.closePath();
  ctx.strokeStyle = P(OUTLINE);
  ctx.lineWidth = 3;
  ctx.stroke();
  // 冰淇淋球（两层）
  ctx.translate(back, 0);
  fillCircle(ctx, 0, -12, 25, P('#9be3d0'), P(OUTLINE), 3);
  // 融化滴
  for (const dx of [-16, -4, 12]) fillEllipse(ctx, dx, 6, 6, 9, P('#9be3d0'));
  fillCircle(ctx, 2, -38, 19, P('#ffb3cf'), P(OUTLINE), 3);
  // 樱桃
  ctx.strokeStyle = P('#3d6b22');
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(4, -58);
  ctx.quadraticCurveTo(8, -68, 14, -70);
  ctx.stroke();
  fillCircle(ctx, 4, -56, 6, P('#e2283c'), P(OUTLINE), 2);
  // 脸（在下层球上）
  const blink = blinkAt(p.t, p.phase);
  eye(ctx, P, -6, -14, 6.5, 0.6, 0, blink);
  eye(ctx, P, 10, -14, 6.5, 0.6, 0, blink);
  // 嘟嘴吹冷气
  fillEllipse(ctx, 22, -2, 5 + p.recoil * 2, 4 + p.recoil * 2, P('#5a7f9a'), P(OUTLINE), 2);
  blush(ctx, -12, -2, 5);
  // 雪花点
  ctx.globalAlpha *= 0.8;
  fillCircle(ctx, -14, -30, 2.5, '#ffffff');
  fillCircle(ctx, 14, -44, 2, '#ffffff');
  ctx.globalAlpha /= 0.8;
  ctx.translate(-back, 0);
};

// ───────────── 菠萝盾 ─────────────
const drawPineapple: DrawFn = (ctx, P, p) => {
  // 冠叶
  ctx.fillStyle = P('#3fa34d');
  ctx.strokeStyle = P('#215c2a');
  ctx.lineWidth = 2.5;
  const leaves: Array<[number, number]> = [[-18, -66], [-8, -78], [4, -82], [15, -74], [24, -62]];
  for (const [lx, ly] of leaves) {
    ctx.beginPath();
    ctx.moveTo(-10, -36);
    ctx.quadraticCurveTo(lx - 4, (ly - 36) / 2 - 20, lx, ly);
    ctx.quadraticCurveTo(lx + 6, (ly - 36) / 2 - 18, 10, -36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // 身体
  fillEllipse(ctx, 0, 2, 34, 42, P('#f2b632'), P('#8a5a12'), 3);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 2, 32, 40, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = P('#b97a17');
  ctx.lineWidth = 2;
  for (let i = -80; i <= 80; i += 13) {
    ctx.beginPath();
    ctx.moveTo(i - 40, -40);
    ctx.lineTo(i + 40, 44);
    ctx.moveTo(i + 40, -40);
    ctx.lineTo(i - 40, 44);
    ctx.stroke();
  }
  // 小刺
  for (let r = -3; r <= 3; r++) {
    for (let c = -3; c <= 3; c++) {
      fillCircle(ctx, c * 13 + (r % 2 ? 6.5 : 0), 2 + r * 13 - 6, 1.8, P('#7a4a0c'));
    }
  }
  ctx.restore();
  // 裂纹（血量低）
  const hp = p.hpRatio;
  ctx.strokeStyle = P('#4b2a08');
  ctx.lineWidth = 3;
  if (hp < 0.66) {
    ctx.beginPath();
    ctx.moveTo(-20, -24);
    ctx.lineTo(-10, -12);
    ctx.lineTo(-16, -2);
    ctx.lineTo(-6, 8);
    ctx.stroke();
  }
  if (hp < 0.33) {
    ctx.beginPath();
    ctx.moveTo(24, -10);
    ctx.lineTo(14, 4);
    ctx.lineTo(22, 14);
    ctx.lineTo(12, 26);
    ctx.stroke();
  }
  // 脸：坚毅
  const blink = blinkAt(p.t, p.phase);
  eye(ctx, P, -10, -8, 8, 0.5, 0, hp < 0.33 ? 0.4 : blink);
  eye(ctx, P, 12, -8, 8, 0.5, 0, hp < 0.33 ? 0.4 : blink);
  ctx.strokeStyle = P(OUTLINE);
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-20, -22);
  ctx.lineTo(-3, -17);
  ctx.moveTo(4, -17);
  ctx.lineTo(22, -22);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (hp < 0.33) {
    ctx.arc(1, 18, 7, 1.15 * Math.PI, 1.85 * Math.PI);
  } else {
    ctx.moveTo(-6, 12);
    ctx.lineTo(8, 12);
  }
  ctx.stroke();
};

// ───────────── 辣椒炸弹 ─────────────
const drawChiliBomb: DrawFn = (ctx, P, p) => {
  const c = p.charge;
  const swell = 1 + c * 0.25;
  const jitter = c > 0.2 ? Math.sin(p.t * 60) * c * 3 : 0;
  ctx.translate(jitter, 0);
  ctx.scale(swell, swell);
  const red = c > 0.5 ? (Math.sin(p.t * 30) > 0 ? '#ff7a3a' : '#e0262b') : '#e0262b';
  // 辣椒身体：弯曲的水滴形
  ctx.beginPath();
  ctx.moveTo(-20, -28);
  ctx.bezierCurveTo(-36, -4, -28, 30, 10, 40);
  ctx.bezierCurveTo(30, 44, 22, 34, 14, 26);
  ctx.bezierCurveTo(2, 10, 26, -20, 14, -32);
  ctx.bezierCurveTo(4, -40, -12, -38, -20, -28);
  ctx.closePath();
  ctx.fillStyle = P(red);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = P('#6b0d10');
  ctx.stroke();
  // 高光
  ctx.globalAlpha *= 0.5;
  fillEllipse(ctx, -14, -8, 4, 14, '#ffffff', undefined, 0, 0.3);
  ctx.globalAlpha /= 0.5;
  // 蒂
  fillRoundRect(ctx, -10, -46, 18, 14, 6, P('#3e9a3a'), P('#1f5520'), 2.5);
  // 引信 + 火花
  ctx.strokeStyle = P('#6b4a2a');
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -46);
  ctx.quadraticCurveTo(10, -60, 4, -66);
  ctx.stroke();
  const spark = 5 + Math.sin(p.t * 25) * 2 + c * 4;
  fillCircle(ctx, 4, -68, spark, '#ffd23f');
  fillCircle(ctx, 4, -68, spark * 0.5, '#ffffff');
  // 生气的脸
  eye(ctx, P, -12, -14, 6.5, 0.4, 0.2, 0);
  eye(ctx, P, 4, -14, 6.5, 0.4, 0.2, 0);
  ctx.strokeStyle = P('#3b0a0a');
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-20, -26);
  ctx.lineTo(-7, -20);
  ctx.moveTo(-1, -20);
  ctx.lineTo(11, -26);
  ctx.stroke();
  fillEllipse(ctx, -4, 4, 6, 4 + c * 3, P('#3b0a0a'));
  ctx.scale(1 / swell, 1 / swell);
  ctx.translate(-jitter, 0);
};

// ───────────── 寿司连发 ─────────────
const drawSushiGatling: DrawFn = (ctx, P, p) => {
  const back = -p.recoil * 6;
  ctx.translate(back, 0);
  // 双管炮（筷子造型）
  for (const dy of [-12, 2]) {
    fillRoundRect(ctx, 12, dy - 4, 34 + p.recoil * 3, 9, 4, P('#c58b4e'), P(OUTLINE), 2.5);
    fillCircle(ctx, 46 + p.recoil * 3, dy + 0.5, 3, P('#5a3417'));
  }
  // 饭卷身体
  fillRoundRect(ctx, -32, -30, 54, 66, 18, P('#fbf7ee'), P(OUTLINE), 3);
  // 米粒纹理
  for (let i = 0; i < 14; i++) {
    const rx = -24 + ((i * 37) % 40);
    const ry = -18 + ((i * 23) % 46);
    fillEllipse(ctx, rx, ry, 2.6, 1.6, P('#e8e1cf'), undefined, 0, (i % 3) * 0.6);
  }
  // 海苔腰带
  ctx.fillStyle = P('#1f3a2a');
  ctx.fillRect(-32, 12, 54, 14);
  ctx.strokeStyle = P(OUTLINE);
  ctx.lineWidth = 3;
  ctx.strokeRect(-32, 12, 54, 14);
  // 三文鱼帽
  ctx.beginPath();
  ctx.moveTo(-36, -24);
  ctx.quadraticCurveTo(-6, -52, 26, -28);
  ctx.quadraticCurveTo(-6, -36, -36, -24);
  ctx.closePath();
  ctx.fillStyle = P('#ff8a5c');
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = P('#ffd2bf');
  ctx.lineWidth = 2;
  for (const sx of [-20, -8, 4]) {
    ctx.beginPath();
    ctx.moveTo(sx, -40);
    ctx.lineTo(sx + 6, -30);
    ctx.stroke();
  }
  // 头巾结
  fillCircle(ctx, -34, -22, 5, P('#d84040'), P(OUTLINE), 2);
  // 脸
  const blink = blinkAt(p.t, p.phase);
  eye(ctx, P, -12, -8, 6.5, 0.6, 0, blink);
  eye(ctx, P, 4, -8, 6.5, 0.6, 0, blink);
  ctx.strokeStyle = P(OUTLINE);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(-4, 2, 5, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.stroke();
  // 小脚
  fillRoundRect(ctx, -26, 34, 12, 8, 4, P('#7b5134'), P(OUTLINE), 2);
  fillRoundRect(ctx, 2, 34, 12, 8, 4, P('#7b5134'), P(OUTLINE), 2);
  ctx.translate(-back, 0);
};

const DRAWERS: Record<DefenderId, DrawFn> = {
  toaster: drawToaster,
  cornShooter: drawCornShooter,
  iceCream: drawIceCream,
  pineapple: drawPineapple,
  chiliBomb: drawChiliBomb,
  sushiGatling: drawSushiGatling,
};

/**
 * 在 (x, y)（格子中心）绘制防御者；scale 用于卡片缩略图等。
 */
export function drawDefender(
  ctx: CanvasRenderingContext2D,
  id: DefenderId,
  x: number,
  y: number,
  pose: DefenderPose,
  scale = 1,
): void {
  const full = {
    t: pose.t,
    phase: pose.phase ?? 0,
    recoil: pose.recoil ?? 0,
    charge: pose.charge ?? 0,
    hpRatio: pose.hpRatio ?? 1,
    shake: pose.shake ?? 0,
    shadow: pose.shadow ?? true,
  };
  const P = painter(pose.tint ?? NO_TINT);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  if (full.shadow) shadow(ctx, 0, 42, 34, 9);
  // 呼吸：以脚底为锚点做纵向缩放
  const breathe = Math.sin(full.t * 2.6 + full.phase * 5) * 0.035;
  const sx = 1 - breathe * 0.6;
  const sy = 1 + breathe;
  const shakeX = full.shake > 0 ? Math.sin(full.t * 70) * 2.5 * full.shake : 0;
  ctx.translate(shakeX, 42);
  ctx.scale(sx, sy);
  ctx.translate(0, -42);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  DRAWERS[id](ctx, P, full);
  ctx.restore();
}
