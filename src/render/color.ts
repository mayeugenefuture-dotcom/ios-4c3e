/**
 * 颜色工具：受击闪白 / 减速偏蓝通过对每个填充色做混合实现（无需离屏画布，iOS 也兼容）。
 */

export interface Tint {
  /** 混白程度 0~1（受击闪白） */
  white: number;
  /** 偏蓝程度 0~1（减速） */
  blue: number;
  /** 变暗程度 0~1（卡片不可用等） */
  dark?: number;
}

export const NO_TINT: Tint = { white: 0, blue: 0, dark: 0 };

type RGB = [number, number, number];

const parseCache = new Map<string, RGB>();

/** 解析 #rgb / #rrggbb */
export function parseHex(hex: string): RGB {
  let c = parseCache.get(hex);
  if (c) return c;
  let h = hex.startsWith('#') ? hex.slice(1) : hex;
  if (h.length === 3) h = h[0]! + h[0]! + h[1]! + h[1]! + h[2]! + h[2]!;
  const n = parseInt(h, 16);
  c = Number.isNaN(n) ? [255, 0, 255] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  parseCache.set(hex, c);
  return c;
}

function toHex(r: number, g: number, b: number): string {
  const v = (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
  return '#' + v.toString(16).padStart(6, '0');
}

/** 两色线性混合 */
export function mix(a: string, b: string, t: number): string {
  const ca = parseHex(a);
  const cb = parseHex(b);
  const k = Math.max(0, Math.min(1, t));
  return toHex(ca[0] + (cb[0] - ca[0]) * k, ca[1] + (cb[1] - ca[1]) * k, ca[2] + (cb[2] - ca[2]) * k);
}

const SLOW_BLUE = '#7fc4ff';

const tintCache = new Map<string, string>();

/** 对颜色应用 tint（量化缓存） */
export function tint(hex: string, t: Tint): string {
  const w = Math.round(t.white * 10);
  const b = Math.round(t.blue * 10);
  const d = Math.round((t.dark ?? 0) * 10);
  if (w === 0 && b === 0 && d === 0) return hex;
  const key = `${hex}|${w}|${b}|${d}`;
  let out = tintCache.get(key);
  if (out) return out;
  out = hex;
  if (b) out = mix(out, SLOW_BLUE, b / 10 * 0.55);
  if (d) out = mix(out, '#2a2a2a', d / 10 * 0.6);
  if (w) out = mix(out, '#ffffff', w / 10 * 0.85);
  if (tintCache.size > 4000) tintCache.clear();
  tintCache.set(key, out);
  return out;
}
