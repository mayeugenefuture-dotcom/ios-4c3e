import type { MonsterDef, MonsterId } from '../core/types';

/** 全部怪物数值（原创角色） */
export const MONSTERS: Readonly<Record<MonsterId, MonsterDef>> = {
  grub: {
    id: 'grub',
    name: '馋嘴虫',
    description: '闻到香味就往前爬的贪吃小虫。',
    hp: 200,
    armorHp: 0,
    speed: 0.2,
    biteDps: 100,
    instantKill: false,
    weight: 1,
    boss: false,
  },
  potLid: {
    id: 'potLid',
    name: '锅盖怪',
    description: '顶着一口铁锅盖，锅盖被打掉之前很难伤到它。',
    hp: 200,
    armorHp: 370,
    speed: 0.2,
    biteDps: 100,
    instantKill: false,
    weight: 2,
    boss: false,
  },
  runner: {
    id: 'runner',
    name: '饿疯跑者',
    description: '饿得发慌，一路狂奔冲向餐桌。',
    hp: 180,
    armorHp: 0,
    speed: 0.45,
    biteDps: 100,
    instantKill: false,
    weight: 2,
    boss: false,
  },
  glutton: {
    id: 'glutton',
    name: '暴食巨兽',
    description: '体型庞大的饕餮巨兽，张嘴一口就能吞下任何防御者。',
    hp: 3000,
    armorHp: 0,
    speed: 0.12,
    biteDps: 100,
    instantKill: true,
    biteWindup: 1.2,
    weight: 10,
    boss: true,
  },
};

/** 按 id 获取怪物定义 */
export function getMonster(id: MonsterId): MonsterDef {
  return MONSTERS[id];
}
