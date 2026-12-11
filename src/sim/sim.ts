/**
 * 美食守卫战 —— 确定性战斗模拟（GameSim 的正式实现）。
 *
 * - 纯逻辑：不依赖 DOM / 真实时间；所有随机数来自可注入种子的 PRNG（src/core/rng）。
 * - 固定步长：update(dt) 会把 dt 截断到 GAME_CONFIG.maxFrameDt，再按 GAME_CONFIG.fixedStep
 *   拆分为若干 tick 推进；不足一个步长的余量累积到下一次 update。
 * - 相同 level + 相同 seed + 相同操作序列（含调用 update 的 dt 序列）→ 完全相同的结果。
 */
import { createRng } from '../core/rng';
import { createInitialState, inGrid } from '../core/sim-stub';
import {
  DEFENDER_IDS,
  GRID_COLS,
  GRID_ROWS,
  LOSE_X,
  MONSTER_SPAWN_X,
  type CreateGameSim,
  type DefenderId,
  type DefenderState,
  type EffectEvent,
  type GameSim,
  type GameState,
  type LevelDef,
  type MonsterId,
  type MonsterState,
  type ProjectileState,
} from '../core/types';
import { GAME_CONFIG } from '../data/config';
import { DEFENDERS } from '../data/defenders';
import { MONSTERS } from '../data/monsters';

/** 模拟内部调参（契约/数值配置中没有的细节） */
export const SIM_TUNING = {
  /** 子弹命中判定半径（格）：子弹与怪物 x 距离在此范围内即命中 */
  hitRadius: 0.25,
  /** 子弹生成位置相对防御者中心的 x 偏移 */
  muzzleOffset: 0.3,
  /** 啃食音效事件（bite）的节流间隔（秒） */
  biteEventInterval: 1,
  /** 场上怪物全部清空时，下一波最多再等多少秒（提前开波） */
  earlyWaveDelay: 3,
  /** 天降能量的起始 y（棋盘上方外） */
  skyEnergyStartY: -0.5,
  /** 吐司机产出能量相对中心的随机偏移范围（格） */
  producerJitter: 0.2,
} as const;

/** 浮点比较容差 */
const EPS = 1e-9;

/** 一次待刷出的怪物 */
interface PendingSpawn {
  /** 相对本波开始的时刻（秒） */
  at: number;
  monster: MonsterId;
  row?: number;
}

/** 防御者的内部附加状态（不暴露在 GameState 中） */
interface DefenderExtra {
  /** 本次攻击剩余待发射的子弹数（寿司连发） */
  burstLeft: number;
  /** 下一发连射子弹的倒计时 */
  burstTimer: number;
}

/** 怪物的内部附加状态 */
interface MonsterExtra {
  /** 当前减速倍率（slowedUntil 过期后视为 1） */
  slowFactor: number;
  /** 正在啃食的防御者 uid（-1 表示没有） */
  targetUid: number;
  /** bite 事件节流计时 */
  biteEventTimer: number;
  /** instantKill 咬合前摇剩余时间 */
  windup: number;
}

/** 生成某一波的刷怪时间表（按时刻排序，同刻按配置顺序，保证确定性） */
export function buildWaveSchedule(level: LevelDef, waveIndex: number): PendingSpawn[] {
  const wave = level.waves[waveIndex];
  if (!wave) return [];
  const list: (PendingSpawn & { order: number })[] = [];
  let order = 0;
  for (const g of wave.spawns) {
    for (let k = 0; k < g.count; k++) {
      const s: PendingSpawn & { order: number } = {
        at: (g.offset ?? 0) + k * g.interval,
        monster: g.monster,
        order: order++,
      };
      if (g.row !== undefined) s.row = g.row;
      list.push(s);
    }
  }
  list.sort((a, b) => a.at - b.at || a.order - b.order);
  return list.map(({ order: _o, ...s }) => s);
}

/** 关卡总权重（进度条分母） */
function levelTotalWeight(level: LevelDef): number {
  let w = 0;
  for (const wave of level.waves) {
    for (const g of wave.spawns) w += MONSTERS[g.monster].weight * g.count;
  }
  return w;
}

/** 正式模拟器工厂（签名与 sim-stub 的 createGameSim 一致） */
export const createSim: CreateGameSim = (level, opts = {}) => {
  const cfg = GAME_CONFIG;
  const step = cfg.fixedStep;
  const rng = createRng(opts.seed ?? 1);
  const state: GameState = createInitialState(level);

  let nextUid = 1;
  let ticks = 0;
  let accumulator = 0;
  let pending: EffectEvent[] = [];

  const defenderExtra = new Map<number, DefenderExtra>();
  const monsterExtra = new Map<number, MonsterExtra>();

  // 波次状态
  let nextWave = 0;
  /** 距下一波开始的倒计时；null 表示当前波尚未刷完（或已无下一波） */
  let waveCountdown: number | null = level.waves.length > 0 ? level.waves[0]!.delay : null;
  let waveElapsed = 0;
  let spawnQueue: PendingSpawn[] = [];

  // 天降能量
  let skyTimer: number = cfg.skyEnergyFirstDelay;

  // 进度
  const totalWeight = levelTotalWeight(level);
  let spawnedWeight = 0;
  let killedWeight = 0;

  const emit = (e: EffectEvent): void => {
    state.events.push(e);
  };

  const addEnergy = (v: number): void => {
    state.energy = Math.min(cfg.maxEnergy, state.energy + v);
  };

  // ───────────── 刷怪 / 波次 ─────────────

  function spawnMonster(id: MonsterId, row: number | undefined): void {
    const def = MONSTERS[id];
    const r = row !== undefined && row >= 0 && row < GRID_ROWS ? row : rng.int(0, GRID_ROWS - 1);
    const uid = nextUid++;
    state.monsters.push({
      id,
      uid,
      row: r,
      x: MONSTER_SPAWN_X,
      hp: def.hp,
      maxHp: def.hp,
      armorHp: def.armorHp,
      maxArmorHp: def.armorHp,
      slowedUntil: -1,
      eating: false,
    });
    monsterExtra.set(uid, { slowFactor: 1, targetUid: -1, biteEventTimer: 0, windup: 0 });
    spawnedWeight += def.weight;
    emit({ type: 'monsterSpawned', uid, monster: id, row: r });
  }

  function startWave(i: number): void {
    const wave = level.waves[i]!;
    state.waveIndex = i;
    nextWave = i + 1;
    waveElapsed = 0;
    spawnQueue = buildWaveSchedule(level, i);
    waveCountdown = null;
    emit({ type: 'waveStarted', waveIndex: i, flag: !!wave.flag, final: i === level.waves.length - 1 });
  }

  function tickWaves(dt: number): void {
    if (waveCountdown !== null) {
      // 上一波已刷完且场上清空时可提前开始下一波（第一波之前不提前）
      if (state.waveIndex >= 0 && state.monsters.length === 0) {
        waveCountdown = Math.min(waveCountdown, SIM_TUNING.earlyWaveDelay);
      }
      waveCountdown -= dt;
      if (waveCountdown <= EPS) startWave(nextWave);
    }
    if (state.waveIndex >= 0 && spawnQueue.length > 0) {
      waveElapsed += dt;
      while (spawnQueue.length > 0 && spawnQueue[0]!.at <= waveElapsed + EPS) {
        const s = spawnQueue.shift()!;
        spawnMonster(s.monster, s.row);
      }
    }
    if (
      state.waveIndex >= 0 &&
      spawnQueue.length === 0 &&
      waveCountdown === null &&
      nextWave < level.waves.length
    ) {
      waveCountdown = level.waves[nextWave]!.delay;
    }
  }

  // ───────────── 能量 ─────────────

  function spawnDrop(x: number, y: number, targetY: number, value: number, source: 'sky' | 'defender'): void {
    const uid = nextUid++;
    state.energyDrops.push({ uid, x, y, value, targetY, ttl: cfg.energyDropTtl, source });
    emit({ type: 'energySpawned', uid, x, y, source });
  }

  function tickEnergy(dt: number): void {
    if (level.skyEnergy) {
      skyTimer -= dt;
      if (skyTimer <= EPS) {
        skyTimer += cfg.skyEnergyInterval;
        const x = rng.range(0.5, GRID_COLS - 0.5);
        const targetY = rng.range(0.5, GRID_ROWS - 0.5);
        spawnDrop(x, SIM_TUNING.skyEnergyStartY, targetY, cfg.skyEnergyValue, 'sky');
      }
    }
    for (const d of state.energyDrops) {
      if (d.y < d.targetY) {
        d.y = Math.min(d.targetY, d.y + cfg.skyEnergyFallSpeed * dt);
      } else {
        d.ttl -= dt;
      }
    }
    if (state.energyDrops.some((d) => d.ttl <= 0)) {
      state.energyDrops = state.energyDrops.filter((d) => d.ttl > 0);
    }
  }

  // ───────────── 伤害 ─────────────

  /** 对怪物造成伤害（先护甲后本体）；返回是否死亡 */
  function damageMonster(m: MonsterState, amount: number): boolean {
    if (m.hp <= 0) return false;
    let dmg = amount;
    if (m.armorHp > 0) {
      const absorbed = Math.min(m.armorHp, dmg);
      m.armorHp -= absorbed;
      dmg -= absorbed;
      if (m.armorHp <= 0) {
        m.armorHp = 0;
        emit({ type: 'armorBroken', monsterUid: m.uid, row: m.row, x: m.x });
      }
    }
    m.hp = Math.max(0, m.hp - dmg);
    return m.hp <= 0;
  }

  function killMonster(m: MonsterState, cause: 'projectile' | 'explosion'): void {
    killedWeight += MONSTERS[m.id].weight;
    emit({ type: 'monsterDied', uid: m.uid, monster: m.id, row: m.row, x: m.x, cause });
  }

  function removeDeadMonsters(): void {
    if (state.monsters.some((m) => m.hp <= 0)) {
      state.monsters = state.monsters.filter((m) => {
        if (m.hp > 0) return true;
        monsterExtra.delete(m.uid);
        return false;
      });
    }
  }

  function destroyDefender(d: DefenderState, emitDied: boolean): void {
    d.hp = 0;
    defenderExtra.delete(d.uid);
    const i = state.defenders.indexOf(d);
    if (i >= 0) state.defenders.splice(i, 1);
    if (emitDied) emit({ type: 'defenderDied', uid: d.uid, defender: d.id, row: d.row, col: d.col });
  }

  // ───────────── 防御者 ─────────────

  function hasTarget(d: DefenderState): boolean {
    return state.monsters.some(
      (m) => m.row === d.row && m.hp > 0 && m.x <= cfg.shooterSightX && m.x >= d.col,
    );
  }

  function fire(d: DefenderState): void {
    const def = DEFENDERS[d.id];
    if (!def.projectile) return;
    const uid = nextUid++;
    const x = d.col + 0.5 + SIM_TUNING.muzzleOffset;
    const p: ProjectileState = { uid, kind: def.projectile, row: d.row, x, damage: def.damage };
    if (def.slow) p.slow = { ...def.slow };
    state.projectiles.push(p);
    emit({ type: 'shoot', defenderUid: d.uid, kind: def.projectile, row: d.row, x });
  }

  function explode(d: DefenderState): void {
    const def = DEFENDERS[d.id];
    const radius = def.explosionRadius ?? 1;
    const dmg = def.explosionDamage ?? 0;
    const cx = d.col + 0.5;
    emit({ type: 'explosion', row: d.row, col: d.col, radius });
    for (const m of state.monsters) {
      if (m.hp <= 0) continue;
      if (Math.abs(m.row - d.row) > radius) continue;
      if (Math.abs(m.x - cx) > radius + 0.5) continue;
      if (damageMonster(m, dmg)) killMonster(m, 'explosion');
    }
    destroyDefender(d, false);
  }

  function tickDefenders(dt: number): void {
    // 拷贝一份，防止遍历中移除（爆炸）影响迭代
    for (const d of [...state.defenders]) {
      if (d.hp <= 0) continue;
      const def = DEFENDERS[d.id];
      switch (def.role) {
        case 'producer': {
          d.timer -= dt;
          if (d.timer <= EPS) {
            d.timer += def.produceInterval ?? 24;
            const j = SIM_TUNING.producerJitter;
            const x = d.col + 0.5 + rng.range(-j, j);
            const y = d.row + 0.5 + rng.range(-j, j) * 0.5;
            spawnDrop(x, y, y, def.produceAmount ?? 25, 'defender');
          }
          break;
        }
        case 'shooter': {
          const ex = defenderExtra.get(d.uid)!;
          if (ex.burstLeft > 0) {
            ex.burstTimer -= dt;
            if (ex.burstTimer <= EPS) {
              fire(d);
              ex.burstLeft--;
              ex.burstTimer += def.shotGap;
            }
          }
          d.timer = Math.max(0, d.timer - dt);
          if (d.timer <= EPS && hasTarget(d)) {
            d.timer = def.attackInterval;
            fire(d);
            ex.burstLeft = Math.max(0, def.shotsPerAttack - 1);
            ex.burstTimer = def.shotGap;
          }
          break;
        }
        case 'bomb': {
          d.timer -= dt;
          if (d.timer <= EPS) explode(d);
          break;
        }
        case 'wall':
          break;
      }
    }
  }

  // ───────────── 子弹 ─────────────

  function tickProjectiles(dt: number): void {
    const r = SIM_TUNING.hitRadius;
    const keep: ProjectileState[] = [];
    for (const p of state.projectiles) {
      const prevX = p.x;
      p.x += cfg.projectileSpeed * dt;
      // 扫掠检测：本步经过的区间内最靠左（最先遇到）的怪物
      let target: MonsterState | null = null;
      for (const m of state.monsters) {
        if (m.row !== p.row || m.hp <= 0) continue;
        if (m.x < prevX - r || m.x > p.x + r) continue;
        if (!target || m.x < target.x || (m.x === target.x && m.uid < target.uid)) target = m;
      }
      if (target) {
        emit({ type: 'hit', kind: p.kind, row: p.row, x: target.x, monsterUid: target.uid });
        if (p.slow) {
          const ex = monsterExtra.get(target.uid)!;
          const active = target.slowedUntil > state.time;
          ex.slowFactor = active ? Math.min(ex.slowFactor, p.slow.factor) : p.slow.factor;
          target.slowedUntil = state.time + p.slow.duration;
        }
        if (damageMonster(target, p.damage)) killMonster(target, 'projectile');
        continue;
      }
      if (p.x <= cfg.projectileMaxX) keep.push(p);
    }
    state.projectiles = keep;
  }

  // ───────────── 怪物 ─────────────

  function blockingDefender(m: MonsterState): DefenderState | null {
    let best: DefenderState | null = null;
    for (const d of state.defenders) {
      if (d.row !== m.row || d.hp <= 0) continue;
      if (Math.abs(m.x - (d.col + 0.5)) > cfg.biteRange) continue;
      if (!best || d.col > best.col) best = d;
    }
    return best;
  }

  /** 返回值：失败时为突破的行，否则 -1 */
  function tickMonsters(dt: number): number {
    for (const m of state.monsters) {
      if (m.hp <= 0) continue;
      const def = MONSTERS[m.id];
      const ex = monsterExtra.get(m.uid)!;
      const factor = m.slowedUntil > state.time ? ex.slowFactor : 1;
      if (factor === 1) ex.slowFactor = 1;
      const d = blockingDefender(m);
      if (d) {
        if (!m.eating || ex.targetUid !== d.uid) {
          m.eating = true;
          ex.targetUid = d.uid;
          ex.biteEventTimer = SIM_TUNING.biteEventInterval;
          ex.windup = def.biteWindup ?? 0;
          emit({ type: 'bite', monsterUid: m.uid, defenderUid: d.uid, row: d.row, col: d.col });
        } else {
          ex.biteEventTimer -= dt;
          if (ex.biteEventTimer <= EPS) {
            ex.biteEventTimer += SIM_TUNING.biteEventInterval;
            emit({ type: 'bite', monsterUid: m.uid, defenderUid: d.uid, row: d.row, col: d.col });
          }
        }
        if (def.instantKill) {
          ex.windup -= dt * factor;
          if (ex.windup <= EPS) destroyDefender(d, true);
        } else {
          d.hp -= def.biteDps * factor * dt;
          if (d.hp <= EPS) destroyDefender(d, true);
        }
        if (d.hp <= 0) {
          m.eating = false;
          ex.targetUid = -1;
        }
      } else {
        m.eating = false;
        ex.targetUid = -1;
        m.x -= def.speed * factor * dt;
        if (m.x < LOSE_X) return m.row;
      }
    }
    return -1;
  }

  // ───────────── 主循环 ─────────────

  function updateProgress(): void {
    if (totalWeight <= 0) {
      state.progress = state.status === 'won' ? 1 : 0;
      return;
    }
    state.progress = Math.min(1, (spawnedWeight + killedWeight) / (2 * totalWeight));
  }

  function tick(dt: number): void {
    ticks++;
    state.time = ticks * step;

    for (const id of DEFENDER_IDS) {
      state.cardCooldowns[id] = Math.max(0, state.cardCooldowns[id] - dt);
    }

    tickWaves(dt);
    tickEnergy(dt);
    tickDefenders(dt);
    tickProjectiles(dt);
    removeDeadMonsters();
    const lostRow = tickMonsters(dt);

    if (lostRow >= 0) {
      state.status = 'lost';
      emit({ type: 'lost', row: lostRow });
    } else if (
      nextWave >= level.waves.length &&
      spawnQueue.length === 0 &&
      state.monsters.length === 0
    ) {
      state.status = 'won';
      emit({ type: 'won' });
    }
    updateProgress();
    if (state.status === 'won') state.progress = 1;
  }

  const sim: GameSim = {
    update(dt) {
      state.events = pending;
      pending = [];
      if (state.status !== 'playing' || !(dt > 0)) return;
      accumulator += Math.min(dt, cfg.maxFrameDt);
      while (accumulator + EPS >= step && state.status === 'playing') {
        accumulator -= step;
        tick(step);
      }
      if (state.status !== 'playing') accumulator = 0;
    },

    getState() {
      return state;
    },

    canPlace(def, row, col) {
      if (state.status !== 'playing') return false;
      if (!DEFENDERS[def] || !level.availableDefenders.includes(def)) return false;
      if (!inGrid(row, col)) return false;
      if (state.energy < DEFENDERS[def].cost) return false;
      if (state.cardCooldowns[def] > 0) return false;
      return !state.defenders.some((d) => d.row === row && d.col === col);
    },

    place(def, row, col) {
      if (!sim.canPlace(def, row, col)) return false;
      const d = DEFENDERS[def];
      state.energy -= d.cost;
      state.cardCooldowns[def] = d.cooldown;
      const uid = nextUid++;
      let timer = 0;
      if (d.role === 'bomb') timer = d.fuse ?? 1;
      else if (d.role === 'producer') timer = d.initialDelay ?? d.produceInterval ?? 0;
      else if (d.role === 'shooter') timer = d.initialDelay ?? d.attackInterval;
      state.defenders.push({ id: def, uid, row, col, hp: d.hp, maxHp: d.hp, timer });
      defenderExtra.set(uid, { burstLeft: 0, burstTimer: 0 });
      pending.push({ type: 'defenderPlaced', uid, defender: def, row, col });
      return true;
    },

    removeDefender(row, col) {
      if (state.status === 'won' || state.status === 'lost') return false;
      const d = state.defenders.find((x) => x.row === row && x.col === col);
      if (!d) return false;
      destroyDefender(d, false);
      pending.push({ type: 'defenderRemoved', uid: d.uid, defender: d.id, row, col });
      return true;
    },

    collectEnergy(uid) {
      if (state.status === 'won' || state.status === 'lost') return 0;
      const i = state.energyDrops.findIndex((e) => e.uid === uid);
      if (i < 0) return 0;
      const drop = state.energyDrops.splice(i, 1)[0]!;
      addEnergy(drop.value);
      pending.push({ type: 'energyCollected', uid, value: drop.value, x: drop.x, y: drop.y });
      return drop.value;
    },

    pause() {
      if (state.status === 'playing') state.status = 'paused';
    },

    resume() {
      if (state.status === 'paused') state.status = 'playing';
    },
  };
  return sim;
};

/** 与 sim-stub 同名的别名，集成时可直接替换 import 路径 */
export const createGameSim: CreateGameSim = createSim;

/** 便捷工具：以固定步长推进 seconds 秒（测试 / 回放 / 离线模拟用） */
export function advance(sim: GameSim, seconds: number, step: number = GAME_CONFIG.fixedStep): void {
  const n = Math.round(seconds / step);
  for (let i = 0; i < n; i++) sim.update(step);
}

/** 便于调试：返回棋盘上 (row, col) 的防御者 id（无则 null） */
export function defenderAt(state: Readonly<GameState>, row: number, col: number): DefenderId | null {
  return state.defenders.find((d) => d.row === row && d.col === col)?.id ?? null;
}
