import { describe, expect, it } from 'vitest';
import { createGameSim } from '../../src/ui/simFactory';
import { LEVELS } from '../../src/data/levels';
import { DEFENDERS } from '../../src/data/defenders';
import { cardView, nextLevelId, waveBannerText, waveFlagPositions } from '../../src/ui/battleLogic';
import { createMemoryProgress } from '../../src/ui/progress';
import { mix, parseHex, tint } from '../../src/render/color';

const level1 = LEVELS[0]!;

describe('cardView', () => {
  it('能量足够且无冷却 → ready；放置后进入冷却', () => {
    const sim = createGameSim(level1, { seed: 1 });
    expect(cardView(sim.getState(), level1, 'cornShooter').status).toBe('ready');
    expect(sim.place('cornShooter', 0, 0)).toBe(true);
    const v = cardView(sim.getState(), level1, 'cornShooter');
    expect(v.status).toBe('cooldown');
    expect(v.cooldown).toBeCloseTo(1);
  });

  it('能量不足 → expensive；本关不可用 → locked', () => {
    const sim = createGameSim(level1, { seed: 1 });
    sim.place('cornShooter', 0, 0); // 150 - 100 = 50
    expect(cardView(sim.getState(), level1, 'toaster').status).toBe('ready');
    sim.place('toaster', 1, 0); // 0
    // 正式 sim 会把单帧 dt 截断到 maxFrameDt，需逐帧推进
    for (let t = 0; t < DEFENDERS.toaster.cooldown + 1; t += 0.05) sim.update(0.05);
    expect(cardView(sim.getState(), level1, 'toaster').status).toBe('expensive');
    expect(cardView(sim.getState(), level1, 'sushiGatling').status).toBe('locked');
  });
});

describe('波次 / 关卡', () => {
  it('旗帜位置在 (0,1]', () => {
    for (const l of LEVELS) {
      const f = waveFlagPositions(l);
      expect(f.length).toBeGreaterThan(0);
      for (const p of f) {
        expect(p).toBeGreaterThan(0);
        expect(p).toBeLessThanOrEqual(1);
      }
    }
  });

  it('波次提示文案', () => {
    expect(waveBannerText(false, false)).toBeNull();
    expect(waveBannerText(true, false)).toContain('一大波');
    expect(waveBannerText(true, true)).toBe('最后一波！');
  });

  it('nextLevelId', () => {
    expect(nextLevelId(LEVELS, 1)).toBe(2);
    expect(nextLevelId(LEVELS, LEVELS.length)).toBeNull();
  });
});

describe('内存进度', () => {
  it('通关解锁下一关，不超过最大关', () => {
    const p = createMemoryProgress(3);
    expect(p.getUnlockedLevel()).toBe(1);
    p.markLevelCleared(1);
    expect(p.getUnlockedLevel()).toBe(2);
    expect(p.isLevelCleared(1)).toBe(true);
    p.markLevelCleared(3);
    expect(p.getUnlockedLevel()).toBe(3);
  });

  it('设置读写', () => {
    const p = createMemoryProgress();
    expect(p.getSettings()).toEqual({ sfx: true, music: true });
    p.setSettings({ music: false });
    expect(p.getSettings()).toEqual({ sfx: true, music: false });
  });
});

describe('颜色 tint', () => {
  it('parse / mix / tint', () => {
    expect(parseHex('#fff')).toEqual([255, 255, 255]);
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(tint('#123456', { white: 0, blue: 0 })).toBe('#123456');
    expect(tint('#000000', { white: 1, blue: 0 })).not.toBe('#000000');
    const blue = parseHex(tint('#ff0000', { white: 0, blue: 1 }));
    expect(blue[2]).toBeGreaterThan(0);
  });
});
