/**
 * 美食守卫战 —— 核心类型契约
 *
 * 本文件是各模块（sim / render / ui / save / audio）之间共享的唯一契约。
 * - 纯类型 + 少量常量，不依赖 DOM，可在 Node(Vitest) 中直接使用。
 * - 修改已有字段属于破坏性变更，请只做“新增可选字段”式的扩展。
 *
 * 坐标约定（逻辑格坐标）：
 * - 草坪（餐桌）共 GRID_ROWS 行 × GRID_COLS 列，row ∈ [0, GRID_ROWS)，自上而下；col ∈ [0, GRID_COLS)，自左向右。
 * - 防御者占据整格 (row, col)，其中心的浮点坐标为 x = col + 0.5。
 * - 怪物/子弹沿行移动，x 为浮点列坐标：怪物从 x ≈ MONSTER_SPAWN_X(9.5) 进入，向左走，x < LOSE_X(0) 即判负。
 * - 能量掉落物使用 (x, y) 浮点格坐标，y 与 row 同方向（0 为最上方），用于玩家点击收集。
 * - 时间单位一律为“秒”，速度单位为“格/秒”。
 */

// ───────────────────────────── 常量 ─────────────────────────────

/** 行数（车道数） */
export const GRID_ROWS = 5;
/** 列数 */
export const GRID_COLS = 9;
/** 怪物出生时的 x 坐标（在棋盘右侧外一点） */
export const MONSTER_SPAWN_X = 9.5;
/** 怪物 x 小于该值即判定玩家失败 */
export const LOSE_X = 0;
/** 逻辑分辨率宽（横屏） */
export const LOGICAL_WIDTH = 1280;
/** 逻辑分辨率高（横屏） */
export const LOGICAL_HEIGHT = 720;

// ───────────────────────────── ID ─────────────────────────────

/**
 * 防御者 ID
 * - toaster       吐司机：周期性产出能量
 * - cornShooter   玉米炮手：直线发射玉米粒
 * - iceCream      冰淇淋筒：发射减速冰球
 * - pineapple     菠萝盾：高血量阻挡
 * - chiliBomb     辣椒炸弹：一次性 3x3 爆炸
 * - sushiGatling  寿司连发：一次发射两发寿司
 */
export type DefenderId =
  | 'toaster'
  | 'cornShooter'
  | 'iceCream'
  | 'pineapple'
  | 'chiliBomb'
  | 'sushiGatling';

/** 全部防御者 ID（顺序即默认卡片顺序） */
export const DEFENDER_IDS: readonly DefenderId[] = [
  'toaster',
  'cornShooter',
  'iceCream',
  'pineapple',
  'chiliBomb',
  'sushiGatling',
];

/**
 * 怪物 ID
 * - grub     馋嘴虫：普通
 * - potLid   锅盖怪：顶着锅盖（护甲）
 * - runner   饿疯跑者：移动快
 * - glutton  暴食巨兽：Boss 级高血量，一口吞掉防御者
 */
export type MonsterId = 'grub' | 'potLid' | 'runner' | 'glutton';

/** 全部怪物 ID */
export const MONSTER_IDS: readonly MonsterId[] = ['grub', 'potLid', 'runner', 'glutton'];

/** 子弹类型：玉米粒 / 冰球(带减速) / 寿司 */
export type ProjectileKind = 'corn' | 'ice' | 'sushi';

/** 防御者定位，便于 UI 分类展示与 AI/逻辑分派 */
export type DefenderRole = 'producer' | 'shooter' | 'wall' | 'bomb';

// ───────────────────────────── 数值定义 ─────────────────────────────

/** 减速效果 */
export interface SlowEffect {
  /** 速度倍率（0.5 = 减速 50%）；同时作用于啃食速度 */
  factor: number;
  /** 持续时间（秒），重复命中时刷新 */
  duration: number;
}

/** 防御者数值定义（静态配置，见 src/data/defenders.ts） */
export interface DefenderDef {
  id: DefenderId;
  /** 中文显示名 */
  name: string;
  /** 简短描述（卡片/图鉴用） */
  description: string;
  role: DefenderRole;
  /** 放置花费的能量 */
  cost: number;
  /** 生命值 */
  hp: number;
  /** 卡片冷却时间（秒）：放置后需等待多久才能再次放置同种防御者 */
  cooldown: number;
  /** 开局时卡片是否处于冷却中（true 则开局需等待一次完整 cooldown） */
  startsOnCooldown: boolean;
  /** 攻击间隔（秒）；不攻击的防御者为 0 */
  attackInterval: number;
  /** 每发子弹伤害；不攻击的为 0 */
  damage: number;
  /** 发射的子弹类型；不发射子弹为 null */
  projectile: ProjectileKind | null;
  /** 每次攻击发射的子弹数（寿司连发为 2），默认 1 */
  shotsPerAttack: number;
  /** 同一次攻击内相邻两发子弹的时间间隔（秒） */
  shotGap: number;
  /** 子弹附带的减速效果（冰淇淋筒） */
  slow?: SlowEffect;
  /** 每次产出的能量（吐司机） */
  produceAmount?: number;
  /** 产能间隔（秒） */
  produceInterval?: number;
  /** 放置后首次产能/首次攻击的延迟（秒）；缺省等于对应间隔 */
  initialDelay?: number;
  /** 引信时间（秒）：放置后多久爆炸（辣椒炸弹） */
  fuse?: number;
  /** 爆炸半径（格，切比雪夫距离）：1 表示以自身为中心的 3x3 */
  explosionRadius?: number;
  /** 爆炸伤害（无视护甲先后顺序，先扣护甲再扣血） */
  explosionDamage?: number;
  /** 是否一次性（触发后自身消失） */
  oneShot: boolean;
}

/** 怪物数值定义（静态配置，见 src/data/monsters.ts） */
export interface MonsterDef {
  id: MonsterId;
  /** 中文显示名 */
  name: string;
  /** 简短描述（图鉴用） */
  description: string;
  /** 本体生命值 */
  hp: number;
  /** 额外护甲值（锅盖），先扣护甲再扣本体；无护甲为 0 */
  armorHp: number;
  /** 移动速度（格/秒） */
  speed: number;
  /** 啃食每秒伤害 */
  biteDps: number;
  /** 是否一口秒杀防御者（暴食巨兽）；为 true 时咬合动作完成即直接摧毁防御者 */
  instantKill: boolean;
  /** instantKill 时的咬合前摇（秒） */
  biteWindup?: number;
  /** 进度条权重（越强越大），用于计算关卡进度与波次强度 */
  weight: number;
  /** 是否为 Boss（UI 可展示血条） */
  boss: boolean;
}

/** 一组刷怪 */
export interface SpawnGroup {
  /** 怪物种类 */
  monster: MonsterId;
  /** 出现的行；缺省则每只随机选一行 */
  row?: number;
  /** 数量 */
  count: number;
  /** 同组相邻两只的出生间隔（秒） */
  interval: number;
  /** 相对本波开始时刻的偏移（秒），默认 0 */
  offset?: number;
}

/** 一波怪物 */
export interface WaveDef {
  /**
   * 本波开始前的等待时间（秒）。
   * 第 1 波：从关卡开始计时；其后各波：从上一波“全部刷完”开始计时。
   * （真实实现可在场上怪物全部被消灭时提前开始下一波。）
   */
  delay: number;
  /** 本波的刷怪组，所有组从本波开始时刻（+offset）并行刷出 */
  spawns: SpawnGroup[];
  /** 是否为“一大波”（UI 显示旗帜/提示） */
  flag?: boolean;
}

/** 关卡定义 */
export interface LevelDef {
  /** 关卡编号，从 1 开始，连续且唯一 */
  id: number;
  /** 关卡名 */
  name: string;
  /** 关卡简介 */
  description: string;
  /** 初始能量 */
  startEnergy: number;
  /** 本关可用的防御者（卡片栏顺序） */
  availableDefenders: DefenderId[];
  /** 波次 */
  waves: WaveDef[];
  /** 是否自然从天上掉落能量（夜间/室内关卡为 false） */
  skyEnergy: boolean;
  /** 通关后解锁的新防御者（进度系统使用） */
  rewardDefender?: DefenderId;
  /** 场景主题（渲染选择背景用） */
  theme: 'breakfast' | 'lunch' | 'dinner' | 'midnight';
}

// ───────────────────────────── 运行时实体 ─────────────────────────────

/** 场上的防御者 */
export interface DefenderState {
  id: DefenderId;
  /** 全局唯一实体编号（同一局内所有实体共用一个递增计数器） */
  uid: number;
  row: number;
  col: number;
  hp: number;
  maxHp: number;
  /**
   * 动作倒计时（秒）：到 0 时执行下一次动作——
   * 射手=下次攻击，吐司机=下次产能，辣椒炸弹=爆炸。
   */
  timer: number;
}

/** 场上的怪物 */
export interface MonsterState {
  id: MonsterId;
  uid: number;
  row: number;
  /** 浮点列坐标 */
  x: number;
  hp: number;
  maxHp: number;
  /** 剩余护甲 */
  armorHp: number;
  /** 初始护甲（渲染判断锅盖是否破损） */
  maxArmorHp: number;
  /** 减速效果持续到的游戏时间（GameState.time）；小于当前时间表示未减速 */
  slowedUntil: number;
  /** 是否正在啃食防御者 */
  eating: boolean;
}

/** 飞行中的子弹（只沿本行向右飞） */
export interface ProjectileState {
  uid: number;
  kind: ProjectileKind;
  row: number;
  x: number;
  damage: number;
  /** 命中附带的减速 */
  slow?: SlowEffect;
}

/** 可点击收集的能量（x, y 为浮点格坐标） */
export interface EnergyDrop {
  uid: number;
  x: number;
  y: number;
  /** 收集可获得的能量 */
  value: number;
  /** 下落的目标 y（从天上掉落时 y 逐渐靠近 targetY；吐司机产出时 y≈targetY） */
  targetY: number;
  /** 剩余存在时间（秒），到 0 消失 */
  ttl: number;
  /** 来源：天降 / 防御者产出 */
  source: 'sky' | 'defender';
}

/**
 * 一次性效果事件：每帧 update 开始时清空，update 过程中填充。
 * 渲染层用于播放特效，音效层用于播放声音。
 */
export type EffectEvent =
  /** 放置了防御者 */
  | { type: 'defenderPlaced'; uid: number; defender: DefenderId; row: number; col: number }
  /** 防御者被吃掉/摧毁 */
  | { type: 'defenderDied'; uid: number; defender: DefenderId; row: number; col: number }
  /** 防御者被铲除 */
  | { type: 'defenderRemoved'; uid: number; defender: DefenderId; row: number; col: number }
  /** 防御者开火（每发子弹一条） */
  | { type: 'shoot'; defenderUid: number; kind: ProjectileKind; row: number; x: number }
  /** 子弹命中 */
  | { type: 'hit'; kind: ProjectileKind; row: number; x: number; monsterUid: number }
  /** 怪物护甲被打碎 */
  | { type: 'armorBroken'; monsterUid: number; row: number; x: number }
  /** 怪物出现 */
  | { type: 'monsterSpawned'; uid: number; monster: MonsterId; row: number }
  /** 怪物开始啃食 / 啃了一口（节流，供音效） */
  | { type: 'bite'; monsterUid: number; defenderUid: number; row: number; col: number }
  /** 怪物死亡 */
  | { type: 'monsterDied'; uid: number; monster: MonsterId; row: number; x: number; cause: 'projectile' | 'explosion' }
  /** 爆炸（中心格 + 半径） */
  | { type: 'explosion'; row: number; col: number; radius: number }
  /** 产生了能量掉落物 */
  | { type: 'energySpawned'; uid: number; x: number; y: number; source: 'sky' | 'defender' }
  /** 玩家收集了能量 */
  | { type: 'energyCollected'; uid: number; value: number; x: number; y: number }
  /** 新一波开始（waveIndex 从 0 开始） */
  | { type: 'waveStarted'; waveIndex: number; flag: boolean; final: boolean }
  /** 胜利 */
  | { type: 'won' }
  /** 失败（怪物从哪一行突破） */
  | { type: 'lost'; row: number };

/** EffectEvent 的 type 字面量 */
export type EffectEventType = EffectEvent['type'];

/** 游戏状态 */
export type GameStatus = 'playing' | 'won' | 'lost' | 'paused';

/** 一局游戏的完整状态（渲染只读） */
export interface GameState {
  /** 当前关卡 id */
  levelId: number;
  /** 已进行的游戏时间（秒，暂停时不增长） */
  time: number;
  /** 当前能量 */
  energy: number;
  defenders: DefenderState[];
  monsters: MonsterState[];
  projectiles: ProjectileState[];
  energyDrops: EnergyDrop[];
  /** 各卡片剩余冷却（秒），0 表示可用；不在本关可用列表的卡片也有值（忽略即可） */
  cardCooldowns: Record<DefenderId, number>;
  /** 当前（最近开始的）波次下标；第一波开始前为 -1 */
  waveIndex: number;
  /** 总波数 */
  totalWaves: number;
  /** 关卡进度 0~1（用于进度条） */
  progress: number;
  status: GameStatus;
  /**
   * 本帧事件：每次 update 开始时清空，update 过程中重填。
   * 两次 update 之间由玩家操作（place / removeDefender / collectEnergy）产生的事件，
   * 会在下一次 update 开始时并入本数组（即使处于暂停状态也会并入），保证渲染/音效不会漏掉。
   */
  events: EffectEvent[];
}

// ───────────────────────────── 模拟器接口 ─────────────────────────────

/** 游戏逻辑模拟器（纯逻辑，不依赖 DOM / 时间源，由外部驱动 update） */
export interface GameSim {
  /** 推进 dt 秒（实现应内部做定步长/截断，dt 过大时不应穿模） */
  update(dt: number): void;
  /** 获取当前状态（只读，请勿修改；可每帧获取） */
  getState(): Readonly<GameState>;
  /** 能否在 (row, col) 放置 def：在本关可用、能量足够、卡片冷却结束、格子为空、游戏进行中 */
  canPlace(def: DefenderId, row: number, col: number): boolean;
  /** 放置防御者；成功则扣能量、进入冷却并返回 true */
  place(def: DefenderId, row: number, col: number): boolean;
  /** 铲除 (row, col) 上的防御者（不返还能量）；成功返回 true */
  removeDefender(row: number, col: number): boolean;
  /** 收集指定 uid 的能量掉落物，返回获得的能量（不存在则返回 0） */
  collectEnergy(uid: number): number;
  /** 暂停（status 变为 'paused'，update 不再推进） */
  pause(): void;
  /** 继续（从 'paused' 恢复为 'playing'） */
  resume(): void;
}

/** 创建模拟器的选项 */
export interface GameSimOptions {
  /** 随机种子，相同种子 + 相同操作序列应得到相同结果 */
  seed?: number;
}

/** 模拟器工厂签名 */
export type CreateGameSim = (level: LevelDef, opts?: GameSimOptions) => GameSim;
