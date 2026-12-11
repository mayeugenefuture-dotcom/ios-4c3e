import { afterEach, describe, expect, it, vi } from 'vitest';
import { appEvents } from '../../src/core/events';
import { LEVELS } from '../../src/data/levels';
import {
  SAVE_KEY,
  SAVE_VERSION,
  SaveStore,
  __resetSaveStoreSingleton,
  getSaveStore,
  type StorageLike,
} from '../../src/save';

class FakeStorage implements StorageLike {
  map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

class ThrowingStorage implements StorageLike {
  getItem(): string | null {
    throw new Error('SecurityError');
  }
  setItem(): void {
    throw new Error('QuotaExceededError');
  }
}

const first = LEVELS[0];

describe('SaveStore', () => {
  afterEach(() => {
    appEvents.clear('save:changed');
    __resetSaveStoreSingleton();
    vi.restoreAllMocks();
  });

  it('默认值', () => {
    const s = new SaveStore(new FakeStorage());
    const d = s.load();
    expect(d.version).toBe(SAVE_VERSION);
    expect(d.unlockedLevel).toBe(first.id);
    expect(d.completedLevels).toEqual([]);
    expect(d.unlockedDefenders).toEqual(first.availableDefenders);
    expect(d.settings).toEqual({ sfxVolume: 0.8, musicVolume: 0.5, muted: false });
    expect(s.isLevelUnlocked(first.id)).toBe(true);
    expect(s.isLevelUnlocked(first.id + 1)).toBe(false);
    expect(s.isLevelUnlocked(999)).toBe(false);
  });

  it('completeLevel 解锁下一关与奖励防御者，并持久化、发事件', () => {
    const storage = new FakeStorage();
    const s = new SaveStore(storage);
    s.load();
    const onChange = vi.fn();
    appEvents.on('save:changed', onChange);

    s.completeLevel(1, 2);
    expect(s.isLevelUnlocked(2)).toBe(true);
    expect(s.isLevelUnlocked(3)).toBe(false);
    expect(s.getUnlockedDefenders()).toContain(LEVELS[0].rewardDefender);
    expect(s.getData().bestStars?.[1]).toBe(2);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].unlockedLevel).toBe(2);

    // 重复通关：星级取最佳
    s.completeLevel(1, 1);
    expect(s.getData().bestStars?.[1]).toBe(2);

    // 重新加载后数据一致
    const s2 = new SaveStore(storage);
    expect(s2.load()).toEqual(s.getData());
  });

  it('通关全部关卡后解锁全部防御者，最后一关不越界', () => {
    const s = new SaveStore(new FakeStorage());
    s.load();
    for (const l of LEVELS) {
      expect(s.isLevelUnlocked(l.id)).toBe(true);
      s.completeLevel(l.id);
      for (const d of l.availableDefenders) expect(s.getUnlockedDefenders()).toContain(d);
      if (l.rewardDefender) expect(s.getUnlockedDefenders()).toContain(l.rewardDefender);
    }
    const last = LEVELS[LEVELS.length - 1].id;
    expect(s.getData().unlockedLevel).toBe(last);
    expect(s.getData().completedLevels).toHaveLength(LEVELS.length);
  });

  it('非法关卡 id 不改变存档', () => {
    const s = new SaveStore(new FakeStorage());
    s.load();
    s.completeLevel(9999);
    expect(s.getData().completedLevels).toEqual([]);
  });

  it('损坏的 JSON 回退默认值', () => {
    const storage = new FakeStorage();
    storage.setItem(SAVE_KEY, '{not json');
    const s = new SaveStore(storage);
    expect(s.load().unlockedLevel).toBe(first.id);
  });

  it('字段非法/旧版本数据被修复', () => {
    const storage = new FakeStorage();
    storage.setItem(
      SAVE_KEY,
      JSON.stringify({
        // 无 version（v0）
        unlockedLevel: 'abc',
        completedLevels: [1, 2, 2, 'x', 500],
        unlockedDefenders: ['toaster', 'hacker'],
        settings: { sfxVolume: 5, musicVolume: -1, muted: 'yes' },
      }),
    );
    const d = new SaveStore(storage).load();
    expect(d.version).toBe(SAVE_VERSION);
    expect(d.completedLevels).toEqual([1, 2]);
    expect(d.unlockedLevel).toBe(3);
    expect(d.unlockedDefenders).not.toContain('hacker');
    expect(d.unlockedDefenders).toContain(LEVELS[1].rewardDefender);
    expect(d.settings).toEqual({ sfxVolume: 1, musicVolume: 0, muted: false });

    for (const raw of ['null', '42', '[]', '"str"']) {
      storage.setItem(SAVE_KEY, raw);
      expect(new SaveStore(storage).load().unlockedLevel).toBe(first.id);
    }
  });

  it('storage 抛异常时回退内存，不崩溃', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const s = new SaveStore(new ThrowingStorage());
    expect(() => s.load()).not.toThrow();
    expect(s.usingMemoryFallback).toBe(true);
    expect(() => s.completeLevel(1)).not.toThrow();
    expect(s.isLevelUnlocked(2)).toBe(true);
    s.updateSettings({ muted: true });
    expect(s.getData().settings.muted).toBe(true);
    // 内存回退后 load 仍能读到
    expect(s.load().completedLevels).toEqual([1]);
  });

  it('无 window.localStorage（Node 环境）时使用内存存储', () => {
    const s = new SaveStore();
    expect(s.usingMemoryFallback).toBe(true);
    expect(s.load().unlockedLevel).toBe(first.id);
  });

  it('设置保存与 reset', () => {
    const storage = new FakeStorage();
    const s = new SaveStore(storage);
    s.load();
    s.updateSettings({ sfxVolume: 0.3, muted: true });
    s.completeLevel(1);
    const reloaded = new SaveStore(storage).load();
    expect(reloaded.settings).toEqual({ sfxVolume: 0.3, musicVolume: 0.5, muted: true });

    s.reset();
    expect(s.getData().completedLevels).toEqual([]);
    expect(new SaveStore(storage).load().settings.muted).toBe(false);
  });

  it('getData 返回副本', () => {
    const s = new SaveStore(new FakeStorage());
    s.load();
    s.getData().completedLevels.push(5);
    s.getUnlockedDefenders().push('sushiGatling');
    expect(s.getData().completedLevels).toEqual([]);
    expect(s.getUnlockedDefenders()).not.toContain('sushiGatling');
  });

  it('getSaveStore 单例', () => {
    expect(getSaveStore()).toBe(getSaveStore());
  });
});
