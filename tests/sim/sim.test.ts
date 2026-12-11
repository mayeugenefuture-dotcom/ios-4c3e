import { describe, expect, it } from 'vitest';
import { createGameSim as stubFactory } from '../../src/core/sim-stub';
import type { CreateGameSim, DefenderId, EffectEvent, GameSim, LevelDef } from '../../src/core/types';
import { GAME_CONFIG } from '../../src/data/config';
import { DEFENDERS } from '../../src/data/defenders';
import { LEVELS } from '../../src/data/levels';
import { MONSTERS } from '../../src/data/monsters';
import { advance, buildWaveSchedule, createGameSim, createSim } from '../../src/sim';

const level1 = LEVELS[0]!;
const STEP = GAME_CONFIG.fixedStep;

/** 自定义测试关卡：默认无天降能量、能量充足、只有一个很久以后才开始的波次（避免立即判胜） */
function testLevel(extra: Partial<LevelDef> = {}): LevelDef {
  return {
    ...level1,
    startEnergy: 5000,
    availableDefenders: ['toaster', 'cornShooter', 'iceCream', 'pineapple', 'chiliBomb', 'sushiGatling'],
    skyEnergy: false,
    waves: [{ delay: 1e6, spawns: [{ monster: 'grub', count: 1, interval: 0 }] }],
    ...extra,
  };
}

/** 推进并收集期间产生的全部事件 */
function runCollect(sim: GameSim, seconds: number): EffectEvent[] {
  const out: EffectEvent[] = [];
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i++) {
    sim.update(STEP);
    out.push(...sim.getState().events);
  }
  return out;
}

/**
 * 一个简单的“玩家”：自动收集落地的能量；
 * 优先给有怪物、但射手不足的行补玉米炮手；其余时间按经济计划摆放（先吐司机再补射手）。
 */
function botStep(sim: GameSim, plan: [DefenderId, number, number][]): void {
  const s = sim.getState();
  for (const d of [...s.energyDrops]) if (d.y >= d.targetY) sim.collectEnergy(d.uid);
  // 第一轮：每个有怪的行至少 1 个射手；第二轮：怪多的行补到 2 个
  for (const want of [1, 2]) {
    for (let row = 0; row < 5; row++) {
      const threats = s.monsters.filter((m) => m.row === row).length;
      if (threats === 0) continue;
      const shooters = s.defenders.filter((d) => d.row === row && d.id === 'cornShooter').length;
      if (shooters >= Math.min(want, threats)) continue;
      const col = [1, 2, 3, 4].find((c) => !s.defenders.some((d) => d.row === row && d.col === c));
      if (col === undefined) continue;
      if (!sim.place('cornShooter', row, col)) return; // 等能量 / 冷却，先不花在别处
    }
  }
  for (const [id, r, c] of plan) {
    if (s.defenders.some((d) => d.row === r && d.col === c)) continue;
    sim.place(id, r, c);
    return; // 严格按顺序：当前目标放不下就等待
  }
}

function playLevel(level: LevelDef, seed: number, plan: [DefenderId, number, number][] | null) {
  const sim = createSim(level, { seed });
  const log: EffectEvent[] = [];
  let guard = 0;
  while (sim.getState().status === 'playing' && guard++ < 60 * 60 * 15) {
    if (plan) botStep(sim, plan);
    sim.update(STEP);
    log.push(...sim.getState().events);
  }
  return { sim, log, state: sim.getState() };
}

const LEVEL1_PLAN: [DefenderId, number, number][] = [
  ['cornShooter', 2, 1],
  ['toaster', 2, 0],
  ['toaster', 1, 0],
  ['toaster', 3, 0],
  ['toaster', 0, 0],
  ['toaster', 4, 0],
  ['cornShooter', 1, 1],
  ['cornShooter', 3, 1],
  ['cornShooter', 0, 1],
  ['cornShooter', 4, 1],
  ['cornShooter', 2, 2],
  ['cornShooter', 1, 2],
  ['cornShooter', 3, 2],
  ['cornShooter', 0, 2],
  ['cornShooter', 4, 2],
];

describe('sim 工厂与初始状态', () => {
  it('签名与 sim-stub 一致', () => {
    const a: CreateGameSim = createSim;
    const b: CreateGameSim = createGameSim;
    const c: CreateGameSim = stubFactory;
    expect([typeof a, typeof b, typeof c]).toEqual(['function', 'function', 'function']);
  });

  it('初始状态合法', () => {
    for (const level of LEVELS) {
      const s = createSim(level, { seed: 1 }).getState();
      expect(s).toMatchObject({
        levelId: level.id,
        time: 0,
        energy: level.startEnergy,
        waveIndex: -1,
        totalWaves: level.waves.length,
        progress: 0,
        status: 'playing',
      });
      expect(s.defenders).toEqual([]);
      expect(s.monsters).toEqual([]);
    }
  });

  it('固定步长：大 dt 被截断，小 dt 累积', () => {
    const sim = createSim(testLevel());
    sim.update(10);
    expect(sim.getState().time).toBeCloseTo(GAME_CONFIG.maxFrameDt, 6);
    const t0 = sim.getState().time;
    sim.update(STEP / 2);
    expect(sim.getState().time).toBe(t0);
    sim.update(STEP / 2);
    expect(sim.getState().time).toBeCloseTo(t0 + STEP, 9);
    sim.update(Number.NaN);
    sim.update(-1);
    expect(sim.getState().time).toBeCloseTo(t0 + STEP, 9);
  });
});

describe('摆放合法性与资源', () => {
  it('越界、非整数、本关不可用、能量不足、冷却、占格均被拒绝', () => {
    const sim = createSim(level1, { seed: 3 });
    expect(sim.canPlace('cornShooter', -1, 0)).toBe(false);
    expect(sim.canPlace('cornShooter', 5, 0)).toBe(false);
    expect(sim.canPlace('cornShooter', 0, 9)).toBe(false);
    expect(sim.canPlace('cornShooter', 0, 1.5)).toBe(false);
    expect(sim.canPlace('pineapple', 0, 0)).toBe(false); // 第一关不可用
    expect(sim.place('cornShooter', 0, 0)).toBe(true); // 150 → 50
    expect(sim.getState().energy).toBe(50);
    expect(sim.canPlace('toaster', 0, 0)).toBe(false); // 占格
    expect(sim.canPlace('cornShooter', 1, 0)).toBe(false); // 冷却 + 能量不足
    expect(sim.place('toaster', 1, 0)).toBe(true); // 50 → 0
    expect(sim.getState().energy).toBe(0);
    advance(sim, DEFENDERS.cornShooter.cooldown + 0.1);
    expect(sim.getState().cardCooldowns.cornShooter).toBe(0);
    expect(sim.canPlace('cornShooter', 1, 1)).toBe(false); // 能量不足
  });

  it('暂停 / 结束时不能摆放；暂停不推进时间但事件会并入', () => {
    const sim = createSim(testLevel());
    sim.place('toaster', 0, 0);
    sim.pause();
    expect(sim.canPlace('toaster', 1, 0)).toBe(false);
    sim.update(1);
    expect(sim.getState().time).toBe(0);
    expect(sim.getState().events.map((e) => e.type)).toEqual(['defenderPlaced']);
    sim.resume();
    sim.update(STEP);
    expect(sim.getState().events).toEqual([]);
  });

  it('开局冷却的卡片需要等待', () => {
    const sim = createSim(testLevel());
    expect(sim.canPlace('pineapple', 0, 0)).toBe(false);
    advance(sim, DEFENDERS.pineapple.cooldown + 0.05);
    expect(sim.canPlace('pineapple', 0, 0)).toBe(true);
  });

  it('吐司机产出能量，收集后增加能量；铲除不返还', () => {
    const sim = createSim(testLevel({ startEnergy: 50 }));
    sim.place('toaster', 2, 2);
    expect(sim.getState().energy).toBe(0);
    const ev = runCollect(sim, (DEFENDERS.toaster.initialDelay ?? 0) + 0.1);
    const spawned = ev.filter((e) => e.type === 'energySpawned');
    expect(spawned).toHaveLength(1);
    const drop = sim.getState().energyDrops[0]!;
    expect(drop.source).toBe('defender');
    expect(sim.collectEnergy(drop.uid)).toBe(DEFENDERS.toaster.produceAmount);
    expect(sim.collectEnergy(drop.uid)).toBe(0);
    expect(sim.getState().energy).toBe(25);
    expect(sim.removeDefender(2, 2)).toBe(true);
    expect(sim.getState().energy).toBe(25);
    sim.update(STEP);
    expect(sim.getState().events.map((e) => e.type)).toEqual(['energyCollected', 'defenderRemoved']);
  });

  it('天降能量按配置掉落，过期消失', () => {
    const sim = createSim(testLevel({ skyEnergy: true }), { seed: 9 });
    advance(sim, GAME_CONFIG.skyEnergyFirstDelay + 0.05);
    const drops = sim.getState().energyDrops;
    expect(drops).toHaveLength(1);
    expect(drops[0]!.source).toBe('sky');
    expect(drops[0]!.value).toBe(GAME_CONFIG.skyEnergyValue);
    const uid = drops[0]!.uid;
    advance(sim, 30);
    expect(sim.getState().energyDrops.some((d) => d.uid === uid)).toBe(false);
  });
});

describe('战斗', () => {
  it('投射物命中造成伤害，打死怪物', () => {
    const level = testLevel({ waves: [{ delay: 0.5, spawns: [{ monster: 'grub', row: 1, count: 1, interval: 0 }] }] });
    const sim = createSim(level, { seed: 1 });
    sim.place('cornShooter', 1, 0);
    const ev = runCollect(sim, 20);
    const shots = ev.filter((e) => e.type === 'shoot');
    const hits = ev.filter((e) => e.type === 'hit');
    expect(shots.length).toBeGreaterThan(0);
    expect(hits.length).toBeGreaterThan(0);
    const m = sim.getState().monsters[0];
    // 20 秒内若未死，血量应恰好按命中次数扣除
    if (m) expect(m.hp).toBe(MONSTERS.grub.hp - hits.length * DEFENDERS.cornShooter.damage);
    const ev2 = runCollect(sim, 30);
    const all = [...ev, ...ev2];
    const allHits = all.filter((e) => e.type === 'hit');
    expect(allHits).toHaveLength(MONSTERS.grub.hp / DEFENDERS.cornShooter.damage);
    expect(all.find((e) => e.type === 'monsterDied')).toMatchObject({ cause: 'projectile', monster: 'grub' });
    expect(sim.getState().status).toBe('won');
  });

  it('射手在本行没有怪物时不开火；子弹不会打到其他行', () => {
    const level = testLevel({ waves: [{ delay: 0.5, spawns: [{ monster: 'grub', row: 0, count: 1, interval: 0 }] }] });
    const sim = createSim(level);
    sim.place('cornShooter', 3, 0);
    const ev = runCollect(sim, 10);
    expect(ev.some((e) => e.type === 'shoot' || e.type === 'hit')).toBe(false);
  });

  it('护甲先扣，打碎时发出 armorBroken', () => {
    const level = testLevel({ waves: [{ delay: 0.5, spawns: [{ monster: 'potLid', row: 2, count: 1, interval: 0 }] }] });
    const sim = createSim(level);
    sim.place('cornShooter', 2, 0);
    const ev = runCollect(sim, 30);
    const hits = ev.filter((e) => e.type === 'hit').length;
    const broke = ev.findIndex((e) => e.type === 'armorBroken');
    expect(broke).toBeGreaterThan(-1);
    const m = sim.getState().monsters[0]!;
    const total = MONSTERS.potLid.hp + MONSTERS.potLid.armorHp - hits * DEFENDERS.cornShooter.damage;
    expect(m.armorHp + m.hp).toBe(total);
    expect(m.armorHp).toBe(0);
  });

  it('寿司连发每次攻击发射两发', () => {
    const level = testLevel({ waves: [{ delay: 0.5, spawns: [{ monster: 'grub', row: 0, count: 1, interval: 0 }] }] });
    const sim = createSim(level);
    sim.place('sushiGatling', 0, 0);
    const ev = runCollect(sim, 5);
    const shots = ev.filter((e) => e.type === 'shoot');
    expect(shots.length % 2).toBe(0);
    expect(shots.length).toBeGreaterThanOrEqual(2);
    expect(shots.every((e) => e.type === 'shoot' && e.kind === 'sushi')).toBe(true);
  });

  it('冰球减速怪物', () => {
    const mk = (id: DefenderId) => {
      const level = testLevel({ waves: [{ delay: 0.1, spawns: [{ monster: 'potLid', row: 0, count: 1, interval: 0 }] }] });
      const sim = createSim(level);
      sim.place(id, 0, 0);
      advance(sim, 15);
      return sim.getState().monsters[0]!;
    };
    const slowed = mk('iceCream');
    const normal = mk('cornShooter');
    expect(slowed.slowedUntil).toBeGreaterThan(0);
    expect(slowed.x).toBeGreaterThan(normal.x);
  });

  it('怪物啃食防御者直至摧毁，然后继续前进', () => {
    const level = testLevel({ waves: [{ delay: 0.1, spawns: [{ monster: 'grub', row: 4, count: 1, interval: 0 }] }] });
    const sim = createSim(level);
    sim.place('toaster', 4, 8);
    // 9.5 → 8.95 约 2.75 秒
    advance(sim, 3.5);
    const m = sim.getState().monsters[0]!;
    expect(m.eating).toBe(true);
    const d = sim.getState().defenders[0]!;
    expect(d.hp).toBeLessThan(d.maxHp);
    const ev = runCollect(sim, 4);
    expect(ev.some((e) => e.type === 'bite')).toBe(true);
    const died = ev.find((e) => e.type === 'defenderDied');
    expect(died).toMatchObject({ defender: 'toaster', row: 4, col: 8 });
    expect(sim.getState().defenders).toHaveLength(0);
    const x0 = sim.getState().monsters[0]!.x;
    advance(sim, 1);
    expect(sim.getState().monsters[0]!.eating).toBe(false);
    expect(sim.getState().monsters[0]!.x).toBeLessThan(x0);
  });

  it('暴食巨兽前摇后一口吞掉防御者', () => {
    const level = testLevel({ waves: [{ delay: 0.1, spawns: [{ monster: 'glutton', row: 0, count: 1, interval: 0 }] }] });
    const sim = createSim(level);
    sim.place('pineapple', 0, 8);
    expect(sim.getState().defenders).toHaveLength(0); // 菠萝盾开局冷却
    advance(sim, DEFENDERS.pineapple.cooldown + 0.05);
    // 巨兽已走过第 8 列，放在它面前的第 5 列
    expect(sim.place('pineapple', 0, 5)).toBe(true);
    const ev: EffectEvent[] = [];
    while (!sim.getState().monsters[0]!.eating) ev.push(...runCollect(sim, 0.1));
    expect(sim.getState().defenders).toHaveLength(1);
    ev.push(...runCollect(sim, (MONSTERS.glutton.biteWindup ?? 0) + 0.1));
    expect(ev.find((e) => e.type === 'defenderDied')).toMatchObject({ defender: 'pineapple' });
    expect(sim.getState().defenders).toHaveLength(0);
  });

  it('辣椒炸弹爆炸伤害 3x3 范围内的怪物并消失', () => {
    const level = testLevel({
      waves: [
        {
          delay: DEFENDERS.chiliBomb.cooldown - 4,
          spawns: [
            { monster: 'potLid', row: 1, count: 1, interval: 0 },
            { monster: 'grub', row: 2, count: 1, interval: 0 },
            { monster: 'grub', row: 4, count: 1, interval: 0 },
          ],
        },
      ],
    });
    const sim = createSim(level);
    advance(sim, DEFENDERS.chiliBomb.cooldown + 0.05);
    // 开波约 4 秒后，三只怪都在 x ≈ 8.7
    const xs = sim.getState().monsters.map((m) => m.x);
    expect(xs.every((x) => x > 0)).toBe(true);
    const col = Math.floor(xs[0]!);
    expect(sim.place('chiliBomb', 2, col)).toBe(true);
    const ev = runCollect(sim, (DEFENDERS.chiliBomb.fuse ?? 1) + 0.05);
    expect(ev.find((e) => e.type === 'explosion')).toMatchObject({ row: 2, col, radius: 1 });
    const died = ev.filter((e) => e.type === 'monsterDied');
    expect(died).toHaveLength(2);
    expect(died.every((e) => e.type === 'monsterDied' && e.cause === 'explosion')).toBe(true);
    expect(sim.getState().monsters.map((m) => m.row)).toEqual([4]);
    expect(sim.getState().defenders).toHaveLength(0);
  });
});

describe('波次', () => {
  it('刷怪时间表按 offset/interval 生成', () => {
    const sched = buildWaveSchedule(LEVELS[1]!, 1);
    expect(sched).toHaveLength(4);
    expect(sched.map((s) => s.at)).toEqual([0, 6, 6, 12]);
    expect(sched.map((s) => s.monster)).toEqual(['grub', 'grub', 'potLid', 'grub']);
  });

  it('按延迟开波并刷怪，指定行生效，随机行在范围内', () => {
    const sim = createSim(level1, { seed: 5 });
    let ev = runCollect(sim, level1.waves[0]!.delay - 0.1);
    expect(ev.some((e) => e.type === 'waveStarted')).toBe(false);
    expect(sim.getState().waveIndex).toBe(-1);
    ev = runCollect(sim, 0.2);
    expect(ev.find((e) => e.type === 'waveStarted')).toMatchObject({ waveIndex: 0, flag: false, final: false });
    expect(ev.find((e) => e.type === 'monsterSpawned')).toMatchObject({ monster: 'grub', row: 2 });
    expect(sim.getState().waveIndex).toBe(0);
    expect(sim.getState().monsters).toHaveLength(1);
    // 第二波：上一波刷完后 delay 秒开始，3 只每 8 秒
    ev = runCollect(sim, level1.waves[1]!.delay + 17);
    expect(ev.find((e) => e.type === 'waveStarted')).toMatchObject({ waveIndex: 1 });
    const spawned = ev.filter((e) => e.type === 'monsterSpawned');
    expect(spawned).toHaveLength(3);
    for (const e of spawned) if (e.type === 'monsterSpawned') expect(e.row >= 0 && e.row < 5).toBe(true);
    expect(sim.getState().progress).toBeGreaterThan(0);
  });
});

describe('胜负与确定性', () => {
  it('第一关什么都不放会失败', () => {
    const { state, log } = playLevel(level1, 42, null);
    expect(state.status).toBe('lost');
    expect(log.filter((e) => e.type === 'lost')).toHaveLength(1);
    expect(log[log.length - 1]).toMatchObject({ type: 'lost', row: 2 });
  });

  it('第一关合理摆放能获胜', () => {
    for (const seed of [1, 2, 3, 7, 42, 99, 2024, 31337]) {
      const { state, log } = playLevel(level1, seed, LEVEL1_PLAN);
      expect(state.status).toBe('won');
      expect(state.progress).toBe(1);
      expect(state.waveIndex).toBe(level1.waves.length - 1);
      expect(log.filter((e) => e.type === 'waveStarted')).toHaveLength(level1.waves.length);
      expect(log[log.length - 1]).toEqual({ type: 'won' });
    }
  });

  it('同一种子跑两次结果完全一致；不同种子不同', () => {
    const a = playLevel(level1, 7, LEVEL1_PLAN);
    const b = playLevel(level1, 7, LEVEL1_PLAN);
    expect(JSON.stringify(b.log)).toBe(JSON.stringify(a.log));
    expect(JSON.stringify(b.state)).toBe(JSON.stringify(a.state));
    const c = playLevel(level1, 8, LEVEL1_PLAN);
    expect(JSON.stringify(c.log)).not.toBe(JSON.stringify(a.log));
  });

  it('全部关卡在无操作时都能跑完（失败）且不抛错', () => {
    for (const level of LEVELS) {
      const { state } = playLevel(level, 1, null);
      expect(state.status).toBe('lost');
    }
  });

  it('结束后 update 不再推进', () => {
    const { sim } = playLevel(level1, 42, null);
    const t = sim.getState().time;
    sim.update(1);
    expect(sim.getState().time).toBe(t);
    expect(sim.canPlace('toaster', 0, 0)).toBe(false);
  });
});
