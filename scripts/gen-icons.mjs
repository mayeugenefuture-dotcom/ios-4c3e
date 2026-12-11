#!/usr/bin/env node
/**
 * 美食守卫战 —— 原创图标 / 启动图生成脚本（纯 Node，无第三方依赖）。
 *
 * 图案：橙色底 + 金边盾牌 + 撒满彩色糖针的粉色甜甜圈（“守卫美食”）。
 * 全部由简单几何形状程序化绘制，超采样抗锯齿后用 zlib 编码为 PNG。
 *
 * 用法：node scripts/gen-icons.mjs        （或 npm run icons）
 * 输出：
 *   public/icons/*.png                         PWA / apple-touch-icon / favicon
 *   android/app/src/main/res/mipmap-*          Android 启动器图标（传统 + 圆形 + 自适应前景）
 *   android/app/src/main/res/drawable*         Android 启动图 splash.png
 *   ios/App/App/Assets.xcassets/...            iOS AppIcon（1024，无透明）与 Splash
 * 原生工程目录不存在时自动跳过对应部分。
 */
import { deflateSync } from 'node:zlib';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------- 颜色
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const C = {
  bgTop: hex('#FFA24A'),
  bgBottom: hex('#E8572A'),
  shieldRim: hex('#FFC93C'),
  shieldRimDark: hex('#D9971E'),
  shieldInner: hex('#FFF3D6'),
  shieldInnerShade: hex('#F7DDB0'),
  dough: hex('#C98447'),
  doughDark: hex('#9E5F2C'),
  icing: hex('#FF7AA8'),
  icingLight: hex('#FFB3CC'),
  shadow: hex('#E2BE86'),
  splashBg: hex('#1D1410'),
};
const SPRINKLE_COLORS = ['#FFFFFF', '#5BD1F0', '#FFE14D', '#7BE07B', '#B58CFF'].map(hex);
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
const clamp01 = (v) => Math.max(0, Math.min(1, v));

// ---------------------------------------------------------------- 形状（单位坐标，中心为原点，范围约 [-0.5, 0.5]）
function insideRoundRect(x, y, half, r) {
  const qx = Math.abs(x) - (half - r);
  const qy = Math.abs(y) - (half - r);
  if (qx <= 0 || qy <= 0) return Math.abs(x) <= half && Math.abs(y) <= half;
  return qx * qx + qy * qy <= r * r;
}

// 盾牌：上沿微弧，两侧竖直，下部收成尖
function shieldHalfWidth(y, k) {
  const top = -0.38 * k; // 上沿
  const mid = 0.04 * k;
  const bottom = 0.44 * k;
  const w = 0.34 * k;
  if (y < top || y > bottom) return -1;
  if (y <= mid) return w;
  const t = (y - mid) / (bottom - mid);
  return w * Math.pow(Math.cos((t * Math.PI) / 2), 0.75);
}
function insideShield(x, y, k) {
  // 上沿中间略微下凹，形成徽章感
  const dip = 0.035 * k * (1 - Math.pow(x / (0.34 * k), 2));
  if (y < -0.38 * k + Math.max(0, dip)) return false;
  const hw = shieldHalfWidth(y, k);
  return hw >= 0 && Math.abs(x) <= hw;
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = clamp01(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

// 糖针：固定位置的小胶囊，分布在糖霜环上（确定性伪随机）
const SPRINKLES = (() => {
  const list = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.25;
    const r = 0.135 + (i % 2 ? 0.035 : 0) + rnd() * 0.015;
    const cx = Math.cos(a) * r;
    const cy = Math.sin(a) * r;
    const rot = rnd() * Math.PI;
    const len = 0.018;
    list.push({
      ax: cx - Math.cos(rot) * len,
      ay: cy - Math.sin(rot) * len,
      bx: cx + Math.cos(rot) * len,
      by: cy + Math.sin(rot) * len,
      color: SPRINKLE_COLORS[i % SPRINKLE_COLORS.length],
    });
  }
  return list;
})();

/** 前景徽章（盾牌 + 甜甜圈），返回 RGB 或 null（透明） */
function emblem(x, y) {
  // 盾牌外框
  if (!insideShield(x, y - 0.02, 1)) return null;
  if (!insideShield(x, y - 0.02 - 0.004, 0.86)) {
    return y < 0.02 ? C.shieldRim : C.shieldRimDark;
  }
  // 甜甜圈
  const dx = x;
  const dy = y + 0.005;
  const r = Math.hypot(dx, dy);
  const ang = Math.atan2(dy, dx);
  const outer = 0.225;
  const hole = 0.07;
  if (r <= outer && r >= hole) {
    // 糖霜：外缘波浪状
    const icingOuter = 0.19 + 0.014 * Math.sin(ang * 7 + 0.6) + 0.006 * Math.sin(ang * 13);
    const icingInner = 0.088;
    if (r <= icingOuter && r >= icingInner) {
      for (const s of SPRINKLES) {
        if (distToSegment(dx, dy, s.ax, s.ay, s.bx, s.by) <= 0.009) return s.color;
      }
      // 左上高光
      const hl = clamp01(1 - Math.hypot(dx + 0.07, dy + 0.08) / 0.09);
      return mix(C.icing, C.icingLight, hl * 0.8);
    }
    // 面团：下侧略暗
    return mix(C.dough, C.doughDark, clamp01((dy + 0.1) / 0.35));
  }
  // 甜甜圈投影
  if (Math.hypot(dx - 0.02, (dy - 0.03) * 1.05) <= outer) return C.shadow;
  // 盾牌内底：上亮下暗
  return mix(C.shieldInner, C.shieldInnerShade, clamp01((y + 0.3) / 0.75));
}

function background(x, y) {
  const t = clamp01(y + 0.5);
  const base = mix(C.bgTop, C.bgBottom, t);
  const glow = clamp01(1 - Math.hypot(x + 0.15, y + 0.2) / 0.55) * 0.25;
  return mix(base, [255, 230, 170], glow);
}

/**
 * 生成图标采样函数。
 * @param {'square'|'rounded'|'circle'|'none'} bg  背景形状（none = 透明背景）
 * @param {number} scale  徽章缩放（1 = 占满 0..1 画布）
 */
function iconSampler(bg, scale) {
  return (x, y) => {
    const ex = x / scale;
    const ey = y / scale;
    const e = emblem(ex, ey);
    let inBg = false;
    if (bg === 'square') inBg = true;
    else if (bg === 'rounded') inBg = insideRoundRect(x, y, 0.5, 0.2);
    else if (bg === 'circle') inBg = x * x + y * y <= 0.25;
    if (e && (inBg || bg === 'none')) return [...e, 255];
    if (inBg) return [...background(x, y), 255];
    return null;
  };
}

// ---------------------------------------------------------------- 光栅化 + PNG 编码
function render(w, h, sample, { ss = 4, fill = null, region = null } = {}) {
  const buf = Buffer.alloc(w * h * 4);
  const size = Math.min(w, h);
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const o = (py * w + px) * 4;
      if (fill) {
        buf[o] = fill[0];
        buf[o + 1] = fill[1];
        buf[o + 2] = fill[2];
        buf[o + 3] = 255;
      }
      // region：仅在指定方形区域内采样（启动图加速）
      let ox = (w - size) / 2;
      let oy = (h - size) / 2;
      let rs = size;
      if (region) {
        rs = region;
        ox = (w - rs) / 2;
        oy = (h - rs) / 2;
        if (px < ox - 1 || px > ox + rs + 1 || py < oy - 1 || py > oy + rs + 1) continue;
      }
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const ux = (px + (sx + 0.5) / ss - ox) / rs - 0.5;
          const uy = (py + (sy + 0.5) / ss - oy) / rs - 0.5;
          const c = sample(ux, uy);
          if (c) {
            const al = c[3] / 255;
            r += c[0] * al;
            g += c[1] * al;
            b += c[2] * al;
            a += al;
          }
        }
      }
      const n = ss * ss;
      if (a === 0) continue;
      const cov = a / n;
      const cr = r / a, cg = g / a, cb = b / a;
      if (fill) {
        buf[o] = Math.round(lerp(fill[0], cr, cov));
        buf[o + 1] = Math.round(lerp(fill[1], cg, cov));
        buf[o + 2] = Math.round(lerp(fill[2], cb, cov));
      } else {
        buf[o] = Math.round(cr);
        buf[o + 1] = Math.round(cg);
        buf[o + 2] = Math.round(cb);
        buf[o + 3] = Math.round(cov * 255);
      }
    }
  }
  return buf;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
/** 编码 PNG；alpha=false 时输出 RGB（iOS AppIcon 要求无透明通道） */
function encodePNG(w, h, rgba, alpha = true) {
  const ch = alpha ? 4 : 3;
  const raw = Buffer.alloc((w * ch + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * ch + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 4;
      const di = y * (w * ch + 1) + 1 + x * ch;
      raw[di] = rgba[si];
      raw[di + 1] = rgba[si + 1];
      raw[di + 2] = rgba[si + 2];
      if (alpha) raw[di + 3] = rgba[si + 3];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = alpha ? 6 : 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

let count = 0;
function write(rel, w, h, sample, opts = {}) {
  const file = join(ROOT, rel);
  mkdirSync(dirname(file), { recursive: true });
  const rgba = render(w, h, sample, opts);
  writeFileSync(file, encodePNG(w, h, rgba, opts.alpha ?? !opts.fill));
  count++;
  console.log(`  ${rel} (${w}x${h})`);
}

// ---------------------------------------------------------------- 输出清单
console.log('PWA / Web 图标:');
write('public/icons/icon-192.png', 192, 192, iconSampler('rounded', 0.92));
write('public/icons/icon-512.png', 512, 512, iconSampler('rounded', 0.92));
// maskable：全出血背景，徽章缩在 80% 安全区内
write('public/icons/icon-maskable-512.png', 512, 512, iconSampler('square', 0.72), { alpha: false });
write('public/icons/apple-touch-icon.png', 180, 180, iconSampler('square', 0.86), { alpha: false });
write('public/icons/favicon-32.png', 32, 32, iconSampler('rounded', 0.95));

const androidRes = 'android/app/src/main/res';
if (existsSync(join(ROOT, androidRes))) {
  console.log('Android 图标:');
  const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, f] of Object.entries(densities)) {
    const s = Math.round(48 * f);
    const fg = Math.round(108 * f);
    write(`${androidRes}/mipmap-${d}/ic_launcher.png`, s, s, iconSampler('rounded', 0.86));
    write(`${androidRes}/mipmap-${d}/ic_launcher_round.png`, s, s, iconSampler('circle', 0.8));
    // 自适应图标前景：108dp 画布，安全区为中心 66dp
    write(`${androidRes}/mipmap-${d}/ic_launcher_foreground.png`, fg, fg, iconSampler('none', 0.6));
  }
  writeFileSync(
    join(ROOT, androidRes, 'values/ic_launcher_background.xml'),
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#F27A35</color>\n</resources>\n',
  );
  console.log('Android 启动图:');
  const splash = {
    drawable: [480, 320],
    'drawable-land-mdpi': [480, 320],
    'drawable-land-hdpi': [800, 480],
    'drawable-land-xhdpi': [1280, 720],
    'drawable-land-xxhdpi': [1600, 960],
    'drawable-land-xxxhdpi': [1920, 1280],
    'drawable-port-mdpi': [320, 480],
    'drawable-port-hdpi': [480, 800],
    'drawable-port-xhdpi': [720, 1280],
    'drawable-port-xxhdpi': [960, 1600],
    'drawable-port-xxxhdpi': [1280, 1920],
  };
  for (const [dir, [w, h]] of Object.entries(splash)) {
    write(`${androidRes}/${dir}/splash.png`, w, h, iconSampler('rounded', 0.9), {
      fill: C.splashBg,
      region: Math.round(Math.min(w, h) * 0.4),
      ss: 3,
    });
  }
} else {
  console.log('（跳过 Android：未找到 android/ 工程）');
}

const iosAssets = 'ios/App/App/Assets.xcassets';
if (existsSync(join(ROOT, iosAssets))) {
  console.log('iOS 图标与启动图:');
  write(`${iosAssets}/AppIcon.appiconset/AppIcon-512@2x.png`, 1024, 1024, iconSampler('square', 0.86), {
    alpha: false,
    ss: 3,
  });
  for (const name of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
    write(`${iosAssets}/Splash.imageset/${name}`, 2732, 2732, iconSampler('rounded', 0.9), {
      fill: C.splashBg,
      region: 600,
      ss: 3,
    });
  }
} else {
  console.log('（跳过 iOS：未找到 ios/ 工程）');
}

console.log(`完成，共生成 ${count} 个 PNG。`);
