import { describe, expect, it, vi } from 'vitest';
import { createRng, mulberry32 } from '../../src/core/rng';
import { EventBus } from '../../src/core/events';
import { computeViewport, cssToLogical } from '../../src/core/viewport';

describe('rng', () => {
  it('相同种子序列相同，不同种子不同', () => {
    const a = mulberry32(123);
    const b = mulberry32(123);
    const c = mulberry32(124);
    const sa = Array.from({ length: 5 }, a);
    expect(Array.from({ length: 5 }, b)).toEqual(sa);
    expect(Array.from({ length: 5 }, c)).not.toEqual(sa);
    for (const v of sa) expect(v >= 0 && v < 1).toBe(true);
  });

  it('int / pick / range 在范围内', () => {
    const r = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const n = r.int(0, 4);
      expect(Number.isInteger(n) && n >= 0 && n <= 4).toBe(true);
      const f = r.range(2, 3);
      expect(f >= 2 && f < 3).toBe(true);
      expect(['a', 'b']).toContain(r.pick(['a', 'b']));
    }
    expect(() => r.pick([])).toThrow();
  });
});

describe('EventBus', () => {
  type E = { a: number; b: string };
  it('on / emit / off / once', () => {
    const bus = new EventBus<E>();
    const fa = vi.fn();
    const fb = vi.fn();
    const off = bus.on('a', fa);
    bus.once('b', fb);
    bus.emit('a', 1);
    bus.emit('b', 'x');
    bus.emit('b', 'y');
    off();
    bus.emit('a', 2);
    expect(fa).toHaveBeenCalledTimes(1);
    expect(fa).toHaveBeenCalledWith(1);
    expect(fb).toHaveBeenCalledTimes(1);
    expect(fb).toHaveBeenCalledWith('x');
    expect(bus.listenerCount('b')).toBe(0);
  });

  it('监听器抛错不影响其他监听器', () => {
    const bus = new EventBus<E>();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const ok = vi.fn();
    bus.on('a', () => {
      throw new Error('boom');
    });
    bus.on('a', ok);
    bus.emit('a', 1);
    expect(ok).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('viewport', () => {
  it('等比缩放并居中（宽屏左右留边）', () => {
    const vp = computeViewport(2560, 1080, 2);
    expect(vp.scale).toBeCloseTo(1.5);
    expect(vp.offsetX).toBeCloseTo((2560 - 1920) / 2);
    expect(vp.offsetY).toBeCloseTo(0);
    const p = cssToLogical(vp, vp.offsetX + 1920, 1080);
    expect(p.x).toBeCloseTo(1280);
    expect(p.y).toBeCloseTo(720);
  });

  it('高屏上下留边', () => {
    const vp = computeViewport(640, 720);
    expect(vp.scale).toBeCloseTo(0.5);
    expect(vp.offsetY).toBeCloseTo((720 - 360) / 2);
    expect(cssToLogical(vp, 0, vp.offsetY)).toEqual({ x: 0, y: 0 });
  });
});
