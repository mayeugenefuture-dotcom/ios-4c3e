import type { DefenderId, LevelDef, MonsterId, SpawnGroup, WaveDef } from '../core/types';

/** 刷怪组简写 */
function g(
  monster: MonsterId,
  count: number,
  interval: number,
  extra: { row?: number; offset?: number } = {},
): SpawnGroup {
  return { monster, count, interval, ...extra };
}

/** 波次简写 */
function w(delay: number, spawns: SpawnGroup[], flag = false): WaveDef {
  return flag ? { delay, spawns, flag } : { delay, spawns };
}

const BASIC: DefenderId[] = ['toaster', 'cornShooter'];
const L2_SET: DefenderId[] = [...BASIC, 'pineapple'];
const L3_SET: DefenderId[] = [...L2_SET, 'chiliBomb'];
const L4_SET: DefenderId[] = [...L3_SET, 'iceCream'];
const ALL: DefenderId[] = [...L4_SET, 'sushiGatling'];

/**
 * 全部关卡（id 1~10，逐步解锁防御者与怪物）。
 * 解锁节奏：
 *  1 吐司机 + 玉米炮手 → 2 菠萝盾 → 3 辣椒炸弹 → 4 冰淇淋筒 → 5 寿司连发
 *  怪物：1 馋嘴虫 → 2 锅盖怪 → 4 饿疯跑者 → 10 暴食巨兽(Boss)
 */
export const LEVELS: readonly LevelDef[] = [
  {
    id: 1,
    name: '早餐时光',
    description: '几只馋嘴虫闻着吐司香味爬来了，用玉米炮手守住餐桌！',
    theme: 'breakfast',
    startEnergy: 150,
    availableDefenders: [...BASIC],
    skyEnergy: true,
    rewardDefender: 'pineapple',
    waves: [
      w(20, [g('grub', 1, 0, { row: 2 })]),
      w(20, [g('grub', 3, 8)]),
      w(15, [g('grub', 5, 4)], true),
    ],
  },
  {
    id: 2,
    name: '煎蛋小径',
    description: '锅盖怪顶着锅盖来了，用菠萝盾拖住它们。',
    theme: 'breakfast',
    startEnergy: 150,
    availableDefenders: [...L2_SET],
    skyEnergy: true,
    rewardDefender: 'chiliBomb',
    waves: [
      w(20, [g('grub', 2, 8)]),
      w(18, [g('grub', 3, 6), g('potLid', 1, 0, { offset: 6 })]),
      w(18, [g('grub', 4, 4), g('potLid', 2, 6)]),
      w(15, [g('grub', 6, 2.5), g('potLid', 2, 4, { offset: 3 })], true),
    ],
  },
  {
    id: 3,
    name: '午间饭堂',
    description: '怪物越聚越多，关键时刻扔下辣椒炸弹！',
    theme: 'lunch',
    startEnergy: 150,
    availableDefenders: [...L3_SET],
    skyEnergy: true,
    rewardDefender: 'iceCream',
    waves: [
      w(20, [g('grub', 3, 7)]),
      w(18, [g('grub', 4, 5), g('potLid', 1, 0, { offset: 5 })]),
      w(18, [g('grub', 4, 4), g('potLid', 2, 5)]),
      w(15, [g('grub', 8, 1.5), g('potLid', 3, 3)], true),
    ],
  },
  {
    id: 4,
    name: '外卖高峰',
    description: '饿疯跑者冲得飞快，用冰淇淋筒让它们冷静一下。',
    theme: 'lunch',
    startEnergy: 175,
    availableDefenders: [...L4_SET],
    skyEnergy: true,
    rewardDefender: 'sushiGatling',
    waves: [
      w(20, [g('grub', 3, 6)]),
      w(18, [g('grub', 3, 5), g('runner', 1, 0, { offset: 4 })]),
      w(18, [g('grub', 4, 4), g('potLid', 2, 5), g('runner', 2, 6)]),
      w(15, [g('grub', 6, 2), g('potLid', 2, 4), g('runner', 3, 3)], true),
    ],
  },
  {
    id: 5,
    name: '下午茶会',
    description: '寿司连发登场，火力全开！',
    theme: 'lunch',
    startEnergy: 200,
    availableDefenders: [...ALL],
    skyEnergy: true,
    waves: [
      w(20, [g('grub', 3, 6)]),
      w(18, [g('grub', 4, 4), g('potLid', 2, 6)]),
      w(16, [g('grub', 4, 3), g('runner', 3, 4)]),
      w(16, [g('grub', 5, 3), g('potLid', 3, 4), g('runner', 2, 5)]),
      w(15, [g('grub', 8, 1.5), g('potLid', 3, 3), g('runner', 3, 3)], true),
    ],
  },
  {
    id: 6,
    name: '晚餐长桌',
    description: '天色渐晚，怪物的队伍越来越长。',
    theme: 'dinner',
    startEnergy: 200,
    availableDefenders: [...ALL],
    skyEnergy: true,
    waves: [
      w(20, [g('grub', 4, 5)]),
      w(16, [g('grub', 4, 4), g('potLid', 2, 5)]),
      w(16, [g('grub', 5, 3), g('runner', 3, 4)]),
      w(15, [g('grub', 8, 1.5), g('potLid', 3, 3)], true),
      w(16, [g('grub', 5, 3), g('potLid', 3, 4), g('runner', 3, 4)]),
      w(15, [g('grub', 10, 1.2), g('potLid', 4, 2.5), g('runner', 4, 3)], true),
    ],
  },
  {
    id: 7,
    name: '深夜厨房',
    description: '厨房里没有阳光，能量只能靠吐司机产出。',
    theme: 'midnight',
    startEnergy: 300,
    availableDefenders: [...ALL],
    skyEnergy: false,
    waves: [
      w(25, [g('grub', 3, 6)]),
      w(18, [g('grub', 4, 4), g('potLid', 2, 5)]),
      w(16, [g('grub', 5, 3), g('runner', 3, 4)]),
      w(15, [g('grub', 8, 1.5), g('potLid', 3, 3), g('runner', 2, 4)], true),
      w(16, [g('grub', 6, 2.5), g('potLid', 4, 3), g('runner', 3, 3)]),
      w(15, [g('grub', 10, 1.2), g('potLid', 5, 2.5), g('runner', 4, 3)], true),
    ],
  },
  {
    id: 8,
    name: '夜宵小摊',
    description: '跑者成群结队，小心侧翼！',
    theme: 'dinner',
    startEnergy: 250,
    availableDefenders: [...ALL],
    skyEnergy: true,
    waves: [
      w(20, [g('grub', 4, 4)]),
      w(16, [g('runner', 4, 3)]),
      w(16, [g('grub', 5, 3), g('potLid', 3, 4)]),
      w(15, [g('grub', 8, 1.2), g('runner', 5, 2)], true),
      w(16, [g('grub', 6, 2.5), g('potLid', 4, 3), g('runner', 4, 3)]),
      w(15, [g('grub', 12, 1), g('potLid', 5, 2), g('runner', 6, 2)], true),
    ],
  },
  {
    id: 9,
    name: '午夜冰箱',
    description: '冰箱灯光昏暗，没有天降能量，还要面对铁锅大军。',
    theme: 'midnight',
    startEnergy: 300,
    availableDefenders: [...ALL],
    skyEnergy: false,
    waves: [
      w(25, [g('grub', 4, 5)]),
      w(18, [g('potLid', 3, 5)]),
      w(16, [g('grub', 5, 3), g('runner', 3, 3)]),
      w(15, [g('grub', 8, 1.2), g('potLid', 5, 2.5)], true),
      w(16, [g('grub', 6, 2), g('potLid', 4, 3), g('runner', 4, 3)]),
      w(16, [g('grub', 8, 2), g('potLid', 5, 2.5), g('runner', 4, 2.5)]),
      w(15, [g('grub', 14, 0.9), g('potLid', 6, 2), g('runner', 6, 2)], true),
    ],
  },
  {
    id: 10,
    name: '饕餮盛宴',
    description: '暴食巨兽亲自登场！守住最后的盛宴！',
    theme: 'dinner',
    startEnergy: 300,
    availableDefenders: [...ALL],
    skyEnergy: true,
    waves: [
      w(20, [g('grub', 5, 4)]),
      w(16, [g('grub', 5, 3), g('potLid', 3, 4)]),
      w(16, [g('grub', 6, 2.5), g('runner', 4, 3)]),
      w(15, [g('grub', 10, 1.2), g('potLid', 4, 2.5), g('runner', 3, 3)], true),
      w(16, [g('grub', 6, 2), g('potLid', 5, 2.5), g('runner', 5, 2.5)]),
      w(16, [g('grub', 8, 1.5), g('potLid', 5, 2), g('runner', 5, 2)]),
      w(
        15,
        [
          g('glutton', 1, 0, { row: 2, offset: 2 }),
          g('glutton', 2, 6, { offset: 12 }),
          g('grub', 14, 0.9),
          g('potLid', 6, 2),
          g('runner', 6, 2),
        ],
        true,
      ),
    ],
  },
];

/** 按 id 获取关卡；不存在返回 undefined */
export function getLevel(id: number): LevelDef | undefined {
  return LEVELS.find((l) => l.id === id);
}

/** 关卡总数 */
export const LEVEL_COUNT = LEVELS.length;

/** 关卡中出现的全部怪物种类（去重，按首次出现顺序） */
export function getLevelMonsters(level: LevelDef): MonsterId[] {
  const out: MonsterId[] = [];
  for (const wave of level.waves) {
    for (const s of wave.spawns) {
      if (!out.includes(s.monster)) out.push(s.monster);
    }
  }
  return out;
}
