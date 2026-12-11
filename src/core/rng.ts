/**
 * 可播种随机数（mulberry32）。相同种子产生相同序列，便于测试与回放。
 */

/** 返回一个 [0,1) 均匀分布的随机函数 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function next(): number {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 带便捷方法的随机数生成器 */
export interface Rng {
  /** [0,1) */
  next(): number;
  /** [min, max) 浮点 */
  range(min: number, max: number): number;
  /** [min, max] 整数（含两端） */
  int(min: number, max: number): number;
  /** 从非空数组中随机取一个 */
  pick<T>(arr: readonly T[]): T;
  /** 以概率 p 返回 true */
  chance(p: number): boolean;
}

/** 创建随机数生成器；不传种子时使用基于时间的种子 */
export function createRng(seed: number = (Date.now() ^ 0x5eed) >>> 0): Rng {
  const next = mulberry32(seed);
  return {
    next,
    range: (min, max) => min + next() * (max - min),
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick<T>(arr: readonly T[]): T {
      if (arr.length === 0) throw new Error('Rng.pick: empty array');
      return arr[Math.floor(next() * arr.length)] as T;
    },
    chance: (p) => next() < p,
  };
}
