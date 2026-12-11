/**
 * 关卡选择：10 关按钮，未解锁置灰（锁），已通关显示勾选徽章。
 */
import type { Scene } from '../core/scene';
import { LOGICAL_WIDTH } from '../core/types';
import { LEVELS } from '../data/levels';
import { drawDefender } from '../render/defenders';
import { drawMenuBackground } from '../render/menuBackground';
import { fillCircle, fillRoundRect, font, outlinedText } from '../render/shapes';
import { playSfx } from './audioHooks';
import { levelButtonRect, type Rect } from './layout';
import { SCENE, goto, type BattleParams } from './nav';
import { getProgress } from './progress';
import { Button, ButtonGroup } from './widgets';

export class LevelSelectScene implements Scene {
  private t = 0;
  private group = new ButtonGroup();

  enter(): void {
    const prog = getProgress();
    const unlocked = prog.getUnlockedLevel();
    this.group.add({
      rect: { x: 24, y: 24, w: 150, h: 80 },
      label: '返回',
      style: 'ghost',
      fontSize: 32,
      onClick: () => goto(SCENE.title),
    });
    LEVELS.forEach((level, i) => {
      const locked = level.id > unlocked;
      const cleared = prog.isLevelCleared(level.id);
      const b = new Button({
        rect: levelButtonRect(i, LEVELS.length),
        style: cleared ? 'secondary' : 'primary',
        enabled: true,
        onClick: () => {
          if (locked) {
            playSfx('denied');
            return;
          }
          const params: BattleParams = { levelId: level.id };
          goto(SCENE.battle, params);
        },
        drawContent: (ctx, r) => this.drawLevelContent(ctx, r, level.id, level.name, locked, cleared),
      });
      if (locked) b.style = 'ghost';
      this.group.add(b);
    });
  }

  private drawLevelContent(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    id: number,
    name: string,
    locked: boolean,
    cleared: boolean,
  ): void {
    const cx = r.x + r.w / 2;
    if (locked) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      fillRoundRect(ctx, r.x, r.y, r.w, r.h, 22, '#6a6a6a');
      ctx.restore();
      // 锁
      ctx.strokeStyle = '#3a3a3a';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(cx, r.y + 62, 20, Math.PI, 0);
      ctx.stroke();
      fillRoundRect(ctx, cx - 30, r.y + 60, 60, 46, 10, '#c9c9c9', '#3a3a3a', 4);
      fillCircle(ctx, cx, r.y + 80, 6, '#3a3a3a');
      ctx.fillStyle = '#3a3a3a';
      ctx.fillRect(cx - 2.5, r.y + 82, 5, 14);
      return;
    }
    outlinedText(ctx, String(id), cx, r.y + 62, 64, '#fff8e8', cleared ? '#2f6a1c' : '#8a4a0c', 8);
    ctx.font = font(20);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = cleared ? '#1f4210' : '#5a2a05';
    ctx.fillText(name, cx, r.y + 120);
    if (cleared) {
      // 勾选徽章
      const bx = r.x + r.w - 12;
      const by = r.y + 12;
      fillCircle(ctx, bx, by, 22, '#ffd23f', '#8a4a0c', 4);
      ctx.strokeStyle = '#2f6a1c';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx - 10, by);
      ctx.lineTo(bx - 3, by + 8);
      ctx.lineTo(bx + 11, by - 8);
      ctx.stroke();
    }
  }

  update(dt: number): void {
    this.t += dt;
  }

  render(ctx: CanvasRenderingContext2D): void {
    drawMenuBackground(ctx, this.t);
    outlinedText(ctx, '选择关卡', LOGICAL_WIDTH / 2, 70, 60, '#fff6e0', '#7a2a0c', 10);
    this.group.render(ctx);
    // 角落装饰
    drawDefender(ctx, 'cornShooter', 1180, 640, { t: this.t, phase: 0.2 }, 0.9);
    drawDefender(ctx, 'toaster', 90, 640, { t: this.t, phase: 0.7, charge: (this.t * 0.25) % 1 }, 0.9);
  }

  onPointerDown(x: number, y: number): void {
    this.group.down(x, y);
  }

  onPointerMove(x: number, y: number): void {
    this.group.move(x, y);
  }

  onPointerUp(x: number, y: number): void {
    this.group.up(x, y);
  }
}
