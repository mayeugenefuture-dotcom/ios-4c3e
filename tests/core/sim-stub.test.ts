import { describe, expect, it } from 'vitest';
import { createGameSim } from '../../src/core/sim-stub';
import { DEFENDER_IDS, type CreateGameSim, type LevelDef } from '../../src/core/types';
import { DEFENDERS } from '../../src/data/defenders';
import { LEVELS } from '../../src/data/levels';

const level1 = LEVELS[0]!;

describe('sim-stub', () => {
  it('满足 CreateGameSim 签名', () => {
    const f: CreateGameSim = createGameSim;
    expect(typeof f).toBe('function');
  });

  it('返回合法初始状态', () => {
    for (const level of LEVELS) {
      const s = createGameSim(level, { seed: 42 }).getState();
      expect(s.levelId).toBe(level.id);
      expect(s.time).toBe(0);
      expect(s.energy).toBe(level.startEnergy);
      expect(s.status).toBe('playing');
      expect(s.totalWaves).toBe(level.waves.length);
      expect(s.waveIndex).toBe(-1);
      expect(s.progress).toBe(0);
      expect(s.defenders).toEqual([]);
      expect(s.monsters).toEqual([]);
      expect(s.projectiles).toEqual([]);
      expect(s.energyDrops).toEqual([]);
      expect(s.events).toEqual([]);
      for (const id of DEFENDER_IDS) expect(s.cardCooldowns[id]).toBeGreaterThanOrEqual(0);
    }
  });

  it('update 推进时间且不报错', () => {
    const sim = createGameSim(level1);
    for (let i = 0; i < 600; i++) sim.update(1 / 60);
    expect(sim.getState().time).toBeCloseTo(10, 5);
    sim.update(0);
    sim.update(-1);
    sim.update(Number.NaN);
    expect(sim.getState().time).toBeCloseTo(10, 5);
  });

  it('place 扣能量、进冷却、占格并产生事件', () => {
    const sim = createGameSim(level1);
    expect(sim.canPlace('toaster', 0, 0)).toBe(true);
    expect(sim.place('toaster', 0, 0)).toBe(true);
    const s = sim.getState();
    expect(s.energy).toBe(level1.startEnergy - DEFENDERS.toaster.cost);
    expect(s.cardCooldowns.toaster).toBe(DEFENDERS.toaster.cooldown);
    expect(s.defenders).toHaveLength(1);
    expect(s.defenders[0]).toMatchObject({ id: 'toaster', row: 0, col: 0, hp: 300, maxHp: 300 });
    // 冷却中 / 格子被占
    expect(sim.canPlace('toaster', 1, 0)).toBe(false);
    expect(sim.canPlace('cornShooter', 0, 0)).toBe(false);
    // 事件在下一次 update 中可见
    sim.update(1 / 60);
    expect(sim.getState().events).toEqual([
      expect.objectContaining({ type: 'defenderPlaced', defender: 'toaster', row: 0, col: 0 }),
    ]);
    sim.update(1 / 60);
    expect(sim.getState().events).toEqual([]);
  });

  it('拒绝非法放置：越界、本关不可用、能量不足', () => {
    const sim = createGameSim(level1);
    expect(sim.canPlace('cornShooter', -1, 0)).toBe(false);
    expect(sim.canPlace('cornShooter', 0, 9)).toBe(false);
    expect(sim.canPlace('cornShooter', 5, 0)).toBe(false);
    expect(sim.canPlace('cornShooter', 0.5, 0)).toBe(false);
    expect(sim.place('sushiGatling', 0, 0)).toBe(false);
    expect(sim.place('cornShooter', 0, 0)).toBe(true); // 150 → 50
    expect(sim.canPlace('toaster', 1, 1)).toBe(true); // 50 够
    expect(sim.place('toaster', 1, 1)).toBe(true); // → 0
    sim.update(100);
    expect(sim.canPlace('cornShooter', 2, 2)).toBe(false); // 冷却好了但能量不足
  });

  it('冷却随时间结束', () => {
    const sim = createGameSim(level1);
    sim.place('toaster', 0, 0);
    sim.update(DEFENDERS.toaster.cooldown + 0.01);
    expect(sim.getState().cardCooldowns.toaster).toBe(0);
    expect(sim.canPlace('toaster', 0, 1)).toBe(true);
  });

  it('removeDefender 铲除', () => {
    const sim = createGameSim(level1);
    sim.place('toaster', 2, 3);
    expect(sim.removeDefender(2, 4)).toBe(false);
    expect(sim.removeDefender(2, 3)).toBe(true);
    expect(sim.getState().defenders).toHaveLength(0);
  });

  it('collectEnergy 对不存在的 uid 返回 0', () => {
    const sim = createGameSim(level1);
    expect(sim.collectEnergy(12345)).toBe(0);
  });

  it('pause / resume', () => {
    const sim = createGameSim(level1);
    sim.pause();
    expect(sim.getState().status).toBe('paused');
    sim.update(1);
    expect(sim.getState().time).toBe(0);
    expect(sim.canPlace('toaster', 0, 0)).toBe(false);
    sim.resume();
    expect(sim.getState().status).toBe('playing');
    sim.update(1);
    expect(sim.getState().time).toBe(1);
  });

  it('开局即在冷却的卡片（如菠萝盾）不能立即放置', () => {
    const level: LevelDef = { ...LEVELS[1]!, startEnergy: 1000 };
    const sim = createGameSim(level);
    expect(sim.canPlace('pineapple', 0, 0)).toBe(false);
    sim.update(DEFENDERS.pineapple.cooldown);
    expect(sim.canPlace('pineapple', 0, 0)).toBe(true);
  });
});
