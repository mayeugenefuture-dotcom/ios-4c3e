/**
 * 音效与音乐：全部用 Web Audio API 程序化合成，不需要任何音频文件。
 *
 * 集成方法（main / UI）：
 *   import { getAudio } from './audio';
 *   import { getSaveStore } from './save';
 *
 *   const audio = getAudio();
 *   audio.syncWithSave(getSaveStore());   // 读取音量/静音设置，并在 'save:changed' 时自动同步
 *   audio.installUnlockListeners();       // 首次 pointerdown/touchend/keydown 时 unlock()（iOS/Android 必需）
 *   // 或在自己的首次点击回调里手动调用 audio.unlock()
 *
 *   // 战斗场景每帧（sim.update 之后）：
 *   audio.handleEvents(sim.getState().events);
 *
 *   audio.play('click');                  // UI 按钮
 *   audio.startMusic(); audio.stopMusic(); // 背景音乐
 *
 * 不存在 AudioContext（Node 测试环境、老浏览器）时，所有方法均为 no-op，不会抛异常。
 * getAudio() 单例还会监听 appEvents 的 'app:visibility'（切后台挂起）与 'audio:mute'。
 */
import { appEvents } from '../core/events';
import type { EffectEvent, ProjectileKind } from '../core/types';
import type { SaveSettings, SaveStore } from '../save';

/** 全部音效名 */
export const SOUND_NAMES = [
  'click',
  'place',
  'remove',
  'defenderDied',
  'shoot:corn',
  'shoot:ice',
  'shoot:sushi',
  'hit:corn',
  'hit:ice',
  'hit:sushi',
  'armorBroken',
  'monsterSpawn',
  'bossSpawn',
  'bite',
  'monsterDied',
  'explosion',
  'energySpawn',
  'energyCollect',
  'wave',
  'waveFlag',
  'waveFinal',
  'win',
  'lose',
] as const;

export type SoundName = (typeof SOUND_NAMES)[number];

/** 同名音效最短播放间隔（毫秒），用于节流；未列出的为 DEFAULT_THROTTLE_MS */
export const THROTTLE_MS: Partial<Record<SoundName, number>> = {
  'shoot:corn': 60,
  'shoot:ice': 60,
  'shoot:sushi': 60,
  'hit:corn': 50,
  'hit:ice': 50,
  'hit:sushi': 50,
  bite: 160,
  monsterSpawn: 150,
  monsterDied: 60,
  energySpawn: 150,
  energyCollect: 40,
  explosion: 80,
  armorBroken: 60,
  win: 0,
  lose: 0,
};
export const DEFAULT_THROTTLE_MS = 30;

/** EffectEvent → 音效名（null 表示不发声） */
export function soundForEvent(e: EffectEvent): SoundName | null {
  switch (e.type) {
    case 'defenderPlaced':
      return 'place';
    case 'defenderRemoved':
      return 'remove';
    case 'defenderDied':
      return 'defenderDied';
    case 'shoot':
      return `shoot:${e.kind}` as SoundName;
    case 'hit':
      return `hit:${e.kind}` as SoundName;
    case 'armorBroken':
      return 'armorBroken';
    case 'monsterSpawned':
      return e.monster === 'glutton' ? 'bossSpawn' : 'monsterSpawn';
    case 'bite':
      return 'bite';
    case 'monsterDied':
      return 'monsterDied';
    case 'explosion':
      return 'explosion';
    case 'energySpawned':
      return 'energySpawn';
    case 'energyCollected':
      return 'energyCollect';
    case 'waveStarted':
      return e.final ? 'waveFinal' : e.flag ? 'waveFlag' : 'wave';
    case 'won':
      return 'win';
    case 'lost':
      return 'lose';
    default: {
      const _exhaustive: never = e;
      void _exhaustive;
      return null;
    }
  }
}

export interface AudioManagerOptions {
  /** 创建 AudioContext；返回 null 表示不可用。默认使用 window.AudioContext / webkitAudioContext */
  createContext?: () => AudioContext | null;
  /** 时间源（毫秒），用于节流；默认 performance.now / Date.now */
  now?: () => number;
  /** 最大同时发声数 */
  maxVoices?: number;
}

function defaultCreateContext(): AudioContext | null {
  try {
    const g = globalThis as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctor = g.AudioContext ?? g.webkitAudioContext;
    return Ctor ? new Ctor() : null;
  } catch {
    return null;
  }
}

function defaultNow(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

interface ToneOpts {
  type?: OscillatorType;
  /** 频率滑到的目标值（指数） */
  to?: number;
  gain?: number;
  attack?: number;
  delay?: number;
  dest?: AudioNode;
}

interface NoiseOpts {
  gain?: number;
  filter?: BiquadFilterType;
  freq?: number;
  to?: number;
  q?: number;
  delay?: number;
}

/** 音符频率：MIDI 号 → Hz */
const midi = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

/** 背景音乐：16 步循环（C 大调五声），0 = 休止 */
const MUSIC_BPM = 112;
const MUSIC_LEAD = [72, 0, 76, 79, 76, 0, 74, 72, 69, 0, 72, 74, 76, 74, 72, 0];
const MUSIC_BASS = [48, 48, 55, 55, 45, 45, 52, 52, 53, 53, 48, 48, 50, 50, 55, 55];

export class AudioManager {
  private ctx: AudioContext | null = null;
  private ctxFailed = false;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private readonly createContext: () => AudioContext | null;
  private readonly now: () => number;
  private readonly maxVoices: number;
  private voiceEnds: number[] = [];
  private lastPlayed = new Map<SoundName, number>();

  private sfxVolume = 0.8;
  private musicVolume = 0.5;
  private muted = false;

  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicStep = 0;
  private musicNextTime = 0;
  private musicWanted = false;
  private unsubs: Array<() => void> = [];

  constructor(opts: AudioManagerOptions = {}) {
    this.createContext = opts.createContext ?? defaultCreateContext;
    this.now = opts.now ?? defaultNow;
    this.maxVoices = opts.maxVoices ?? 24;
  }

  /** 是否有可用的 AudioContext（会尝试惰性创建） */
  get available(): boolean {
    return this.ensureContext() !== null;
  }

  /** 当前静音状态 */
  get isMuted(): boolean {
    return this.muted;
  }

  getVolume(): { sfx: number; music: number } {
    return { sfx: this.sfxVolume, music: this.musicVolume };
  }

  // ───────────────────────── 上下文 / 解锁 ─────────────────────────

  private ensureContext(): AudioContext | null {
    if (this.ctx || this.ctxFailed) return this.ctx;
    try {
      const ctx = this.createContext();
      if (!ctx) {
        this.ctxFailed = true;
        return null;
      }
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.sfxBus = ctx.createGain();
      this.musicBus = ctx.createGain();
      this.sfxBus.connect(this.master);
      this.musicBus.connect(this.master);
      this.master.connect(ctx.destination);
      this.applyGains();
    } catch (err) {
      console.warn('[Audio] AudioContext unavailable', err);
      this.ctx = null;
      this.ctxFailed = true;
    }
    return this.ctx;
  }

  /**
   * 在用户手势回调中调用：创建/恢复 AudioContext。
   * iOS Safari 需要在手势内 resume 并播放一段静音缓冲才能真正解锁。
   */
  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      if (ctx.state !== 'running') {
        const p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => undefined);
      }
      const buf = ctx.createBuffer(1, 1, ctx.sampleRate || 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      /* ignore */
    }
    if (this.musicWanted) this.startMusicScheduler();
  }

  /**
   * 安装一次性手势监听：首次 pointerdown / touchend / keydown 时调用 unlock()。
   * 返回移除监听的函数。无 DOM 时为 no-op。
   */
  installUnlockListeners(target?: EventTarget): () => void {
    const t = target ?? (typeof window !== 'undefined' ? window : undefined);
    if (!t || typeof t.addEventListener !== 'function') return () => undefined;
    const types = ['pointerdown', 'touchend', 'mousedown', 'keydown'];
    const handler = (): void => {
      this.unlock();
      if (this.ctx?.state === 'running') remove();
    };
    const remove = (): void => types.forEach((ty) => t.removeEventListener(ty, handler, true));
    types.forEach((ty) => t.addEventListener(ty, handler, true));
    return remove;
  }

  /** 挂起（切后台时） */
  suspend(): void {
    try {
      const p = this.ctx?.suspend();
      if (p && typeof p.catch === 'function') p.catch(() => undefined);
    } catch {
      /* ignore */
    }
  }

  /** 恢复（回到前台时） */
  resume(): void {
    try {
      const p = this.ctx?.resume();
      if (p && typeof p.catch === 'function') p.catch(() => undefined);
    } catch {
      /* ignore */
    }
  }

  // ───────────────────────── 音量 ─────────────────────────

  setVolume(v: { sfx?: number; music?: number }): void {
    const c = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);
    if (v.sfx !== undefined) this.sfxVolume = c(v.sfx);
    if (v.music !== undefined) this.musicVolume = c(v.music);
    this.applyGains();
  }

  setMuted(muted: boolean): void {
    this.muted = !!muted;
    this.applyGains();
  }

  /** 应用存档设置 */
  applySettings(s: Partial<SaveSettings>): void {
    this.setVolume({ sfx: s.sfxVolume, music: s.musicVolume });
    if (typeof s.muted === 'boolean') this.setMuted(s.muted);
  }

  /** 从存档读取设置，并在 'save:changed' 时自动同步；返回取消同步的函数 */
  syncWithSave(store: Pick<SaveStore, 'getSettings'>): () => void {
    this.applySettings(store.getSettings());
    const off = appEvents.on('save:changed', (d) => this.applySettings(d.settings));
    this.unsubs.push(off);
    return off;
  }

  private applyGains(): void {
    if (!this.ctx || !this.master || !this.sfxBus || !this.musicBus) return;
    try {
      const t = this.ctx.currentTime;
      this.master.gain.setValueAtTime(this.muted ? 0 : 1, t);
      this.sfxBus.gain.setValueAtTime(this.sfxVolume * 0.6, t);
      this.musicBus.gain.setValueAtTime(this.musicVolume * 0.25, t);
    } catch {
      /* ignore */
    }
  }

  // ───────────────────────── 事件 → 音效 ─────────────────────────

  /**
   * 把一帧的 EffectEvent 映射为音效并播放；同名音效按 THROTTLE_MS 节流。
   * 返回本次实际触发的音效名（便于调试/测试）。
   */
  handleEvents(events: readonly EffectEvent[] | null | undefined): SoundName[] {
    const played: SoundName[] = [];
    if (!events || events.length === 0) return played;
    for (const e of events) {
      const name = soundForEvent(e);
      if (name && this.play(name)) played.push(name);
    }
    return played;
  }

  /**
   * 播放音效（受节流限制）。返回是否通过节流（即使无 AudioContext / 静音也按节流计时）。
   */
  play(name: SoundName): boolean {
    const now = this.now();
    const last = this.lastPlayed.get(name);
    const gap = THROTTLE_MS[name] ?? DEFAULT_THROTTLE_MS;
    if (last !== undefined && now - last < gap) return false;
    this.lastPlayed.set(name, now);

    const ctx = this.ensureContext();
    if (!ctx || this.muted || this.sfxVolume <= 0) return true;
    // 非关键音效受同时发声数限制
    const t = ctx.currentTime;
    this.voiceEnds = this.voiceEnds.filter((e) => e > t);
    const important = name === 'win' || name === 'lose' || name.startsWith('wave') || name === 'bossSpawn';
    if (!important && this.voiceEnds.length >= this.maxVoices) return true;
    try {
      this.synth(name);
    } catch (err) {
      console.warn('[Audio] failed to play', name, err);
    }
    return true;
  }

  // ───────────────────────── 合成 ─────────────────────────

  private tone(freq: number, dur: number, o: ToneOpts = {}): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus) return;
    const t0 = ctx.currentTime + (o.delay ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), t0 + dur);
    const peak = o.gain ?? 0.3;
    const atk = o.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(o.dest ?? this.sfxBus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
    this.voiceEnds.push(t0 + dur);
  }

  private getNoise(): AudioBuffer | null {
    const ctx = this.ctx;
    if (!ctx) return null;
    if (!this.noiseBuf) {
      const rate = ctx.sampleRate || 44100;
      const buf = ctx.createBuffer(1, Math.floor(rate * 1), rate);
      const data = buf.getChannelData(0);
      // 简单 LCG 生成白噪声（确定性，便于复现）
      let s = 12345;
      for (let i = 0; i < data.length; i++) {
        s = (s * 1103515245 + 12345) >>> 0;
        data[i] = (s / 0xffffffff) * 2 - 1;
      }
      this.noiseBuf = buf;
    }
    return this.noiseBuf;
  }

  private noise(dur: number, o: NoiseOpts = {}): void {
    const ctx = this.ctx;
    const buf = this.getNoise();
    if (!ctx || !buf || !this.sfxBus) return;
    const t0 = ctx.currentTime + (o.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = o.filter ?? 'lowpass';
    f.frequency.setValueAtTime(o.freq ?? 2000, t0);
    if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), t0 + dur);
    f.Q.setValueAtTime(o.q ?? 1, t0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(o.gain ?? 0.3, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxBus);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
    this.voiceEnds.push(t0 + dur);
  }

  private arpeggio(notes: number[], step: number, dur: number, type: OscillatorType, gain: number): void {
    notes.forEach((n, i) => this.tone(midi(n), dur, { type, gain, delay: i * step }));
  }

  private shootSound(kind: ProjectileKind): void {
    switch (kind) {
      case 'corn': // 短促的“噗”
        this.tone(520, 0.07, { type: 'square', to: 260, gain: 0.12 });
        this.noise(0.04, { filter: 'bandpass', freq: 1800, gain: 0.08 });
        break;
      case 'ice': // 清脆的“叮”
        this.tone(1400, 0.12, { type: 'triangle', to: 1800, gain: 0.12 });
        this.tone(2100, 0.08, { type: 'sine', gain: 0.05, delay: 0.01 });
        break;
      case 'sushi': // 低沉的“咻”
        this.tone(330, 0.09, { type: 'sawtooth', to: 180, gain: 0.08 });
        this.noise(0.06, { filter: 'highpass', freq: 3000, to: 1200, gain: 0.05 });
        break;
    }
  }

  private synth(name: SoundName): void {
    switch (name) {
      case 'click':
        this.tone(880, 0.05, { type: 'square', gain: 0.08 });
        break;
      case 'place':
        this.tone(220, 0.12, { type: 'triangle', to: 440, gain: 0.25 });
        this.noise(0.08, { filter: 'lowpass', freq: 600, gain: 0.15 });
        break;
      case 'remove':
        this.tone(440, 0.15, { type: 'triangle', to: 180, gain: 0.2 });
        break;
      case 'defenderDied':
        this.tone(300, 0.25, { type: 'sawtooth', to: 80, gain: 0.15 });
        this.noise(0.15, { filter: 'lowpass', freq: 1200, to: 200, gain: 0.15 });
        break;
      case 'shoot:corn':
        this.shootSound('corn');
        break;
      case 'shoot:ice':
        this.shootSound('ice');
        break;
      case 'shoot:sushi':
        this.shootSound('sushi');
        break;
      case 'hit:corn':
        this.noise(0.05, { filter: 'lowpass', freq: 900, gain: 0.18 });
        break;
      case 'hit:ice':
        this.tone(1800, 0.1, { type: 'sine', to: 900, gain: 0.08 });
        this.noise(0.06, { filter: 'highpass', freq: 4000, gain: 0.08 });
        break;
      case 'hit:sushi':
        this.noise(0.06, { filter: 'bandpass', freq: 700, q: 2, gain: 0.2 });
        break;
      case 'armorBroken': // 金属“哐”
        this.tone(620, 0.3, { type: 'square', to: 300, gain: 0.12 });
        this.tone(931, 0.25, { type: 'square', to: 450, gain: 0.08 });
        this.noise(0.2, { filter: 'highpass', freq: 2500, gain: 0.15 });
        break;
      case 'monsterSpawn':
        this.tone(140, 0.25, { type: 'sawtooth', to: 110, gain: 0.08 });
        break;
      case 'bossSpawn':
        this.tone(70, 0.8, { type: 'sawtooth', to: 50, gain: 0.25, attack: 0.05 });
        this.tone(105, 0.8, { type: 'square', to: 75, gain: 0.1, attack: 0.05 });
        break;
      case 'bite': // “咔嚓”
        this.noise(0.05, { filter: 'bandpass', freq: 1500, q: 3, gain: 0.2 });
        this.noise(0.05, { filter: 'bandpass', freq: 1100, q: 3, gain: 0.15, delay: 0.07 });
        break;
      case 'monsterDied':
        this.tone(400, 0.3, { type: 'triangle', to: 90, gain: 0.15 });
        break;
      case 'explosion':
        this.noise(0.7, { filter: 'lowpass', freq: 2500, to: 80, gain: 0.5 });
        this.tone(90, 0.5, { type: 'sine', to: 35, gain: 0.4 });
        break;
      case 'energySpawn':
        this.tone(660, 0.12, { type: 'sine', to: 990, gain: 0.07 });
        break;
      case 'energyCollect':
        this.arpeggio([84, 88, 91], 0.04, 0.1, 'triangle', 0.12);
        break;
      case 'wave':
        this.arpeggio([60, 64, 67], 0.1, 0.2, 'square', 0.1);
        break;
      case 'waveFlag': // 更醒目：号角 + 鼓
        this.arpeggio([55, 60, 64, 67, 72], 0.09, 0.3, 'sawtooth', 0.12);
        this.noise(0.3, { filter: 'lowpass', freq: 400, gain: 0.3 });
        this.noise(0.3, { filter: 'lowpass', freq: 400, gain: 0.3, delay: 0.25 });
        break;
      case 'waveFinal':
        this.arpeggio([48, 55, 60, 63, 67, 72], 0.1, 0.4, 'sawtooth', 0.14);
        this.noise(0.4, { filter: 'lowpass', freq: 350, gain: 0.35 });
        this.noise(0.4, { filter: 'lowpass', freq: 350, gain: 0.35, delay: 0.3 });
        this.noise(0.5, { filter: 'lowpass', freq: 350, gain: 0.4, delay: 0.6 });
        break;
      case 'win':
        this.arpeggio([72, 76, 79, 84, 79, 84], 0.12, 0.25, 'triangle', 0.18);
        this.tone(midi(48), 0.9, { type: 'square', gain: 0.06, delay: 0.36 });
        break;
      case 'lose':
        this.arpeggio([67, 63, 60, 55], 0.22, 0.4, 'sawtooth', 0.12);
        this.tone(midi(43), 1.2, { type: 'triangle', gain: 0.15, delay: 0.66 });
        break;
    }
  }

  // ───────────────────────── 背景音乐 ─────────────────────────

  /** 开始循环背景音乐（未 unlock 时会在 unlock 后自动开始） */
  startMusic(): void {
    this.musicWanted = true;
    if (this.ctx && this.ctx.state === 'running') this.startMusicScheduler();
  }

  stopMusic(): void {
    this.musicWanted = false;
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  get musicPlaying(): boolean {
    return this.musicTimer !== null;
  }

  private startMusicScheduler(): void {
    const ctx = this.ctx;
    if (!ctx || this.musicTimer !== null || typeof setInterval !== 'function') return;
    this.musicStep = 0;
    this.musicNextTime = ctx.currentTime + 0.1;
    const stepDur = 60 / MUSIC_BPM / 2; // 八分音符
    const tick = (): void => {
      if (!this.ctx || !this.musicBus) return;
      const now = this.ctx.currentTime;
      if (this.musicNextTime < now) this.musicNextTime = now + 0.05; // 后台恢复后跳过积压
      while (this.musicNextTime < now + 0.3) {
        const i = this.musicStep % MUSIC_LEAD.length;
        const delay = this.musicNextTime - now;
        const lead = MUSIC_LEAD[i];
        if (lead) {
          this.tone(midi(lead), stepDur * 0.9, { type: 'triangle', gain: 0.35, delay, dest: this.musicBus });
        }
        if (i % 2 === 0) {
          this.tone(midi(MUSIC_BASS[i]), stepDur * 1.8, { type: 'sine', gain: 0.5, delay, dest: this.musicBus });
        }
        this.musicStep++;
        this.musicNextTime += stepDur;
      }
    };
    try {
      tick();
    } catch {
      return;
    }
    this.musicTimer = setInterval(() => {
      try {
        tick();
      } catch {
        /* ignore */
      }
    }, 100);
  }

  /** 释放资源（停止音乐、关闭上下文、取消事件订阅） */
  dispose(): void {
    this.stopMusic();
    this.unsubs.forEach((f) => f());
    this.unsubs = [];
    try {
      const p = this.ctx?.close();
      if (p && typeof p.catch === 'function') p.catch(() => undefined);
    } catch {
      /* ignore */
    }
    this.ctx = null;
    this.master = this.sfxBus = this.musicBus = null;
    this.noiseBuf = null;
  }

  /** 内部订阅（单例使用） */
  bindAppEvents(): void {
    this.unsubs.push(
      appEvents.on('app:visibility', ({ visible }) => (visible ? this.resume() : this.suspend())),
      appEvents.on('audio:mute', (m) => this.setMuted(m)),
    );
  }
}

let singleton: AudioManager | null = null;

/** 全局音频单例 */
export function getAudio(): AudioManager {
  if (!singleton) {
    singleton = new AudioManager();
    singleton.bindAppEvents();
  }
  return singleton;
}

/** 测试用：重置单例 */
export function __resetAudioSingleton(): void {
  singleton?.dispose();
  singleton = null;
}
