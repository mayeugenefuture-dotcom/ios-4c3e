/**
 * 存档 / 关卡进度（仅 localStorage，无后端）。
 *
 * 集成方法：
 *   import { getSaveStore } from './save';
 *   const save = getSaveStore();            // 单例，首次调用时自动 load()
 *   save.isLevelUnlocked(3);                // 选关界面
 *   save.getUnlockedDefenders();            // 图鉴 / 卡片
 *   save.completeLevel(level.id, stars);    // 结算场景：胜利时调用
 *   save.updateSettings({ muted: true });   // 设置界面
 *   appEvents.on('save:changed', (data) => { ... });  // 数据变化通知
 *
 * localStorage 不可用（隐私模式、抛异常、Node 环境）时自动回退到内存存储，不会崩溃；
 * 损坏的 JSON / 字段非法 / 旧版本数据会被修复或回退默认值。
 */
import { appEvents } from '../core/events';
import { DEFENDER_IDS, type DefenderId } from '../core/types';
import { LEVELS } from '../data/levels';

declare module '../core/events' {
  interface AppEvents {
    /** 存档数据发生变化（payload 为最新数据的只读快照） */
    'save:changed': Readonly<SaveData>;
  }
}

/** 当前存档格式版本 */
export const SAVE_VERSION = 1;
/** localStorage key */
export const SAVE_KEY = 'foodguard.save.v1';

export interface SaveSettings {
  /** 音效音量 0~1 */
  sfxVolume: number;
  /** 音乐音量 0~1 */
  musicVolume: number;
  muted: boolean;
}

export interface SaveData {
  version: number;
  /** 最高已解锁关卡 id（初始=第一关 id） */
  unlockedLevel: number;
  /** 已通关的关卡 id（升序、去重） */
  completedLevels: number[];
  /** 各关最佳星级 */
  bestStars?: Record<number, number>;
  /** 已解锁防御者（按 DEFENDER_IDS 顺序） */
  unlockedDefenders: DefenderId[];
  settings: SaveSettings;
}

/** Storage 的最小子集，便于注入假实现 */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

/** 内存存储（localStorage 不可用时的回退） */
export class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

const FIRST_LEVEL_ID = LEVELS.length ? Math.min(...LEVELS.map((l) => l.id)) : 1;
const LAST_LEVEL_ID = LEVELS.length ? Math.max(...LEVELS.map((l) => l.id)) : 1;

export const DEFAULT_SETTINGS: Readonly<SaveSettings> = Object.freeze({
  sfxVolume: 0.8,
  musicVolume: 0.5,
  muted: false,
});

/** 初始可用的防御者 = 第一关的可用防御者 */
function initialDefenders(): DefenderId[] {
  const first = LEVELS.find((l) => l.id === FIRST_LEVEL_ID);
  return first ? [...first.availableDefenders] : [];
}

/** 根据进度推导解锁的防御者：第一关可用 ∪ 已解锁关卡可用 ∪ 已通关奖励 */
export function deriveUnlockedDefenders(unlockedLevel: number, completed: readonly number[]): DefenderId[] {
  const set = new Set<DefenderId>(initialDefenders());
  for (const l of LEVELS) {
    if (l.id <= unlockedLevel) l.availableDefenders.forEach((d) => set.add(d));
    if (completed.includes(l.id) && l.rewardDefender) set.add(l.rewardDefender);
  }
  return DEFENDER_IDS.filter((d) => set.has(d));
}

export function createDefaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    unlockedLevel: FIRST_LEVEL_ID,
    completedLevels: [],
    bestStars: {},
    unlockedDefenders: deriveUnlockedDefenders(FIRST_LEVEL_ID, []),
    settings: { ...DEFAULT_SETTINGS },
  };
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function clamp01(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;
}

const levelIds = new Set(LEVELS.map((l) => l.id));

/**
 * 把任意（可能损坏 / 旧版本）的数据规范化为合法的 SaveData。
 * 无法识别的字段回退默认值；进度只会被“修复”，不会被凭空提升。
 */
export function normalizeSave(raw: unknown): SaveData {
  const def = createDefaultSave();
  if (!isObj(raw)) return def;

  const completed = Array.isArray(raw.completedLevels)
    ? [...new Set(raw.completedLevels.filter((n): n is number => typeof n === 'number' && levelIds.has(n)))].sort(
        (a, b) => a - b,
      )
    : [];

  let unlocked =
    typeof raw.unlockedLevel === 'number' && Number.isFinite(raw.unlockedLevel)
      ? Math.floor(raw.unlockedLevel)
      : FIRST_LEVEL_ID;
  // 已通关关卡的下一关必然已解锁
  for (const c of completed) unlocked = Math.max(unlocked, Math.min(c + 1, LAST_LEVEL_ID));
  unlocked = Math.min(Math.max(unlocked, FIRST_LEVEL_ID), LAST_LEVEL_ID);

  const bestStars: Record<number, number> = {};
  if (isObj(raw.bestStars)) {
    for (const [k, v] of Object.entries(raw.bestStars)) {
      const id = Number(k);
      if (levelIds.has(id) && typeof v === 'number' && Number.isFinite(v)) {
        bestStars[id] = Math.min(3, Math.max(0, Math.floor(v)));
      }
    }
  }

  const derived = new Set(deriveUnlockedDefenders(unlocked, completed));
  if (Array.isArray(raw.unlockedDefenders)) {
    for (const d of raw.unlockedDefenders) {
      if ((DEFENDER_IDS as readonly unknown[]).includes(d)) derived.add(d as DefenderId);
    }
  }

  const s = isObj(raw.settings) ? raw.settings : {};
  return {
    version: SAVE_VERSION,
    unlockedLevel: unlocked,
    completedLevels: completed,
    bestStars,
    unlockedDefenders: DEFENDER_IDS.filter((d) => derived.has(d)),
    settings: {
      sfxVolume: clamp01(s.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
      musicVolume: clamp01(s.musicVolume, DEFAULT_SETTINGS.musicVolume),
      muted: typeof s.muted === 'boolean' ? s.muted : DEFAULT_SETTINGS.muted,
    },
  };
}

function defaultStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const ls = window.localStorage;
    // 隐私模式下 setItem 可能抛 QuotaExceededError
    const probe = `${SAVE_KEY}.__probe__`;
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch {
    return null;
  }
}

function clone(d: SaveData): SaveData {
  return {
    ...d,
    completedLevels: [...d.completedLevels],
    bestStars: { ...(d.bestStars ?? {}) },
    unlockedDefenders: [...d.unlockedDefenders],
    settings: { ...d.settings },
  };
}

export class SaveStore {
  private storage: StorageLike;
  private memory = new MemoryStorage();
  private data: SaveData = createDefaultSave();
  private readonly key: string;

  /**
   * @param storage 注入的存储；缺省使用 window.localStorage，不可用时用内存存储
   * @param key     存储 key，默认 SAVE_KEY
   */
  constructor(storage?: StorageLike | null, key: string = SAVE_KEY) {
    this.key = key;
    this.storage = storage ?? defaultStorage() ?? this.memory;
  }

  /** 是否已回退到内存存储 */
  get usingMemoryFallback(): boolean {
    return this.storage === this.memory;
  }

  /** 从存储读取（损坏/旧版本数据会被迁移或回退默认值），返回数据快照 */
  load(): SaveData {
    let raw: string | null = null;
    try {
      raw = this.storage.getItem(this.key);
    } catch {
      this.fallbackToMemory();
      raw = this.memory.getItem(this.key);
    }
    let parsed: unknown = null;
    if (raw != null) {
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = null;
      }
    }
    this.data = parsed == null ? createDefaultSave() : migrate(parsed);
    return this.getData();
  }

  /** 当前数据快照（修改它不会影响存档） */
  getData(): SaveData {
    return clone(this.data);
  }

  /**
   * 标记通关：记录完成、解锁下一关、解锁该关奖励防御者。
   * @param stars 可选星级（0~3），只保留最佳
   */
  completeLevel(levelId: number, stars?: number): SaveData {
    if (!levelIds.has(levelId)) return this.getData();
    const d = clone(this.data);
    if (!d.completedLevels.includes(levelId)) {
      d.completedLevels.push(levelId);
      d.completedLevels.sort((a, b) => a - b);
    }
    const next = LEVELS.find((l) => l.id === levelId + 1);
    if (next) d.unlockedLevel = Math.max(d.unlockedLevel, next.id);
    if (typeof stars === 'number' && Number.isFinite(stars)) {
      const s = Math.min(3, Math.max(0, Math.floor(stars)));
      const bs = (d.bestStars ??= {});
      bs[levelId] = Math.max(bs[levelId] ?? 0, s);
    }
    const set = new Set([...d.unlockedDefenders, ...deriveUnlockedDefenders(d.unlockedLevel, d.completedLevels)]);
    d.unlockedDefenders = DEFENDER_IDS.filter((x) => set.has(x));
    this.commit(d);
    return this.getData();
  }

  isLevelUnlocked(id: number): boolean {
    return levelIds.has(id) && id <= this.data.unlockedLevel;
  }

  isLevelCompleted(id: number): boolean {
    return this.data.completedLevels.includes(id);
  }

  getUnlockedDefenders(): DefenderId[] {
    return [...this.data.unlockedDefenders];
  }

  isDefenderUnlocked(id: DefenderId): boolean {
    return this.data.unlockedDefenders.includes(id);
  }

  getSettings(): SaveSettings {
    return { ...this.data.settings };
  }

  updateSettings(partial: Partial<SaveSettings>): SaveSettings {
    const d = clone(this.data);
    const s = d.settings;
    if (partial.sfxVolume !== undefined) s.sfxVolume = clamp01(partial.sfxVolume, s.sfxVolume);
    if (partial.musicVolume !== undefined) s.musicVolume = clamp01(partial.musicVolume, s.musicVolume);
    if (typeof partial.muted === 'boolean') s.muted = partial.muted;
    this.commit(d);
    return this.getSettings();
  }

  /** 清空进度与设置，完全回到默认 */
  reset(): SaveData {
    try {
      this.storage.removeItem?.(this.key);
    } catch {
      /* ignore */
    }
    this.commit(createDefaultSave());
    return this.getData();
  }

  private commit(d: SaveData): void {
    this.data = d;
    this.persist();
    appEvents.emit('save:changed', this.getData());
  }

  private persist(): void {
    const json = JSON.stringify(this.data);
    try {
      this.storage.setItem(this.key, json);
    } catch {
      this.fallbackToMemory();
      this.memory.setItem(this.key, json);
    }
  }

  private fallbackToMemory(): void {
    if (this.storage !== this.memory) {
      console.warn('[SaveStore] storage unavailable, falling back to in-memory save');
      this.storage = this.memory;
    }
  }
}

/**
 * 版本迁移。目前只有 v1：v0（无 version 字段）与未来版本的字段结构与 v1 兼容，
 * 统一按字段尽力规范化（非法字段回退默认值）。新增版本时在此按 version 分支转换。
 */
function migrate(raw: unknown): SaveData {
  return normalizeSave(raw);
}

let singleton: SaveStore | null = null;

/** 全局存档单例（首次调用时 load） */
export function getSaveStore(): SaveStore {
  if (!singleton) {
    singleton = new SaveStore();
    singleton.load();
  }
  return singleton;
}

/** 测试用：重置单例 */
export function __resetSaveStoreSingleton(): void {
  singleton = null;
}
