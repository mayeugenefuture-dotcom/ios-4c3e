/**
 * GameSim 的最小桩实现，供 UI/渲染先行开发使用。
 * - 返回合法的初始状态；place / removeDefender / collectEnergy / pause / resume 行为符合契约；
 * - update 只推进时间与卡片冷却，不刷怪、不战斗。
 * 真正的实现位于 src/sim/，届时替换引用即可（签名同为 CreateGameSim）。
 */
import { DEFENDERS } from '../data/defenders';
import { createRng } from './rng';
import {
  DEFENDER_IDS,
  GRID_COLS,
  GRID_ROWS,
  type CreateGameSim,
  type DefenderId,
  type GameSim,
  type GameState,
  type LevelDef,
} from './types';

/** 生成一局的初始状态（真实实现也可复用） */
export function createInitialState(level: LevelDef): GameState {
  const cardCooldowns = {} as Record<DefenderId, number>;
  for (const id of DEFENDER_IDS) {
    const def = DEFENDERS[id];
    cardCooldowns[id] = def.startsOnCooldown ? def.cooldown : 0;
  }
  return {
    levelId: level.id,
    time: 0,
    energy: level.startEnergy,
    defenders: [],
    monsters: [],
    projectiles: [],
    energyDrops: [],
    cardCooldowns,
    waveIndex: -1,
    totalWaves: level.waves.length,
    progress: 0,
    status: 'playing',
    events: [],
  };
}

/** 判断 (row, col) 是否在棋盘内 */
export function inGrid(row: number, col: number): boolean {
  return (
    Number.isInteger(row) &&
    Number.isInteger(col) &&
    row >= 0 &&
    row < GRID_ROWS &&
    col >= 0 &&
    col < GRID_COLS
  );
}

export const createGameSim: CreateGameSim = (level, opts = {}) => {
  // 桩实现不刷怪，随机数仅为演示签名用法（真实实现应使用 createRng(seed) 驱动所有随机）
  const rng = createRng(opts.seed ?? 1);
  void rng;
  const state = createInitialState(level);
  let nextUid = 1;
  /** 玩家操作（place/remove/collect）产生的事件，在下一次 update 时并入 state.events */
  let pending: GameState['events'] = [];

  const sim: GameSim = {
    update(dt) {
      state.events = pending;
      pending = [];
      if (state.status !== 'playing' || !(dt > 0)) return;
      state.time += dt;
      for (const id of DEFENDER_IDS) {
        state.cardCooldowns[id] = Math.max(0, state.cardCooldowns[id] - dt);
      }
    },

    getState() {
      return state;
    },

    canPlace(def, row, col) {
      if (state.status !== 'playing') return false;
      if (!level.availableDefenders.includes(def)) return false;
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
      state.defenders.push({
        id: def,
        uid,
        row,
        col,
        hp: d.hp,
        maxHp: d.hp,
        timer: d.fuse ?? d.initialDelay ?? d.attackInterval,
      });
      pending.push({ type: 'defenderPlaced', uid, defender: def, row, col });
      return true;
    },

    removeDefender(row, col) {
      const i = state.defenders.findIndex((d) => d.row === row && d.col === col);
      if (i < 0) return false;
      const [d] = state.defenders.splice(i, 1);
      if (d) pending.push({ type: 'defenderRemoved', uid: d.uid, defender: d.id, row, col });
      return true;
    },

    collectEnergy(uid) {
      const i = state.energyDrops.findIndex((e) => e.uid === uid);
      if (i < 0) return 0;
      const [drop] = state.energyDrops.splice(i, 1);
      if (!drop) return 0;
      state.energy += drop.value;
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
