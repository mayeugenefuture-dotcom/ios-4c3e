/**
 * 进度/设置的最小接口。UI 只依赖这里，集成时用 setProgressStore 接上 src/save 的实现。
 */
import type { DefenderId } from '../core/types';
import { LEVEL_COUNT } from '../data/levels';

export interface Settings {
  /** 音效开关 */
  sfx: boolean;
  /** 音乐开关 */
  music: boolean;
}

export interface ProgressStore {
  /** 已解锁的最大关卡 id（>=1） */
  getUnlockedLevel(): number;
  /** 某关是否已通关 */
  isLevelCleared(id: number): boolean;
  /** 标记通关（同时解锁下一关） */
  markLevelCleared(id: number): void;
  /** 已解锁的防御者；未实现时视为关卡配置里的全部可用 */
  getUnlockedDefenders?(): DefenderId[];
  getSettings(): Settings;
  setSettings(patch: Partial<Settings>): void;
}

/** 内存实现（刷新即丢失） */
export function createMemoryProgress(maxLevel = LEVEL_COUNT): ProgressStore {
  let unlocked = 1;
  const cleared = new Set<number>();
  let settings: Settings = { sfx: true, music: true };
  return {
    getUnlockedLevel: () => unlocked,
    isLevelCleared: (id) => cleared.has(id),
    markLevelCleared(id) {
      cleared.add(id);
      unlocked = Math.min(maxLevel, Math.max(unlocked, id + 1));
    },
    getSettings: () => ({ ...settings }),
    setSettings(patch) {
      settings = { ...settings, ...patch };
    },
  };
}

let store: ProgressStore = createMemoryProgress();

/** 当前进度存储 */
export function getProgress(): ProgressStore {
  return store;
}

/** 替换进度存储（集成 src/save 时调用） */
export function setProgressStore(s: ProgressStore): void {
  store = s;
}
