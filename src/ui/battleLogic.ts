/**
 * 战斗 UI 的纯逻辑（无 DOM，可单测）。
 */
import type { DefenderId, GameState, LevelDef } from '../core/types';
import { DEFENDERS } from '../data/defenders';
import { cooldownRatio } from './layout';

export type CardStatus = 'ready' | 'cooldown' | 'expensive' | 'locked';

export interface CardView {
  id: DefenderId;
  cost: number;
  status: CardStatus;
  /** 冷却遮罩比例 0~1 */
  cooldown: number;
}

/** 计算卡片显示状态 */
export function cardView(state: Readonly<GameState>, level: LevelDef, id: DefenderId): CardView {
  const def = DEFENDERS[id];
  const cd = cooldownRatio(state.cardCooldowns[id] ?? 0, def.cooldown);
  let status: CardStatus = 'ready';
  if (!level.availableDefenders.includes(id)) status = 'locked';
  else if (cd > 0) status = 'cooldown';
  else if (state.energy < def.cost) status = 'expensive';
  return { id, cost: def.cost, status, cooldown: cd };
}

/** 进度条上“大波”旗帜的位置（0~1） */
export function waveFlagPositions(level: LevelDef): number[] {
  const n = level.waves.length;
  const out: number[] = [];
  level.waves.forEach((w, i) => {
    if (w.flag) out.push((i + 1) / n);
  });
  return out;
}

/** 波次提示文案；无需提示返回 null */
export function waveBannerText(flag: boolean, final: boolean): string | null {
  if (final) return '最后一波！';
  if (flag) return '一大波怪物正在靠近！';
  return null;
}

/** 下一关 id；已是最后一关返回 null */
export function nextLevelId(levels: readonly LevelDef[], id: number): number | null {
  return levels.some((l) => l.id === id + 1) ? id + 1 : null;
}

/**
 * 本关卡片列表：关卡可用 ∩ 存档已解锁（保持关卡顺序）。
 * unlocked 缺省或交集为空时回退为关卡全部可用，避免无卡可用。
 */
export function availableCards(level: LevelDef, unlocked?: readonly DefenderId[] | null): DefenderId[] {
  if (!unlocked) return [...level.availableDefenders];
  const set = new Set(unlocked);
  const list = level.availableDefenders.filter((d) => set.has(d));
  return list.length > 0 ? list : [...level.availableDefenders];
}
