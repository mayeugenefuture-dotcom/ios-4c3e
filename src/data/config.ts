/**
 * 全局玩法数值（与具体防御者/怪物无关的调参项）。
 * 逻辑模拟(src/sim)应从这里读取，避免魔法数字散落各处。
 */
export const GAME_CONFIG = {
  /** 天降能量：首次掉落延迟（秒） */
  skyEnergyFirstDelay: 5,
  /** 天降能量：掉落间隔（秒） */
  skyEnergyInterval: 10,
  /** 每个能量掉落物的数值 */
  skyEnergyValue: 25,
  /** 天降能量下落速度（格/秒） */
  skyEnergyFallSpeed: 0.8,
  /** 能量掉落物落地后存在时间（秒），超时消失 */
  energyDropTtl: 10,
  /** 子弹飞行速度（格/秒） */
  projectileSpeed: 6,
  /** 子弹飞出该 x 后销毁 */
  projectileMaxX: 10,
  /** 怪物与防御者中心距离小于该值时开始啃食（格） */
  biteRange: 0.45,
  /** 射手只有在本行有怪物且怪物 x <= 该值时才开火（即进入屏幕） */
  shooterSightX: 9.2,
  /** 模拟固定步长（秒） */
  fixedStep: 1 / 60,
  /** 单次 update 允许的最大 dt（秒），超出截断，防止切后台回来时跳帧 */
  maxFrameDt: 0.25,
  /** 能量上限 */
  maxEnergy: 9990,
} as const;

export type GameConfig = typeof GAME_CONFIG;
