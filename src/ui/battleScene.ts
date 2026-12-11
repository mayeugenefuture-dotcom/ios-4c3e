/**
 * 战斗场景：卡片栏、铲子、暂停、波次进度、放置/收集交互、暂停菜单与结算弹窗。
 */
import { appEvents } from '../core/events';
import type { Scene } from '../core/scene';
import {
  GRID_COLS,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  type DefenderId,
  type EffectEvent,
  type GameSim,
  type GameState,
  type LevelDef,
} from '../core/types';
import { DEFENDERS } from '../data/defenders';
import { LEVELS, getLevel } from '../data/levels';
import { drawDefender } from '../render/defenders';
import { GameRenderer, dropScreenPos } from '../render/gameRenderer';
import { fillRoundRect, font, outlinedText } from '../render/shapes';
import { playEffectEvents, playMusic, playSfx, type SfxName } from './audioHooks';
import { availableCards, cardView, nextLevelId, waveBannerText, waveFlagPositions } from './battleLogic';
import {
  drawCard,
  drawEnergyBox,
  drawPauseButton,
  drawShovelButton,
  drawShovelIcon,
  drawTray,
  drawWaveBar,
} from './battleHud';
import {
  CELL_H,
  CELL_W,
  ENERGY_PICK_RADIUS,
  PAUSE_RECT,
  cardRect,
  cellAt,
  cellCenter,
  centeredRect,
  hitIndex,
  inflate,
  pickNearest,
  pointInRect,
  shovelRect,
  type Cell,
} from './layout';
import { SCENE, goto, type BattleParams } from './nav';
import { getProgress } from './progress';
import { createGameSim } from './simFactory';
import { ButtonGroup, drawDim, drawPanel } from './widgets';

type Mode = 'playing' | 'paused' | 'won' | 'lost';
type Tool = DefenderId | 'shovel';

interface Banner {
  text: string;
  color: string;
  t: number;
  dur: number;
}

const EVENT_SFX: Partial<Record<EffectEvent['type'], SfxName>> = {
  shoot: 'shoot',
  hit: 'hit',
  armorBroken: 'armorBreak',
  bite: 'bite',
  monsterDied: 'monsterDie',
  defenderDied: 'defenderDie',
  explosion: 'explosion',
};

export class BattleScene implements Scene {
  private level!: LevelDef;
  private sim!: GameSim;
  private renderer!: GameRenderer;
  private mode: Mode = 'playing';
  private t = 0;

  private tool: Tool | null = null;
  /** 当前指针位置 */
  private pointer: { x: number; y: number } | null = null;
  /** 指针是否按下 */
  private pressed = false;
  /** 本次按下的来源 */
  private pressOrigin: 'card' | 'shovel' | 'board' | null = null;
  /** 是否检测到鼠标（悬停预览只对鼠标显示） */
  private mouseHover = false;
  private pauseBtnPressed = false;

  private banners: Banner[] = [];
  private deniedCard = new Map<DefenderId, number>();
  private energyBump = 0;
  /** 已收集但尚未飞到计数器的能量（显示时先扣掉，抵达后再加上） */
  private inflightEnergy = 0;
  private flags: number[] = [];

  private popup = new ButtonGroup();
  private resultShownAt = 0;
  private unsubs: Array<() => void> = [];
  /** 本关可用且存档里已解锁的防御者 */
  private cardList: DefenderId[] = [];

  enter(params?: unknown): void {
    const p = params as Partial<BattleParams> | undefined;
    this.level = getLevel(p?.levelId ?? 1) ?? LEVELS[0]!;
    this.sim = createGameSim(this.level, { seed: (Date.now() ^ (this.level.id * 7919)) >>> 0 });
    this.renderer = new GameRenderer(this.level);
    this.renderer.onEnergyArrive = (v) => {
      this.inflightEnergy = Math.max(0, this.inflightEnergy - v);
      this.energyBump = 1;
    };
    this.flags = waveFlagPositions(this.level);
    this.cardList = availableCards(this.level, getProgress().getUnlockedDefenders?.());
    this.banners.push({ text: `第 ${this.level.id} 关 · ${this.level.name}`, color: '#fff8e8', t: 0, dur: 2.6 });
    playMusic('battle');

    // 页面失焦 / 切后台时自动暂停
    this.unsubs.push(
      appEvents.on('app:visibility', ({ visible }) => {
        if (!visible) this.pause();
      }),
    );
    if (typeof window !== 'undefined') {
      const onBlur = (): void => this.pause();
      const onKey = (e: KeyboardEvent): void => this.onKey(e);
      window.addEventListener('blur', onBlur);
      window.addEventListener('keydown', onKey);
      this.unsubs.push(() => window.removeEventListener('blur', onBlur));
      this.unsubs.push(() => window.removeEventListener('keydown', onKey));
    }
  }

  exit(): void {
    for (const u of this.unsubs.splice(0)) u();
    this.renderer.onEnergyArrive = null;
  }

  // ───────────── 状态切换 ─────────────

  private pause(): void {
    if (this.mode !== 'playing') return;
    this.sim.pause();
    this.mode = 'paused';
    this.tool = null;
    this.pressed = false;
    this.pressOrigin = null;
    this.buildPauseMenu();
  }

  private resume(): void {
    if (this.mode !== 'paused') return;
    this.sim.resume();
    this.mode = 'playing';
    this.popup.clear();
  }

  private restart(): void {
    const params: BattleParams = { levelId: this.level.id };
    goto(SCENE.battle, params);
  }

  private buildPauseMenu(): void {
    this.popup.clear();
    const cx = LOGICAL_WIDTH / 2;
    this.popup.add({ rect: centeredRect(cx, 300, 300, 84), label: '继续游戏', fontSize: 34, onClick: () => this.resume() });
    this.popup.add({
      rect: centeredRect(cx, 405, 300, 84),
      label: '重新开始',
      style: 'secondary',
      fontSize: 34,
      onClick: () => this.restart(),
    });
    this.popup.add({
      rect: centeredRect(cx, 510, 300, 84),
      label: '退出关卡',
      style: 'danger',
      fontSize: 34,
      onClick: () => goto(SCENE.levelSelect),
    });
  }

  private finish(won: boolean): void {
    if (this.mode === 'won' || this.mode === 'lost') return;
    this.mode = won ? 'won' : 'lost';
    this.resultShownAt = this.t;
    this.banners = [];
    this.tool = null;
    this.pressed = false;
    if (won) getProgress().markLevelCleared(this.level.id);
    playSfx(won ? 'win' : 'lose');
    playMusic(won ? 'win' : 'lose');
    this.popup.clear();
    const cx = LOGICAL_WIDTH / 2;
    const next = nextLevelId(LEVELS, this.level.id);
    if (won) {
      if (next !== null) {
        this.popup.add({
          rect: centeredRect(cx + 130, 560, 240, 84),
          label: '下一关',
          fontSize: 34,
          onClick: () => goto(SCENE.battle, { levelId: next } satisfies BattleParams),
        });
      }
      this.popup.add({
        rect: centeredRect(next !== null ? cx - 130 : cx, 560, 240, 84),
        label: '选择关卡',
        style: 'ghost',
        fontSize: 34,
        onClick: () => goto(SCENE.levelSelect),
      });
    } else {
      this.popup.add({ rect: centeredRect(cx + 130, 540, 240, 84), label: '再试一次', fontSize: 34, onClick: () => this.restart() });
      this.popup.add({
        rect: centeredRect(cx - 130, 540, 240, 84),
        label: '选择关卡',
        style: 'ghost',
        fontSize: 34,
        onClick: () => goto(SCENE.levelSelect),
      });
    }
  }

  private onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      if (this.mode === 'playing') this.pause();
      else if (this.mode === 'paused') this.resume();
      return;
    }
    // 开发调试：W 直接胜利、L 直接失败（仅开发服务器）
    if (import.meta.env.DEV && this.mode === 'playing') {
      if (e.key === 'w' || e.key === 'W') this.finish(true);
      if (e.key === 'l' || e.key === 'L') this.finish(false);
    }
  }

  // ───────────── 帧更新 ─────────────

  update(dt: number): void {
    this.t += dt;
    const playing = this.mode === 'playing';
    this.sim.update(playing ? dt : 0);
    const state = this.sim.getState();
    this.renderer.update(state, dt, playing ? dt : 0);
    this.handleEvents(state);

    if (this.mode === 'playing' || this.mode === 'paused') {
      if (state.status === 'won') this.finish(true);
      else if (state.status === 'lost') this.finish(false);
    }

    for (const b of this.banners) b.t += playing ? dt : 0;
    this.banners = this.banners.filter((b) => b.t < b.dur);
    for (const [k, v] of this.deniedCard) {
      if (v - dt * 2.5 <= 0) this.deniedCard.delete(k);
      else this.deniedCard.set(k, v - dt * 2.5);
    }
    this.energyBump = Math.max(0, this.energyBump - dt * 4);

    // 选中的卡片变得不可用时自动取消
    if (this.tool && this.tool !== 'shovel' && cardView(state, this.level, this.tool).status !== 'ready') this.tool = null;
  }

  private handleEvents(state: Readonly<GameState>): void {
    const handled = playEffectEvents(state.events);
    for (const ev of state.events) {
      const sfx = handled ? undefined : EVENT_SFX[ev.type];
      if (sfx) playSfx(sfx);
      if (ev.type === 'energyCollected') this.inflightEnergy += ev.value;
      if (ev.type === 'waveStarted') {
        const text = waveBannerText(ev.flag, ev.final);
        if (text) {
          this.banners.push({ text, color: '#ff4a3a', t: 0, dur: 3 });
          if (!handled) playSfx('bigWave');
        }
      }
    }
  }

  // ───────────── 输入 ─────────────

  private cards(): DefenderId[] {
    return this.cardList;
  }

  private cardRects() {
    return this.cards().map((_, i) => inflate(cardRect(i), 3));
  }

  onPointerDown(x: number, y: number): void {
    this.pointer = { x, y };
    this.pressed = true;
    this.pressOrigin = null;
    if (this.mode !== 'playing') {
      if (this.mode === 'paused' || this.t - this.resultShownAt > 0.6) this.popup.down(x, y);
      return;
    }
    if (pointInRect(x, y, inflate(PAUSE_RECT, 6))) {
      this.pauseBtnPressed = true;
      return;
    }
    const state = this.sim.getState();

    // 1. 能量收集（优先，避免被格子吞掉）
    const drops = state.energyDrops;
    const idx = pickNearest(x, y, drops.map(dropScreenPos), ENERGY_PICK_RADIUS);
    if (idx >= 0) {
      const got = this.sim.collectEnergy(drops[idx]!.uid);
      if (got > 0) playSfx('collect');
      this.pressed = false;
      return;
    }

    // 2. 卡片
    const ci = hitIndex(x, y, this.cardRects());
    if (ci >= 0) {
      const id = this.cards()[ci]!;
      const view = cardView(state, this.level, id);
      if (view.status === 'ready') {
        this.tool = this.tool === id ? null : id;
        this.pressOrigin = 'card';
        playSfx('select');
      } else {
        this.deniedCard.set(id, 1);
        this.tool = null;
        playSfx('denied');
      }
      return;
    }

    // 3. 铲子
    if (pointInRect(x, y, inflate(shovelRect(this.cards().length), 3))) {
      this.tool = this.tool === 'shovel' ? null : 'shovel';
      this.pressOrigin = 'shovel';
      playSfx('select');
      return;
    }

    // 4. 棋盘
    if (cellAt(x, y) && this.tool) {
      this.pressOrigin = 'board';
      return;
    }

    // 5. 其他区域：取消选择
    this.tool = null;
  }

  onPointerMove(x: number, y: number): void {
    if (!this.pressed) this.mouseHover = true;
    this.pointer = { x, y };
    if (this.mode !== 'playing') {
      this.popup.move(x, y);
    }
  }

  onPointerUp(x: number, y: number): void {
    this.pointer = { x, y };
    const wasPressed = this.pressed;
    this.pressed = false;
    const origin = this.pressOrigin;
    this.pressOrigin = null;
    if (this.mode !== 'playing') {
      this.popup.up(x, y);
      return;
    }
    if (this.pauseBtnPressed) {
      this.pauseBtnPressed = false;
      if (pointInRect(x, y, inflate(PAUSE_RECT, 6))) {
        playSfx('click');
        this.pause();
      }
      return;
    }
    if (!wasPressed || !this.tool) return;
    const cell = cellAt(x, y);
    // 从卡片拖到格子，或点格子放置
    if ((origin === 'board' || origin === 'card' || origin === 'shovel') && cell) this.applyTool(cell, origin === 'board');
  }

  /** 对格子使用当前工具；explicit=true 表示直接点击格子（失败时给出提示音） */
  private applyTool(cell: Cell, explicit: boolean): void {
    const tool = this.tool;
    if (!tool) return;
    if (tool === 'shovel') {
      if (this.sim.removeDefender(cell.row, cell.col)) {
        playSfx('shovel');
        this.tool = null;
      } else if (explicit) {
        playSfx('denied');
      }
      return;
    }
    if (this.sim.place(tool, cell.row, cell.col)) {
      playSfx('place');
      this.tool = null;
    } else if (explicit) {
      playSfx('denied');
    }
  }

  // ───────────── 绘制 ─────────────

  /** 是否显示指针处的放置预览 */
  private previewCell(): Cell | null {
    if (!this.tool || !this.pointer || this.mode !== 'playing') return null;
    if (!this.pressed && !this.mouseHover) return null;
    return cellAt(this.pointer.x, this.pointer.y);
  }

  private drawPlacementLayer(ctx: CanvasRenderingContext2D, row: number, state: Readonly<GameState>): void {
    const tool = this.tool;
    if (!tool || this.mode !== 'playing') return;
    const preview = this.previewCell();
    if (tool === 'shovel') {
      if (preview && preview.row === row) {
        const has = state.defenders.some((d) => d.row === preview.row && d.col === preview.col);
        const c = cellCenter(preview.row, preview.col);
        ctx.save();
        ctx.globalAlpha = 0.35;
        fillRoundRect(ctx, c.x - CELL_W / 2 + 4, c.y - CELL_H / 2 + 4, CELL_W - 8, CELL_H - 8, 12, has ? '#ff5a4a' : '#ffffff');
        ctx.restore();
      }
      return;
    }
    // 可放置格子的淡高亮
    ctx.save();
    for (let col = 0; col < GRID_COLS; col++) {
      if (!this.sim.canPlace(tool, row, col)) continue;
      const c = cellCenter(row, col);
      ctx.globalAlpha = 0.16 + 0.06 * Math.sin(this.t * 4);
      fillRoundRect(ctx, c.x - CELL_W / 2 + 5, c.y - CELL_H / 2 + 5, CELL_W - 10, CELL_H - 10, 12, '#ffffff');
    }
    ctx.restore();
    if (preview && preview.row === row) {
      const ok = this.sim.canPlace(tool, preview.row, preview.col);
      const c = cellCenter(preview.row, preview.col);
      ctx.save();
      ctx.globalAlpha = 0.45;
      fillRoundRect(ctx, c.x - CELL_W / 2 + 3, c.y - CELL_H / 2 + 3, CELL_W - 6, CELL_H - 6, 12, ok ? '#7dff6a' : '#ff4a3a');
      if (ok) {
        ctx.globalAlpha = 0.55;
        drawDefender(ctx, tool, c.x, c.y, { t: this.t, shadow: false });
      }
      ctx.restore();
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    const state = this.sim.getState();
    this.renderer.renderWorld(ctx, state, (row) => this.drawPlacementLayer(ctx, row, state));
    this.renderHud(ctx, state);

    // 拖拽中的卡片跟随手指（还没进入棋盘时）
    if (this.pressed && this.pressOrigin === 'card' && this.tool && this.tool !== 'shovel' && this.pointer && !cellAt(this.pointer.x, this.pointer.y)) {
      const moved = this.pointer.y > 120;
      if (moved) {
        ctx.save();
        ctx.globalAlpha = 0.8;
        drawDefender(ctx, this.tool, this.pointer.x, this.pointer.y - 20, { t: this.t, shadow: false }, 0.8);
        ctx.restore();
      }
    }
    // 铲子跟随指针
    if (this.tool === 'shovel' && this.pointer && (this.pressed || this.mouseHover) && cellAt(this.pointer.x, this.pointer.y)) {
      drawShovelIcon(ctx, this.pointer.x + 16, this.pointer.y - 26, 1.1, -0.5 + Math.sin(this.t * 8) * 0.08);
    }

    this.renderer.renderOverlay(ctx);
    this.renderBanners(ctx);

    if (this.mode === 'paused') this.renderPause(ctx);
    else if (this.mode === 'won' || this.mode === 'lost') this.renderResult(ctx);
  }

  private renderHud(ctx: CanvasRenderingContext2D, state: Readonly<GameState>): void {
    const n = this.cards().length;
    const sr = shovelRect(n);
    drawTray(ctx, sr.x + sr.w + 8 - 4);
    drawEnergyBox(ctx, Math.max(0, state.energy - this.inflightEnergy), this.renderer.time, this.energyBump);
    this.cards().forEach((id, i) => {
      drawCard(ctx, cardRect(i), cardView(state, this.level, id), this.tool === id, this.t, this.deniedCard.get(id) ?? 0);
    });
    drawShovelButton(ctx, sr, this.tool === 'shovel');
    drawPauseButton(ctx, this.pauseBtnPressed);
    const waveNo = Math.max(0, state.waveIndex + 1);
    const waveText = state.waveIndex < 0 ? '怪物即将到来…' : `第 ${waveNo} / ${state.totalWaves} 波`;
    drawWaveBar(ctx, state.progress, this.flags, waveText, `第 ${this.level.id} 关 ${this.level.name}`, this.t);
    // 选中卡片的提示
    if (this.tool) {
      const tip = this.tool === 'shovel' ? '点击防御者将其铲除' : `点击格子放置「${DEFENDERS[this.tool].name}」`;
      outlinedText(ctx, tip, LOGICAL_WIDTH / 2 + 120, LOGICAL_HEIGHT - 6 - 12, 22, '#fff8e8', '#4a2a14', 5);
    }
  }

  private renderBanners(ctx: CanvasRenderingContext2D): void {
    for (const b of this.banners) {
      const k = b.t / b.dur;
      const appear = Math.min(1, b.t / 0.25);
      const fade = k > 0.8 ? (1 - k) / 0.2 : 1;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2);
      const s = 0.6 + 0.4 * (1 - (1 - appear) ** 3) + (b.color !== '#fff8e8' ? Math.sin(b.t * 10) * 0.03 : 0);
      ctx.scale(s, s);
      ctx.fillStyle = 'rgba(30,10,5,0.45)';
      ctx.fillRect(-LOGICAL_WIDTH, -50, LOGICAL_WIDTH * 2, 100);
      outlinedText(ctx, b.text, 0, 0, 60, b.color, '#3a0a05', 10);
      ctx.restore();
    }
  }

  private renderPause(ctx: CanvasRenderingContext2D): void {
    drawDim(ctx, 0.55);
    drawPanel(ctx, centeredRect(LOGICAL_WIDTH / 2, 400, 460, 420), '暂停');
    this.popup.render(ctx);
  }

  private renderResult(ctx: CanvasRenderingContext2D): void {
    const won = this.mode === 'won';
    const k = Math.min(1, (this.t - this.resultShownAt) / 0.35);
    drawDim(ctx, 0.55 * k);
    ctx.save();
    const s = 0.7 + 0.3 * (1 - (1 - k) ** 3);
    ctx.translate(LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2);
    ctx.scale(s, s);
    ctx.translate(-LOGICAL_WIDTH / 2, -LOGICAL_HEIGHT / 2);
    ctx.globalAlpha = k;
    const cx = LOGICAL_WIDTH / 2;
    if (won) {
      drawPanel(ctx, centeredRect(cx, 380, 620, 440), '胜利！');
      const next = nextLevelId(LEVELS, this.level.id);
      const reward = this.level.rewardDefender;
      if (reward) {
        ctx.save();
        ctx.globalAlpha *= 0.5 + 0.2 * Math.sin(this.t * 3);
        fillRoundRect(ctx, cx - 80, 220, 160, 160, 80, '#ffe7a0');
        ctx.restore();
        drawDefender(ctx, reward, cx, 290, { t: this.t, phase: 0 }, 1.3);
        outlinedText(ctx, `解锁新防御者：${DEFENDERS[reward].name}`, cx, 412, 30, '#ffd25a', '#7a2a0c', 6);
        ctx.font = font(20, 'normal');
        ctx.textAlign = 'center';
        ctx.fillStyle = '#6e3f24';
        ctx.fillText(DEFENDERS[reward].description, cx, 456);
      } else {
        outlinedText(ctx, `第 ${this.level.id} 关「${this.level.name}」通关！`, cx, 290, 36, '#fff8e8', '#7a2a0c', 7);
        ctx.font = font(24, 'normal');
        ctx.textAlign = 'center';
        ctx.fillStyle = '#6e3f24';
        ctx.fillText(next !== null ? `第 ${next} 关已解锁` : '恭喜守住了所有的美食盛宴！', cx, 370);
      }
    } else {
      drawPanel(ctx, centeredRect(cx, 380, 560, 380), '失败');
      outlinedText(ctx, '怪物吃掉了你的蛋糕！', cx, 320, 40, '#fff8e8', '#7a1a14', 7);
      ctx.font = font(22, 'normal');
      ctx.textAlign = 'center';
      ctx.fillStyle = '#6e3f24';
      ctx.fillText('调整阵容，再来一次吧', cx, 390);
    }
    this.popup.render(ctx);
    ctx.restore();
  }
}
