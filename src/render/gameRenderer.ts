/**
 * 战斗画面渲染器：只读 GameState，消费 GameState.events 播放特效，
 * 自己维护每个实体的动画状态（受击闪白、开火后坐、死亡倒地等）。
 */
import { GRID_ROWS, type DefenderId, type EnergyDrop, type GameState, type LevelDef, type MonsterId } from '../core/types';
import { DEFENDERS } from '../data/defenders';
import { MONSTERS } from '../data/monsters';
import { CELL_W, ENERGY_ICON, cellCenter, gridToScreen, laneY } from '../ui/layout';
import { currentPixelScale, drawBoard } from './board';
import { drawDefender } from './defenders';
import { Effects } from './effects';
import { drawEnergyStar, drawProjectile } from './items';
import { drawMonster } from './monsters';
import { fillRoundRect } from './shapes';

interface DefAnim {
  phase: number;
  recoil: number;
  flash: number;
  shake: number;
  prevHp: number;
  born: number;
}

interface MonAnim {
  phase: number;
  walk: number;
  flash: number;
  prevHp: number;
  last: { id: MonsterId; row: number; x: number; armorRatio: number };
}

interface Corpse {
  id: MonsterId;
  row: number;
  x: number;
  t: number;
  phase: number;
  walk: number;
}

/** 子弹相对行中心的高度偏移 */
const PROJECTILE_DY = -12;
const PROJECTILE_COLORS: Record<string, readonly string[]> = {
  corn: ['#ffd23f', '#fff3b0', '#f5a623'],
  ice: ['#8fd3ff', '#ffffff', '#bfe8ff'],
  sushi: ['#ff8a5c', '#fbf7ee', '#1f3a2a'],
};
const MONSTER_COLORS: Record<MonsterId, readonly string[]> = {
  grub: ['#7cc242', '#9be05a', '#4f8a2a'],
  potLid: ['#9a62d6', '#c29bf0', '#6d3fa0'],
  runner: ['#ff9a3c', '#ffc07a', '#b4561a'],
  glutton: ['#b8323f', '#f0a37e', '#7a1f2b'],
};
const DEFENDER_COLORS: Record<DefenderId, readonly string[]> = {
  toaster: ['#e2473c', '#c9d2da', '#f3c27a'],
  cornShooter: ['#ffd23f', '#4caf50'],
  iceCream: ['#9be3d0', '#ffb3cf', '#d99a4e'],
  pineapple: ['#f2b632', '#3fa34d'],
  chiliBomb: ['#e0262b', '#3e9a3a'],
  sushiGatling: ['#fbf7ee', '#ff8a5c', '#1f3a2a'],
};

/** 将能量掉落物换算为屏幕坐标 */
export function dropScreenPos(d: Pick<EnergyDrop, 'x' | 'y'>): { x: number; y: number } {
  return gridToScreen(d.x, d.y);
}

export class GameRenderer {
  readonly effects = new Effects();
  /** 渲染时钟（暂停时也继续，用于 UI 呼吸等） */
  time = 0;
  /** 世界时钟（暂停时停止） */
  worldTime = 0;
  private defs = new Map<number, DefAnim>();
  private mons = new Map<number, MonAnim>();
  private corpses: Corpse[] = [];
  private seed = 0;
  private readonly theme: LevelDef['theme'];
  /** 能量收集飞行动画抵达时回调（参数为能量值，用于计数器跳动） */
  onEnergyArrive: ((value: number) => void) | null = null;

  constructor(level: LevelDef) {
    this.theme = level.theme;
  }

  private nextPhase(): number {
    this.seed = (this.seed + 0.6180339887) % 1;
    return this.seed;
  }

  /**
   * 每帧在 sim.update 之后调用。
   * @param worldDt 世界推进时间（暂停时传 0，冻结动画）
   */
  update(state: Readonly<GameState>, dt: number, worldDt: number): void {
    this.time += dt;
    this.worldTime += worldDt;
    this.consumeEvents(state);
    this.syncDefenders(state, worldDt);
    this.syncMonsters(state, worldDt);
    for (const c of this.corpses) c.t += worldDt;
    this.corpses = this.corpses.filter((c) => c.t < 0.9);
    // 粒子在暂停时冻结，但能量飞行动画照常（收集是即时反馈）
    if (worldDt > 0) this.effects.update(worldDt);
    else this.updateFlyersOnly(dt);
  }

  private updateFlyersOnly(dt: number): void {
    const saved = this.effects.particles;
    this.effects.particles = [];
    const shake = this.effects.shake;
    this.effects.update(dt);
    this.effects.particles = saved;
    this.effects.shake = shake;
  }

  private consumeEvents(state: Readonly<GameState>): void {
    const fx = this.effects;
    for (const ev of state.events) {
      switch (ev.type) {
        case 'defenderPlaced': {
          const c = cellCenter(ev.row, ev.col);
          fx.puff(c.x, c.y + 36, '#f3e6cc', 10);
          break;
        }
        case 'defenderDied': {
          const c = cellCenter(ev.row, ev.col);
          fx.burst(c.x, c.y, 16, DEFENDER_COLORS[ev.defender], 220, 6, 500, 0.7);
          fx.puff(c.x, c.y + 30);
          this.defs.delete(ev.uid);
          break;
        }
        case 'defenderRemoved': {
          const c = cellCenter(ev.row, ev.col);
          fx.puff(c.x, c.y + 30, '#c9a27a', 10);
          this.defs.delete(ev.uid);
          break;
        }
        case 'shoot': {
          const a = this.defs.get(ev.defenderUid);
          if (a) a.recoil = 1;
          const p = gridToScreen(ev.x, 0);
          fx.add({ kind: 'flash', x: p.x + 30, y: laneY(ev.row) + PROJECTILE_DY, size: 10, maxLife: 0.08, color: '#fff6c0' });
          break;
        }
        case 'hit': {
          const m = this.mons.get(ev.monsterUid);
          if (m) m.flash = 1;
          const p = gridToScreen(ev.x, 0);
          fx.hit(p.x, laneY(ev.row) + PROJECTILE_DY, PROJECTILE_COLORS[ev.kind] ?? ['#ffffff']);
          break;
        }
        case 'armorBroken': {
          const p = gridToScreen(ev.x, 0);
          fx.shards(p.x, laneY(ev.row) - 30, '#b8c2cc', 10);
          fx.shards(p.x, laneY(ev.row) - 30, '#4a5560', 4);
          break;
        }
        case 'bite': {
          const a = this.defs.get(ev.defenderUid);
          if (a) a.shake = 0.35;
          const c = cellCenter(ev.row, ev.col);
          fx.burst(c.x + 24, c.y, 3, ['#f3e6cc', '#c9a27a'], 80, 3, 300, 0.4);
          break;
        }
        case 'monsterDied': {
          const m = this.mons.get(ev.uid);
          this.corpses.push({
            id: ev.monster,
            row: ev.row,
            x: ev.x,
            t: 0,
            phase: m?.phase ?? 0,
            walk: m?.walk ?? 0,
          });
          const p = gridToScreen(ev.x, 0);
          fx.burst(p.x, laneY(ev.row), 10, MONSTER_COLORS[ev.monster], 160, 5, 400, 0.6);
          if (ev.cause === 'explosion') fx.burst(p.x, laneY(ev.row), 8, ['#2a2a2a', '#5a5a5a'], 120, 6, 200, 0.7);
          this.mons.delete(ev.uid);
          break;
        }
        case 'explosion': {
          const c = cellCenter(ev.row, ev.col);
          fx.explosion(c.x, c.y, (ev.radius + 0.5) * CELL_W);
          break;
        }
        case 'energySpawned': {
          const p = dropScreenPos(ev);
          if (ev.source === 'defender') fx.burst(p.x, p.y, 6, ['#ffd23f', '#fff3a8'], 120, 4, 200, 0.4);
          break;
        }
        case 'energyCollected': {
          const p = dropScreenPos(ev);
          fx.fly({ x0: p.x, y0: p.y, x1: ENERGY_ICON.x, y1: ENERGY_ICON.y, dur: 0.6, onArrive: () => this.onEnergyArrive?.(ev.value) });
          fx.floatText(p.x, p.y - 30, `+${ev.value}`, '#fff3a8');
          break;
        }
        default:
          break;
      }
    }
  }

  private syncDefenders(state: Readonly<GameState>, dt: number): void {
    const alive = new Set<number>();
    for (const d of state.defenders) {
      alive.add(d.uid);
      let a = this.defs.get(d.uid);
      if (!a) {
        a = { phase: this.nextPhase(), recoil: 0, flash: 0, shake: 0, prevHp: d.hp, born: this.worldTime };
        this.defs.set(d.uid, a);
      }
      if (d.hp < a.prevHp - 0.01) a.flash = Math.max(a.flash, 0.6);
      a.prevHp = d.hp;
      a.recoil = Math.max(0, a.recoil - dt * 6);
      a.flash = Math.max(0, a.flash - dt * 6);
      a.shake = Math.max(0, a.shake - dt);
    }
    for (const uid of this.defs.keys()) if (!alive.has(uid)) this.defs.delete(uid);
  }

  private syncMonsters(state: Readonly<GameState>, dt: number): void {
    const alive = new Set<number>();
    for (const m of state.monsters) {
      alive.add(m.uid);
      const armorRatio = m.maxArmorHp > 0 ? m.armorHp / m.maxArmorHp : 0;
      let a = this.mons.get(m.uid);
      const total = m.hp + m.armorHp;
      if (!a) {
        a = { phase: this.nextPhase(), walk: this.nextPhase() * 3, flash: 0, prevHp: total, last: { id: m.id, row: m.row, x: m.x, armorRatio } };
        this.mons.set(m.uid, a);
      }
      if (total < a.prevHp - 0.01) a.flash = Math.max(a.flash, 1);
      a.prevHp = total;
      a.last = { id: m.id, row: m.row, x: m.x, armorRatio };
      const slowed = m.slowedUntil > state.time;
      if (!m.eating) a.walk += dt * (slowed ? 0.5 : 1) * (m.id === 'runner' ? 1.4 : 1);
      a.flash = Math.max(0, a.flash - dt * 8);
    }
    for (const uid of this.mons.keys()) if (!alive.has(uid)) this.mons.delete(uid);
  }

  /** 绘制场地 + 所有实体 + 粒子 */
  renderWorld(ctx: CanvasRenderingContext2D, state: Readonly<GameState>, ghost?: (row: number) => void): void {
    drawBoard(ctx, this.theme, currentPixelScale(ctx));
    const shake = this.effects.shakeOffset(this.time);
    ctx.save();
    ctx.translate(shake.x, shake.y);
    const t = this.worldTime;

    // 按行绘制，保证下方行遮挡上方行
    for (let row = 0; row < GRID_ROWS; row++) {
      ghost?.(row);
      for (const d of state.defenders) {
        if (d.row !== row) continue;
        const a = this.defs.get(d.uid);
        const def = DEFENDERS[d.id];
        let charge = 0;
        if (def.role === 'producer' && def.produceInterval) charge = 1 - Math.min(1, Math.max(0, d.timer) / def.produceInterval);
        if (def.role === 'bomb' && def.fuse) charge = 1 - Math.min(1, Math.max(0, d.timer) / def.fuse);
        const c = cellCenter(d.row, d.col);
        const pop = a ? Math.min(1, (this.worldTime - a.born) / 0.18) : 1;
        drawDefender(
          ctx,
          d.id,
          c.x,
          c.y,
          {
            t,
            phase: a?.phase ?? 0,
            recoil: a?.recoil ?? 0,
            charge,
            hpRatio: d.maxHp > 0 ? d.hp / d.maxHp : 1,
            shake: a?.shake ?? 0,
            tint: { white: a?.flash ?? 0, blue: 0 },
          },
          0.85 + 0.15 * pop,
        );
      }
      const ms = state.monsters.filter((m) => m.row === row).sort((p, q) => q.x - p.x);
      for (const m of ms) {
        const a = this.mons.get(m.uid);
        const p = gridToScreen(m.x, 0);
        const y = laneY(row);
        const slowed = m.slowedUntil > state.time;
        drawMonster(ctx, m.id, p.x, y, {
          t,
          walk: a?.walk ?? 0,
          phase: a?.phase ?? 0,
          eating: m.eating,
          armorRatio: m.maxArmorHp > 0 ? m.armorHp / m.maxArmorHp : 0,
          hpRatio: m.maxHp > 0 ? m.hp / m.maxHp : 1,
          tint: { white: a?.flash ?? 0, blue: slowed ? 1 : 0 },
        });
        if (MONSTERS[m.id].boss) this.drawBossBar(ctx, p.x, y - 110, m.hp / m.maxHp);
      }
      for (const c of this.corpses) {
        if (c.row !== row) continue;
        const p = gridToScreen(c.x, 0);
        drawMonster(ctx, c.id, p.x, laneY(row), { t, walk: c.walk, phase: c.phase, death: c.t / 0.9 });
      }
    }

    for (const pr of state.projectiles) {
      const p = gridToScreen(pr.x, 0);
      drawProjectile(ctx, pr.kind, p.x, laneY(pr.row) + PROJECTILE_DY, t);
    }

    this.effects.render(ctx);
    ctx.restore();

    // 能量星在最上层（不随震动），便于点击
    for (const d of state.energyDrops) {
      const p = dropScreenPos(d);
      const fading = d.ttl < 2 ? 0.4 + 0.6 * Math.abs(Math.sin(this.time * 8)) : 1;
      drawEnergyStar(ctx, p.x, p.y, this.time + d.uid, 1, fading);
    }
  }

  /** HUD 之上的层（能量飞行） */
  renderOverlay(ctx: CanvasRenderingContext2D): void {
    this.effects.renderFlyers(ctx, this.time);
  }

  private drawBossBar(ctx: CanvasRenderingContext2D, x: number, y: number, ratio: number): void {
    const w = 90;
    fillRoundRect(ctx, x - w / 2 - 3, y - 3, w + 6, 14, 6, '#2a1630');
    fillRoundRect(ctx, x - w / 2, y, Math.max(4, w * Math.max(0, ratio)), 8, 4, '#ff4a5a');
  }
}
