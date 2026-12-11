/**
 * 场景名与导航。
 */
import { appEvents } from '../core/events';

export const SCENE = {
  title: 'title',
  levelSelect: 'levelSelect',
  battle: 'battle',
} as const;

export interface BattleParams {
  levelId: number;
}

/** 切换场景（通过全局事件，由 main.ts 中的 SceneManager 执行） */
export function goto(name: (typeof SCENE)[keyof typeof SCENE], params?: unknown): void {
  appEvents.emit('scene:change', { name, params });
}
