import { describe, expect, it, vi } from 'vitest';
import { createAudioBackend, createSaveProgressAdapter, SFX_MAP } from '../../src/app/wiring';
import { createGameSim as stubFactory } from '../../src/core/sim-stub';
import type { EffectEvent } from '../../src/core/types';
import { GAME_CONFIG } from '../../src/data/config';
import { LEVELS } from '../../src/data/levels';
import { MemoryStorage, SaveStore } from '../../src/save';
import { createSim } from '../../src/sim';
import { availableCards } from '../../src/ui/battleLogic';
import { createGameSim } from '../../src/ui/simFactory';

function freshSave(): SaveStore {
  const s = new SaveStore(new MemoryStorage());
  s.load();
  return s;
}

describe('progress adapter → SaveStore', () => {
  it('初始只解锁第一关，通关后解锁下一关并持久化', () => {
    const storage = new MemoryStorage();
    const save = new SaveStore(storage);
    save.load();
    const p = createSaveProgressAdapter(save);
    expect(p.getUnlockedLevel()).toBe(LEVELS[0]!.id);
    expect(p.isLevelCleared(1)).toBe(false);

    p.markLevelCleared(1);
    expect(p.isLevelCleared(1)).toBe(true);
    expect(p.getUnlockedLevel()).toBe(2);

    // 重新从同一存储读取：进度仍在
    const reloaded = new SaveStore(storage);
    reloaded.load();
    const p2 = createSaveProgressAdapter(reloaded);
    expect(p2.getUnlockedLevel()).toBe(2);
    expect(p2.isLevelCleared(1)).toBe(true);
  });

  it('不会解锁超过最后一关', () => {
    const p = createSaveProgressAdapter(freshSave());
    for (const l of LEVELS) p.markLevelCleared(l.id);
    expect(p.getUnlockedLevel()).toBe(LEVELS[LEVELS.length - 1]!.id);
  });

  it('防御者解锁读取存档，通关奖励会加入', () => {
    const save = freshSave();
    const p = createSaveProgressAdapter(save);
    const reward = LEVELS[0]!.rewardDefender!;
    expect(p.getUnlockedDefenders!()).not.toContain(reward);
    p.markLevelCleared(1);
    expect(p.getUnlockedDefenders!()).toContain(reward);
    expect(p.getUnlockedDefenders!()).toEqual(save.getUnlockedDefenders());
  });

  it('设置开关映射到音量', () => {
    const save = freshSave();
    const p = createSaveProgressAdapter(save);
    expect(p.getSettings()).toEqual({ sfx: true, music: true });
    p.setSettings({ music: false });
    expect(save.getSettings().musicVolume).toBe(0);
    expect(p.getSettings()).toEqual({ sfx: true, music: false });
    p.setSettings({ sfx: false, music: true });
    expect(save.getSettings().sfxVolume).toBe(0);
    expect(save.getSettings().musicVolume).toBeGreaterThan(0);
    expect(p.getSettings()).toEqual({ sfx: false, music: true });
  });

  it('availableCards：关卡可用 ∩ 已解锁，空集回退', () => {
    const lvl = LEVELS[1]!;
    expect(availableCards(lvl, undefined)).toEqual(lvl.availableDefenders);
    expect(availableCards(lvl, [lvl.availableDefenders[0]!])).toEqual([lvl.availableDefenders[0]]);
    expect(availableCards(lvl, [])).toEqual(lvl.availableDefenders);
  });
});

describe('audio backend → AudioManager', () => {
  it('UI 音效/音乐与战斗事件映射', () => {
    const audio = { play: vi.fn(() => true), startMusic: vi.fn(), stopMusic: vi.fn() };
    const b = createAudioBackend(audio);
    b.playSfx('collect');
    expect(audio.play).toHaveBeenLastCalledWith(SFX_MAP.collect);
    b.playMusic('battle');
    expect(audio.startMusic).toHaveBeenCalledTimes(1);
    b.playMusic(null);
    b.playMusic('win');
    expect(audio.stopMusic).toHaveBeenCalledTimes(2);

    audio.play.mockClear();
    const events = [{ type: 'won' }, { type: 'lost' }] as unknown as EffectEvent[];
    b.playEvents!(events);
    expect(audio.play.mock.calls.map((c) => (c as unknown[])[0])).toEqual(['win', 'lose']);
  });
});

describe('simFactory 使用正式 src/sim', () => {
  it('不再是 sim-stub', () => {
    expect(createGameSim).toBe(createSim);
    expect(createGameSim).not.toBe(stubFactory);
  });

  it('推进一段时间后会刷出怪物', () => {
    const level = LEVELS[0]!;
    const sim = createGameSim(level, { seed: 42 });
    const firstDelay = level.waves[0]!.delay;
    const steps = Math.ceil((firstDelay + 5) / GAME_CONFIG.fixedStep);
    let spawned = false;
    for (let i = 0; i < steps && !spawned; i++) {
      sim.update(GAME_CONFIG.fixedStep);
      if (sim.getState().events.some((e) => e.type === 'monsterSpawned')) spawned = true;
    }
    expect(spawned).toBe(true);
    expect(sim.getState().monsters.length).toBeGreaterThan(0);
  });
});
