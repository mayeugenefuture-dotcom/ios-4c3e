/**
 * 原创怪物的程序化绘制。
 * 约定：原点为怪物所在位置（行中心），脚底约在 y = +42，朝左行走。
 */
import type { MonsterId } from '../core/types';
import { NO_TINT, type Tint } from './color';
import { eye, fillCircle, fillEllipse, fillRoundRect, painter, shadow, type Paint } from './shapes';

export interface MonsterPose {
  t: number;
  /** 行走相位（秒），减速时推进更慢 */
  walk: number;
  phase?: number;
  tint?: Tint;
  /** 是否在啃食 */
  eating?: boolean;
  /** 剩余护甲比例 0~1（锅盖怪）；0 表示锅盖已掉 */
  armorRatio?: number;
  /** 本体血量比例 */
  hpRatio?: number;
  /** 死亡动画进度 0~1（倒下、淡出） */
  death?: number;
}

interface Full {
  t: number;
  walk: number;
  phase: number;
  eating: boolean;
  armorRatio: number;
  hpRatio: number;
  /** 啃食张合 0~1 */
  chomp: number;
}

type DrawFn = (ctx: CanvasRenderingContext2D, P: Paint, p: Full) => void;

const OUTLINE = '#2a1630';

function mouth(ctx: CanvasRenderingContext2D, P: Paint, x: number, y: number, w: number, open: number, teeth = true): void {
  const h = 3 + open * w * 0.7;
  fillEllipse(ctx, x, y, w, h, P('#5a0f22'), P(OUTLINE), 2.5);
  if (open > 0.2) fillEllipse(ctx, x + w * 0.15, y + h * 0.45, w * 0.55, h * 0.4, P('#e05a7a'));
  if (teeth) {
    ctx.fillStyle = P('#ffffff');
    for (const dx of [-0.45, 0.1]) {
      ctx.beginPath();
      ctx.moveTo(x + dx * w, y - h + 1);
      ctx.lineTo(x + dx * w + w * 0.3, y - h + 1);
      ctx.lineTo(x + dx * w + w * 0.15, y - h + 1 + Math.min(7, w * 0.4));
      ctx.closePath();
      ctx.fill();
    }
  }
}

// ───────────── 馋嘴虫 ─────────────
const drawGrub: DrawFn = (ctx, P, p) => {
  const w = p.walk * 6;
  // 身体段（从尾到头，左边是头）
  const segs = 4;
  for (let i = segs - 1; i >= 0; i--) {
    const sx = 12 + i * 11 - 6;
    const sy = 26 - i * 1.5 + Math.sin(w - i * 0.9) * 3;
    const r = 15 - i * 1.6;
    fillEllipse(ctx, sx, sy, r, r * 0.9, P(i % 2 ? '#8fd14f' : '#7cc242'), P(OUTLINE), 2.5);
    // 小脚
    fillEllipse(ctx, sx - 2 + Math.sin(w - i) * 2, sy + r * 0.85, 3, 2.5, P('#4f8a2a'));
  }
  // 头（上身直立）
  const bob = Math.sin(w * 2) * 2 + (p.eating ? Math.sin(p.t * 14) * 3 : 0);
  ctx.translate(0, bob);
  fillEllipse(ctx, -8, -6, 24, 26, P('#9be05a'), P(OUTLINE), 3);
  // 斑点
  fillCircle(ctx, 6, -20, 4, P('#6aa83a'));
  fillCircle(ctx, 10, -8, 3, P('#6aa83a'));
  // 触角
  ctx.strokeStyle = P(OUTLINE);
  ctx.lineWidth = 2.5;
  for (const [ax, tip] of [[-14, -46], [0, -44]] as const) {
    ctx.beginPath();
    ctx.moveTo(ax, -28);
    ctx.quadraticCurveTo(ax - 6 + Math.sin(p.t * 3 + ax) * 3, -38, ax - 4, tip);
    ctx.stroke();
    fillCircle(ctx, ax - 4, tip, 4, P('#ffcc33'), P(OUTLINE), 2);
  }
  eye(ctx, P, -18, -12, 7, -0.6, 0.1);
  eye(ctx, P, -3, -14, 6, -0.6, 0.1);
  mouth(ctx, P, -18, 6, 10, p.chomp);
  // 口水
  if (!p.eating) {
    const d = (p.t * 0.7 + p.phase) % 1;
    ctx.save();
    ctx.globalAlpha *= 0.8 * (1 - d);
    fillEllipse(ctx, -24, 12 + d * 10, 2.5, 4, '#bfe8ff');
    ctx.restore();
  }
  ctx.translate(0, -bob);
};

// ───────────── 锅盖怪 ─────────────
const drawPotLid: DrawFn = (ctx, P, p) => {
  const w = p.walk * 6;
  // 腿
  for (const [i, lx] of [[0, -10], [1, 8]] as const) {
    const sw = Math.sin(w + i * Math.PI) * 6;
    fillRoundRect(ctx, lx + sw - 5, 20, 10, 20, 5, P('#6d3fa0'), P(OUTLINE), 2.5);
    fillEllipse(ctx, lx + sw - 3, 40, 8, 4, P('#3d2060'));
  }
  const bob = Math.abs(Math.sin(w)) * -3 + (p.eating ? Math.sin(p.t * 14) * 3 : 0);
  ctx.translate(0, bob);
  // 身体（圆胖）
  fillEllipse(ctx, 0, 2, 28, 28, P('#9a62d6'), P(OUTLINE), 3);
  fillEllipse(ctx, 4, 10, 16, 14, P('#c29bf0'));
  // 手臂（伸向前方）
  const reach = p.eating ? Math.sin(p.t * 14) * 4 : Math.sin(w) * 3;
  fillRoundRect(ctx, -40 + reach, 0, 22, 9, 5, P('#8a52c6'), P(OUTLINE), 2.5);
  eye(ctx, P, -12, -8, 7, -0.6, 0);
  eye(ctx, P, 4, -8, 6, -0.6, 0);
  mouth(ctx, P, -10, 12, 9, p.chomp);
  // 锅盖
  if (p.armorRatio > 0) {
    const tilt = p.armorRatio < 0.5 ? -0.25 : -0.08;
    ctx.save();
    ctx.translate(0, -24);
    ctx.rotate(tilt);
    fillEllipse(ctx, 0, 0, 34, 12, P('#b8c2cc'), P('#4a5560'), 3);
    fillEllipse(ctx, -4, -3, 26, 6, P('#dfe6ec'));
    fillRoundRect(ctx, -7, -18, 14, 10, 4, P('#3a3a3a'), P('#1a1a1a'), 2);
    if (p.armorRatio < 0.5) {
      // 凹痕
      ctx.strokeStyle = P('#4a5560');
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-20, -2);
      ctx.lineTo(-12, 4);
      ctx.lineTo(-6, -2);
      ctx.moveTo(14, 0);
      ctx.lineTo(20, 5);
      ctx.stroke();
    }
    ctx.restore();
  } else {
    // 头顶小呆毛
    ctx.strokeStyle = P(OUTLINE);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -25);
    ctx.quadraticCurveTo(6, -36, 0, -40);
    ctx.stroke();
  }
  ctx.translate(0, -bob);
};

// ───────────── 饿疯跑者 ─────────────
const drawRunner: DrawFn = (ctx, P, p) => {
  const w = p.walk * 9;
  // 长腿
  ctx.strokeStyle = P('#b4561a');
  ctx.lineWidth = 6;
  for (let i = 0; i < 2; i++) {
    const a = Math.sin(w + i * Math.PI);
    const kneeX = 2 + a * 10;
    const footX = -2 + a * 16;
    ctx.beginPath();
    ctx.moveTo(4, 8);
    ctx.lineTo(kneeX, 24);
    ctx.lineTo(footX, 40 - Math.max(0, -a) * 5);
    ctx.stroke();
    fillEllipse(ctx, footX - 4, 40 - Math.max(0, -a) * 5, 7, 3.5, P('#5a2a0a'));
  }
  const lean = p.eating ? 0 : -0.18;
  const bob = Math.abs(Math.sin(w)) * -4 + (p.eating ? Math.sin(p.t * 16) * 3 : 0);
  ctx.save();
  ctx.translate(4, 8 + bob);
  ctx.rotate(lean);
  // 细长身体
  fillEllipse(ctx, 0, -22, 17, 30, P('#ff9a3c'), P(OUTLINE), 3);
  fillEllipse(ctx, 4, -14, 9, 16, P('#ffc07a'));
  // 胳膊挥动
  ctx.strokeStyle = P('#d9701f');
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-6, -24);
  ctx.lineTo(-22, -24 + Math.sin(w + Math.PI) * 10);
  ctx.moveTo(8, -24);
  ctx.lineTo(18, -18 + Math.sin(w) * 10);
  ctx.stroke();
  // 头部特征
  eye(ctx, P, -9, -36, 7.5, -0.7, -0.2);
  eye(ctx, P, 5, -37, 6, -0.7, -0.2);
  // 疯狂的螺旋眉
  ctx.strokeStyle = P(OUTLINE);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-17, -48);
  ctx.lineTo(-3, -44);
  ctx.stroke();
  mouth(ctx, P, -8, -18, 9, Math.max(0.5, p.chomp));
  // 舌头
  if (!p.eating) fillEllipse(ctx, -16, -12, 6, 3.5, P('#ff5b7a'), P(OUTLINE), 1.5, 0.4);
  // 汗珠
  const s = (p.t * 1.3 + p.phase) % 1;
  ctx.globalAlpha *= 1 - s;
  fillEllipse(ctx, 14 + s * 8, -48 + s * 6, 3, 4.5, '#9fdcff');
  ctx.restore();
};

// ───────────── 暴食巨兽 ─────────────
const drawGlutton: DrawFn = (ctx, P, p) => {
  const w = p.walk * 4;
  ctx.save();
  ctx.scale(1.55, 1.55);
  ctx.translate(0, -15);
  // 粗腿
  for (let i = 0; i < 2; i++) {
    const sw = Math.sin(w + i * Math.PI) * 5;
    fillRoundRect(ctx, -18 + i * 22 + sw, 26, 16, 18, 7, P('#7a1f2b'), P(OUTLINE), 3);
  }
  const bob = Math.abs(Math.sin(w)) * -2;
  ctx.translate(0, bob);
  // 巨大身体
  fillEllipse(ctx, 2, 4, 36, 34, P('#b8323f'), P(OUTLINE), 3.5);
  // 肚皮
  fillEllipse(ctx, 6, 14, 22, 20, P('#f0a37e'));
  ctx.strokeStyle = P('#c97a58');
  ctx.lineWidth = 1.5;
  for (const yy of [6, 14, 22]) {
    ctx.beginPath();
    ctx.moveTo(-8, yy);
    ctx.quadraticCurveTo(6, yy + 3, 20, yy);
    ctx.stroke();
  }
  // 小角
  for (const hx of [-16, 10]) {
    ctx.beginPath();
    ctx.moveTo(hx, -24);
    ctx.lineTo(hx + 4, -40);
    ctx.lineTo(hx + 9, -24);
    ctx.closePath();
    ctx.fillStyle = P('#f4e3c1');
    ctx.fill();
    ctx.strokeStyle = P(OUTLINE);
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // 眼睛（小而凶）
  eye(ctx, P, -18, -12, 5.5, -0.7, 0.2);
  eye(ctx, P, -4, -14, 5, -0.7, 0.2);
  ctx.strokeStyle = P(OUTLINE);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-26, -22);
  ctx.lineTo(-12, -17);
  ctx.moveTo(-9, -19);
  ctx.lineTo(2, -22);
  ctx.stroke();
  // 血盆大口
  const open = p.eating ? 0.4 + p.chomp * 0.6 : 0.25 + Math.sin(p.t * 2) * 0.1;
  const mh = 4 + open * 16;
  fillEllipse(ctx, -20, 6, 16, mh, P('#4a0612'), P(OUTLINE), 3);
  ctx.fillStyle = P('#ffffff');
  for (let i = 0; i < 4; i++) {
    const tx = -32 + i * 7;
    ctx.beginPath();
    ctx.moveTo(tx, 6 - mh + 2);
    ctx.lineTo(tx + 6, 6 - mh + 2);
    ctx.lineTo(tx + 3, 6 - mh + 8);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(tx, 6 + mh - 2);
    ctx.lineTo(tx + 6, 6 + mh - 2);
    ctx.lineTo(tx + 3, 6 + mh - 8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
};

const DRAWERS: Record<MonsterId, DrawFn> = {
  grub: drawGrub,
  potLid: drawPotLid,
  runner: drawRunner,
  glutton: drawGlutton,
};

export function drawMonster(ctx: CanvasRenderingContext2D, id: MonsterId, x: number, y: number, pose: MonsterPose, scale = 1): void {
  const eating = pose.eating ?? false;
  const full: Full = {
    t: pose.t,
    walk: pose.walk,
    phase: pose.phase ?? 0,
    eating,
    armorRatio: pose.armorRatio ?? 0,
    hpRatio: pose.hpRatio ?? 1,
    chomp: eating ? (Math.sin(pose.t * 14) + 1) / 2 : 0.15,
  };
  const death = pose.death ?? 0;
  const P = painter(pose.tint ?? NO_TINT);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  if (death > 0) ctx.globalAlpha *= Math.max(0, 1 - death);
  shadow(ctx, 0, 42, id === 'glutton' ? 52 : 30, id === 'glutton' ? 12 : 8);
  if (death > 0) {
    // 向后倒下
    ctx.translate(0, 42);
    ctx.rotate(Math.min(1, death * 1.6) * (Math.PI / 2.2));
    ctx.translate(0, -42);
  } else {
    // 行走左右摆动
    ctx.translate(0, 42);
    ctx.rotate(Math.sin(full.walk * 6) * 0.05);
    ctx.translate(0, -42);
  }
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  DRAWERS[id](ctx, P, full);
  ctx.restore();
}
