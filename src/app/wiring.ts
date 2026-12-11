/**
 * 集成接线：把 UI 层的最小接口（ProgressStore / AudioBackend）映射到
 * 真实的存档（src/save）与音频（src/audio）实现。main.ts 的 boot 调用 installWiring()。
 */
import type { DefenderId, EffectEvent } from '../core/types';
import { getAudio, soundForEvent, type AudioManager, type SoundName } from '../audio';
import { DEFAULT_SETTINGS, getSaveStore, type SaveStore } from '../save';
import { LEVELS } from '../data/levels';
import { setAudioBackend, type AudioBackend, type MusicName, type SfxName } from '../ui/audioHooks';
import { setProgressStore, type ProgressStore, type Settings } from '../ui/progress';

type SaveLike = Pick<
  SaveStore,
  | 'getData'
  | 'completeLevel'
  | 'isLevelUnlocked'
  | 'isLevelCompleted'
  | 'getUnlockedDefenders'
  | 'getSettings'
  | 'updateSettings'
>;

/** ProgressStore → SaveStore 适配器 */
export function createSaveProgressAdapter(save: SaveLike): ProgressStore {
  return {
    getUnlockedLevel() {
      // 取“已解锁的最大关卡 id”，以 isLevelUnlocked 为准（会过滤非法 id）
      let max = LEVELS[0]?.id ?? 1;
      for (const l of LEVELS) if (save.isLevelUnlocked(l.id)) max = Math.max(max, l.id);
      return max;
    },
    isLevelCleared: (id) => save.isLevelCompleted(id),
    markLevelCleared(id) {
      save.completeLevel(id);
    },
    getUnlockedDefenders: (): DefenderId[] => save.getUnlockedDefenders(),
    getSettings(): Settings {
      const s = save.getSettings();
      return { sfx: s.sfxVolume > 0, music: s.musicVolume > 0 };
    },
    setSettings(patch) {
      const upd: { sfxVolume?: number; musicVolume?: number } = {};
      if (typeof patch.sfx === 'boolean') upd.sfxVolume = patch.sfx ? DEFAULT_SETTINGS.sfxVolume : 0;
      if (typeof patch.music === 'boolean') upd.musicVolume = patch.music ? DEFAULT_SETTINGS.musicVolume : 0;
      save.updateSettings(upd);
    },
  };
}

/** UI 音效名 → src/audio 音效名 */
export const SFX_MAP: Record<SfxName, SoundName> = {
  click: 'click',
  select: 'click',
  place: 'place',
  shovel: 'remove',
  collect: 'energyCollect',
  shoot: 'shoot:corn',
  hit: 'hit:corn',
  armorBreak: 'armorBroken',
  bite: 'bite',
  monsterDie: 'monsterDied',
  defenderDie: 'defenderDied',
  explosion: 'explosion',
  bigWave: 'waveFlag',
  win: 'win',
  lose: 'lose',
  denied: 'click',
};

type AudioLike = Pick<AudioManager, 'play' | 'startMusic' | 'stopMusic'>;

/** AudioBackend → AudioManager 适配器；战斗事件用 soundForEvent 精确映射 */
export function createAudioBackend(audio: AudioLike): AudioBackend {
  return {
    playSfx(name: SfxName) {
      audio.play(SFX_MAP[name]);
    },
    playMusic(name: MusicName | null) {
      // 程序化音乐只有一首循环 BGM：标题/战斗播放，结算与 null 停止
      if (name === 'title' || name === 'battle') audio.startMusic();
      else audio.stopMusic();
    },
    playEvents(events: readonly EffectEvent[]) {
      for (const e of events) {
        const s = soundForEvent(e);
        if (s) audio.play(s);
      }
    },
  };
}

let installed = false;

/** 注入真实存档/音频，并在首次手势时解锁 AudioContext（幂等） */
export function installWiring(target: EventTarget = window): void {
  if (installed) return;
  installed = true;
  const save = getSaveStore();
  setProgressStore(createSaveProgressAdapter(save));

  const audio = getAudio();
  audio.syncWithSave(save);
  setAudioBackend(createAudioBackend(audio));

  const unlock = (): void => {
    audio.unlock();
    target.removeEventListener('pointerdown', unlock);
    target.removeEventListener('touchstart', unlock);
  };
  target.addEventListener('pointerdown', unlock, { passive: true });
  target.addEventListener('touchstart', unlock, { passive: true });
  // 兜底：touchend/keydown 等手势，直到 AudioContext 进入 running
  audio.installUnlockListeners(target);
}
