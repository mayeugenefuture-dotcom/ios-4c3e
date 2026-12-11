/**
 * 音效钩子：UI/渲染层只通过这里播放声音。
 * 目前为空实现；集成时由 src/audio 接管（可调用 setAudioBackend 注入）。
 */
import type { EffectEvent } from '../core/types';

/** 音效名 */
export type SfxName =
  | 'click'
  | 'select'
  | 'place'
  | 'shovel'
  | 'collect'
  | 'shoot'
  | 'hit'
  | 'armorBreak'
  | 'bite'
  | 'monsterDie'
  | 'defenderDie'
  | 'explosion'
  | 'bigWave'
  | 'win'
  | 'lose'
  | 'denied';

/** 音乐名 */
export type MusicName = 'title' | 'battle' | 'win' | 'lose';

export interface AudioBackend {
  playSfx(name: SfxName): void;
  /** 传 null 停止音乐 */
  playMusic(name: MusicName | null): void;
  /** 可选：直接按战斗 EffectEvent 播放音效（如 src/audio 的 soundForEvent） */
  playEvents?(events: readonly EffectEvent[]): void;
}

const noop: AudioBackend = {
  playSfx() {},
  playMusic() {},
};

let backend: AudioBackend = noop;

/** 注入真正的音频实现 */
export function setAudioBackend(b: AudioBackend | null): void {
  backend = b ?? noop;
}

export function playSfx(name: SfxName): void {
  backend.playSfx(name);
}

export function playMusic(name: MusicName | null): void {
  backend.playMusic(name);
}

/**
 * 按战斗事件播放音效。后端支持 playEvents 时交给后端并返回 true；
 * 否则返回 false，由调用方自行用 SfxName 映射播放。
 */
export function playEffectEvents(events: readonly EffectEvent[]): boolean {
  if (!backend.playEvents) return false;
  if (events.length > 0) backend.playEvents(events);
  return true;
}
