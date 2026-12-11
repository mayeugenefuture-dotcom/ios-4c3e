import { describe, expect, it } from 'vitest';
import { DEFENDER_IDS, GRID_ROWS, MONSTER_IDS } from '../../src/core/types';
import { DEFENDERS } from '../../src/data/defenders';
import { MONSTERS } from '../../src/data/monsters';
import { LEVELS, getLevel, getLevelMonsters } from '../../src/data/levels';
import { GAME_CONFIG } from '../../src/data/config';

describe('防御者数据', () => {
  it('包含全部 6 种且 id 与 key 一致', () => {
    expect(Object.keys(DEFENDERS).sort()).toEqual([...DEFENDER_IDS].sort());
    expect(DEFENDER_IDS).toHaveLength(6);
    for (const id of DEFENDER_IDS) expect(DEFENDERS[id].id).toBe(id);
  });

  it('数值为正且自洽', () => {
    for (const d of Object.values(DEFENDERS)) {
      expect(d.name.length).toBeGreaterThan(0);
      expect(d.cost).toBeGreaterThan(0);
      expect(d.hp).toBeGreaterThan(0);
      expect(d.cooldown).toBeGreaterThan(0);
      expect(d.attackInterval).toBeGreaterThanOrEqual(0);
      if (d.projectile) {
        expect(d.attackInterval).toBeGreaterThan(0);
        expect(d.damage).toBeGreaterThan(0);
        expect(d.shotsPerAttack).toBeGreaterThanOrEqual(1);
      }
      if (d.role === 'producer') {
        expect(d.produceAmount).toBeGreaterThan(0);
        expect(d.produceInterval).toBeGreaterThan(0);
      }
      if (d.role === 'bomb') {
        expect(d.fuse).toBeGreaterThan(0);
        expect(d.explosionRadius).toBeGreaterThan(0);
        expect(d.explosionDamage).toBeGreaterThan(0);
        expect(d.oneShot).toBe(true);
      }
    }
  });

  it('符合平衡参考值', () => {
    expect(DEFENDERS.toaster).toMatchObject({ cost: 50, produceAmount: 25, produceInterval: 24 });
    expect(DEFENDERS.cornShooter).toMatchObject({ cost: 100, attackInterval: 1.4, damage: 20 });
    expect(DEFENDERS.iceCream).toMatchObject({ cost: 175, damage: 20, slow: { factor: 0.5, duration: 3 } });
    expect(DEFENDERS.pineapple).toMatchObject({ cost: 50, hp: 4000 });
    expect(DEFENDERS.chiliBomb).toMatchObject({ cost: 150, fuse: 1, explosionRadius: 1, explosionDamage: 1800 });
    expect(DEFENDERS.sushiGatling).toMatchObject({ cost: 200, attackInterval: 1.4, shotsPerAttack: 2 });
  });
});

describe('怪物数据', () => {
  it('包含全部 4 种且 id 与 key 一致', () => {
    expect(Object.keys(MONSTERS).sort()).toEqual([...MONSTER_IDS].sort());
    for (const id of MONSTER_IDS) expect(MONSTERS[id].id).toBe(id);
  });

  it('数值为正', () => {
    for (const m of Object.values(MONSTERS)) {
      expect(m.hp).toBeGreaterThan(0);
      expect(m.armorHp).toBeGreaterThanOrEqual(0);
      expect(m.speed).toBeGreaterThan(0);
      expect(m.biteDps).toBeGreaterThan(0);
      expect(m.weight).toBeGreaterThan(0);
    }
  });

  it('符合平衡参考值', () => {
    expect(MONSTERS.grub).toMatchObject({ hp: 200, speed: 0.2, biteDps: 100 });
    expect(MONSTERS.potLid.armorHp).toBe(370);
    expect(MONSTERS.runner).toMatchObject({ hp: 180, speed: 0.45 });
    expect(MONSTERS.glutton).toMatchObject({ hp: 3000, speed: 0.12, instantKill: true, boss: true });
  });
});

describe('关卡数据', () => {
  it('共 10 关，id 唯一且为 1..10 连续', () => {
    expect(LEVELS).toHaveLength(10);
    expect(LEVELS.map((l) => l.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('getLevel 可按 id 获取', () => {
    for (const l of LEVELS) expect(getLevel(l.id)).toBe(l);
    expect(getLevel(0)).toBeUndefined();
    expect(getLevel(11)).toBeUndefined();
  });

  it('引用的防御者/怪物都存在，数值合法', () => {
    for (const l of LEVELS) {
      expect(l.name.length).toBeGreaterThan(0);
      expect(l.startEnergy).toBeGreaterThan(0);
      expect(l.availableDefenders.length).toBeGreaterThan(0);
      expect(new Set(l.availableDefenders).size).toBe(l.availableDefenders.length);
      for (const d of l.availableDefenders) expect(DEFENDERS[d]).toBeDefined();
      if (l.rewardDefender) expect(DEFENDERS[l.rewardDefender]).toBeDefined();
      expect(l.waves.length).toBeGreaterThan(0);
      for (const w of l.waves) {
        expect(w.delay).toBeGreaterThanOrEqual(0);
        expect(w.spawns.length).toBeGreaterThan(0);
        for (const s of w.spawns) {
          expect(MONSTERS[s.monster]).toBeDefined();
          expect(Number.isInteger(s.count) && s.count > 0).toBe(true);
          expect(s.interval).toBeGreaterThanOrEqual(0);
          if (s.offset !== undefined) expect(s.offset).toBeGreaterThanOrEqual(0);
          if (s.row !== undefined) {
            expect(Number.isInteger(s.row)).toBe(true);
            expect(s.row).toBeGreaterThanOrEqual(0);
            expect(s.row).toBeLessThan(GRID_ROWS);
          }
        }
      }
    }
  });

  it('第 1 关只有吐司机 + 玉米炮手，且不超过 3 波', () => {
    const l1 = LEVELS[0]!;
    expect([...l1.availableDefenders].sort()).toEqual(['cornShooter', 'toaster']);
    expect(l1.waves.length).toBeLessThanOrEqual(3);
  });

  it('防御者逐步解锁：后一关包含前一关的全部防御者，奖励在下一关可用', () => {
    for (let i = 1; i < LEVELS.length; i++) {
      const prev = LEVELS[i - 1]!;
      const cur = LEVELS[i]!;
      for (const d of prev.availableDefenders) expect(cur.availableDefenders).toContain(d);
      if (prev.rewardDefender) expect(cur.availableDefenders).toContain(prev.rewardDefender);
    }
    expect([...LEVELS[LEVELS.length - 1]!.availableDefenders].sort()).toEqual([...DEFENDER_IDS].sort());
  });

  it('所有怪物都在某关出现；Boss 只在最后一关出现', () => {
    const seen = new Set(LEVELS.flatMap((l) => getLevelMonsters(l)));
    for (const id of MONSTER_IDS) expect(seen.has(id)).toBe(true);
    const last = LEVELS[LEVELS.length - 1]!;
    expect(getLevelMonsters(last)).toContain('glutton');
    for (const l of LEVELS.slice(0, -1)) expect(getLevelMonsters(l)).not.toContain('glutton');
  });

  it('第 1 关只出现馋嘴虫', () => {
    expect(getLevelMonsters(LEVELS[0]!)).toEqual(['grub']);
  });
});

describe('全局配置', () => {
  it('数值为正', () => {
    for (const [k, v] of Object.entries(GAME_CONFIG)) {
      expect(v, k).toBeGreaterThan(0);
    }
  });
});
