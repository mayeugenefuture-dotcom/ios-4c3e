import { afterEach, describe, expect, it, vi } from 'vitest';
import { appEvents } from '../../src/core/events';
import type { EffectEvent, EffectEventType } from '../../src/core/types';
import {
  AudioManager,
  SOUND_NAMES,
  __resetAudioSingleton,
  getAudio,
  soundForEvent,
} from '../../src/audio';

// ───────────── 假 AudioContext ─────────────

function param() {
  return {
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  };
}

function node() {
  return { connect: vi.fn(), disconnect: vi.fn() };
}

class FakeCtx {
  state: 'suspended' | 'running' | 'closed' = 'suspended';
  currentTime = 0;
  sampleRate = 8000;
  destination = node();
  oscillators = 0;
  sources = 0;
  resume = vi.fn(async () => {
    this.state = 'running';
  });
  suspend = vi.fn(async () => {
    this.state = 'suspended';
  });
  close = vi.fn(async () => {
    this.state = 'closed';
  });
  createGain() {
    return { ...node(), gain: param() };
  }
  createOscillator() {
    this.oscillators++;
    return { ...node(), type: 'sine', frequency: param(), start: vi.fn(), stop: vi.fn() };
  }
  createBiquadFilter() {
    return { ...node(), type: 'lowpass', frequency: param(), Q: param() };
  }
  createBuffer(_c: number, len: number) {
    const data = new Float32Array(len);
    return { getChannelData: () => data };
  }
  createBufferSource() {
    this.sources++;
    return { ...node(), buffer: null, start: vi.fn(), stop: vi.fn() };
  }
}

function makeManager(clock: { t: number }, withCtx = true) {
  const ctx = new FakeCtx();
  const mgr = new AudioManager({
    createContext: () => (withCtx ? (ctx as unknown as AudioContext) : null),
    now: () => clock.t,
  });
  return { mgr, ctx };
}

// 每种事件类型的样例（用 Record 保证覆盖所有 EffectEvent 类型）
const SAMPLES: Record<EffectEventType, EffectEvent[]> = {
  defenderPlaced: [{ type: 'defenderPlaced', uid: 1, defender: 'toaster', row: 0, col: 0 }],
  defenderDied: [{ type: 'defenderDied', uid: 1, defender: 'toaster', row: 0, col: 0 }],
  defenderRemoved: [{ type: 'defenderRemoved', uid: 1, defender: 'toaster', row: 0, col: 0 }],
  shoot: (['corn', 'ice', 'sushi'] as const).map((kind) => ({
    type: 'shoot' as const,
    defenderUid: 1,
    kind,
    row: 0,
    x: 1,
  })),
  hit: (['corn', 'ice', 'sushi'] as const).map((kind) => ({
    type: 'hit' as const,
    kind,
    row: 0,
    x: 1,
    monsterUid: 2,
  })),
  armorBroken: [{ type: 'armorBroken', monsterUid: 2, row: 0, x: 3 }],
  monsterSpawned: [
    { type: 'monsterSpawned', uid: 2, monster: 'grub', row: 0 },
    { type: 'monsterSpawned', uid: 3, monster: 'glutton', row: 0 },
  ],
  bite: [{ type: 'bite', monsterUid: 2, defenderUid: 1, row: 0, col: 0 }],
  monsterDied: [{ type: 'monsterDied', uid: 2, monster: 'grub', row: 0, x: 3, cause: 'projectile' }],
  explosion: [{ type: 'explosion', row: 1, col: 1, radius: 1 }],
  energySpawned: [{ type: 'energySpawned', uid: 4, x: 1, y: 1, source: 'sky' }],
  energyCollected: [{ type: 'energyCollected', uid: 4, value: 25, x: 1, y: 1 }],
  waveStarted: [
    { type: 'waveStarted', waveIndex: 0, flag: false, final: false },
    { type: 'waveStarted', waveIndex: 1, flag: true, final: false },
    { type: 'waveStarted', waveIndex: 2, flag: true, final: true },
  ],
  won: [{ type: 'won' }],
  lost: [{ type: 'lost', row: 2 }],
};
const ALL_EVENTS = Object.values(SAMPLES).flat();

describe('soundForEvent', () => {
  it('覆盖所有 EffectEvent 类型且区分子弹/旗帜波', () => {
    for (const e of ALL_EVENTS) {
      const s = soundForEvent(e);
      expect(s, e.type).not.toBeNull();
      expect(SOUND_NAMES).toContain(s);
    }
    const shoot = SAMPLES.shoot.map(soundForEvent);
    expect(new Set(shoot).size).toBe(3);
    expect(SAMPLES.waveStarted.map(soundForEvent)).toEqual(['wave', 'waveFlag', 'waveFinal']);
    expect(SAMPLES.monsterSpawned.map(soundForEvent)).toEqual(['monsterSpawn', 'bossSpawn']);
  });
});

describe('AudioManager', () => {
  afterEach(() => {
    __resetAudioSingleton();
    appEvents.clear('save:changed');
  });

  it('无 AudioContext 时所有方法 no-op 不抛异常', () => {
    const m = new AudioManager(); // Node 环境下无 AudioContext
    expect(m.available).toBe(false);
    expect(() => {
      m.unlock();
      m.installUnlockListeners();
      for (const n of SOUND_NAMES) m.play(n);
      m.handleEvents(ALL_EVENTS);
      m.handleEvents(undefined);
      m.setVolume({ sfx: 0.2, music: 2 });
      m.setMuted(true);
      m.startMusic();
      m.stopMusic();
      m.suspend();
      m.resume();
      m.dispose();
    }).not.toThrow();
    expect(m.getVolume()).toEqual({ sfx: 0.2, music: 1 });
  });

  it('createContext 抛异常时也是 no-op', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const m = new AudioManager({
      createContext: () => {
        throw new Error('nope');
      },
    });
    expect(() => m.play('click')).not.toThrow();
    expect(m.available).toBe(false);
    vi.restoreAllMocks();
  });

  it('unlock 恢复 suspended 的上下文', () => {
    const { mgr, ctx } = makeManager({ t: 0 });
    mgr.unlock();
    expect(ctx.resume).toHaveBeenCalled();
    expect(ctx.sources).toBeGreaterThan(0); // 静音解锁缓冲
  });

  it('每种音效都能合成', () => {
    const clock = { t: 0 };
    const { mgr, ctx } = makeManager(clock);
    for (const n of SOUND_NAMES) {
      clock.t += 1000;
      expect(() => mgr.play(n)).not.toThrow();
    }
    expect(ctx.oscillators + ctx.sources).toBeGreaterThan(SOUND_NAMES.length);
  });

  it('同一帧同类音效节流，且时间过后可再次播放', () => {
    const clock = { t: 1000 };
    const { mgr, ctx } = makeManager(clock);
    const shots = Array.from({ length: 10 }, () => SAMPLES.shoot[0]);
    expect(mgr.handleEvents([...shots, SAMPLES.shoot[1], SAMPLES.won[0]])).toEqual([
      'shoot:corn',
      'shoot:ice',
      'win',
    ]);
    const oscAfterFirst = ctx.oscillators;

    clock.t += 30; // < 60ms
    expect(mgr.handleEvents(shots)).toEqual([]);
    expect(ctx.oscillators).toBe(oscAfterFirst);

    clock.t += 40; // 距首次 70ms
    expect(mgr.handleEvents(shots)).toEqual(['shoot:corn']);
  });

  it('handleEvents 映射所有事件', () => {
    const { mgr } = makeManager({ t: 0 });
    const played = mgr.handleEvents(ALL_EVENTS);
    expect(new Set(played)).toEqual(new Set(ALL_EVENTS.map(soundForEvent)));
  });

  it('静音时不合成但不抛异常', () => {
    const { mgr, ctx } = makeManager({ t: 0 });
    mgr.setMuted(true);
    mgr.play('explosion');
    expect(ctx.oscillators).toBe(0);
    expect(mgr.isMuted).toBe(true);
  });

  it('syncWithSave 应用设置并响应 save:changed', () => {
    const { mgr } = makeManager({ t: 0 });
    mgr.syncWithSave({ getSettings: () => ({ sfxVolume: 0.1, musicVolume: 0.2, muted: false }) });
    expect(mgr.getVolume()).toEqual({ sfx: 0.1, music: 0.2 });
    appEvents.emit('save:changed', {
      version: 1,
      unlockedLevel: 1,
      completedLevels: [],
      unlockedDefenders: [],
      settings: { sfxVolume: 0.7, musicVolume: 0.3, muted: true },
    });
    expect(mgr.getVolume()).toEqual({ sfx: 0.7, music: 0.3 });
    expect(mgr.isMuted).toBe(true);
    mgr.dispose();
  });

  it('背景音乐在 unlock 后启动、stop 后停止', () => {
    vi.useFakeTimers();
    const { mgr, ctx } = makeManager({ t: 0 });
    mgr.startMusic();
    expect(mgr.musicPlaying).toBe(false); // 尚未 unlock
    mgr.unlock();
    ctx.state = 'running';
    mgr.unlock();
    expect(mgr.musicPlaying).toBe(true);
    const n = ctx.oscillators;
    for (let k = 0; k < 20; k++) {
      ctx.currentTime += 0.1;
      vi.advanceTimersByTime(100);
    }
    expect(ctx.oscillators).toBeGreaterThan(n);
    mgr.stopMusic();
    expect(mgr.musicPlaying).toBe(false);
    vi.useRealTimers();
  });

  it('getAudio 单例', () => {
    expect(getAudio()).toBe(getAudio());
    expect(() => appEvents.emit('app:visibility', { visible: false })).not.toThrow();
  });
});
