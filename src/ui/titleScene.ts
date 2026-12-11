/**
 * 标题场景：游戏名、开始按钮、设置（音效/音乐开关）。
 */
import type { Scene } from '../core/scene';
import { DEFENDER_IDS, LOGICAL_HEIGHT, LOGICAL_WIDTH, MONSTER_IDS } from '../core/types';
import { drawDefender } from '../render/defenders';
import { drawMenuBackground } from '../render/menuBackground';
import { drawMonster } from '../render/monsters';
import { fillRoundRect, font, outlinedText } from '../render/shapes';
import { playMusic } from './audioHooks';
import { centeredRect } from './layout';
import { SCENE, goto } from './nav';
import { getProgress } from './progress';
import { Button, ButtonGroup, drawDim, drawPanel } from './widgets';

export class TitleScene implements Scene {
  private t = 0;
  private main = new ButtonGroup();
  private settings = new ButtonGroup();
  private showSettings = false;
  private sfxBtn!: Button;
  private musicBtn!: Button;

  enter(): void {
    playMusic('title');
    this.main.add({
      rect: centeredRect(LOGICAL_WIDTH / 2, 470, 320, 96),
      label: '开始游戏',
      fontSize: 42,
      onClick: () => goto(SCENE.levelSelect),
    });
    this.main.add({
      rect: centeredRect(LOGICAL_WIDTH / 2, 590, 240, 80),
      label: '设置',
      style: 'ghost',
      fontSize: 32,
      onClick: () => {
        this.showSettings = true;
        this.refreshToggles();
      },
    });

    this.sfxBtn = this.settings.add({
      rect: centeredRect(LOGICAL_WIDTH / 2, 320, 300, 84),
      fontSize: 32,
      onClick: () => {
        const s = getProgress().getSettings();
        getProgress().setSettings({ sfx: !s.sfx });
        this.refreshToggles();
      },
    });
    this.musicBtn = this.settings.add({
      rect: centeredRect(LOGICAL_WIDTH / 2, 420, 300, 84),
      fontSize: 32,
      onClick: () => {
        const s = getProgress().getSettings();
        getProgress().setSettings({ music: !s.music });
        this.refreshToggles();
        playMusic(s.music ? null : 'title');
      },
    });
    this.settings.add({
      rect: centeredRect(LOGICAL_WIDTH / 2, 530, 220, 80),
      label: '完成',
      style: 'secondary',
      fontSize: 32,
      onClick: () => {
        this.showSettings = false;
      },
    });
    this.refreshToggles();
  }

  private refreshToggles(): void {
    const s = getProgress().getSettings();
    this.sfxBtn.label = `音效：${s.sfx ? '开' : '关'}`;
    this.sfxBtn.style = s.sfx ? 'primary' : 'ghost';
    this.musicBtn.label = `音乐：${s.music ? '开' : '关'}`;
    this.musicBtn.style = s.music ? 'primary' : 'ghost';
  }

  update(dt: number): void {
    this.t += dt;
  }

  render(ctx: CanvasRenderingContext2D): void {
    const t = this.t;
    drawMenuBackground(ctx, t);

    // 地面桌沿
    fillRoundRect(ctx, -20, 640, LOGICAL_WIDTH + 40, 120, 20, '#a8693a', '#6e3f24', 4);

    // 左侧防御者列队
    DEFENDER_IDS.forEach((id, i) => {
      const x = 90 + (i % 3) * 110;
      const y = 300 + Math.floor(i / 3) * 170 + (i % 3) * 18;
      drawDefender(ctx, id, x, y, { t, phase: i * 0.37, recoil: 0, charge: (t * 0.3 + i * 0.2) % 1 }, 1.05);
    });
    // 右侧怪物缓缓靠近
    MONSTER_IDS.forEach((id, i) => {
      const x = 960 + (i % 2) * 150 + Math.sin(t * 0.6 + i) * 10;
      const y = 300 + Math.floor(i / 2) * 190 + (i % 2) * 30;
      drawMonster(ctx, id, x, y, { t, walk: t + i, phase: i * 0.3, armorRatio: 1, eating: false }, id === 'glutton' ? 0.75 : 1.05);
    });

    // 标题
    const bob = Math.sin(t * 2) * 6;
    ctx.save();
    ctx.translate(LOGICAL_WIDTH / 2, 170 + bob);
    ctx.rotate(Math.sin(t * 1.3) * 0.015);
    outlinedText(ctx, '美食守卫战', 0, 0, 120, '#fff6e0', '#7a2a0c', 16);
    ctx.restore();
    outlinedText(ctx, 'FOOD GUARD WAR', LOGICAL_WIDTH / 2, 270, 34, '#ffe9b8', '#7a2a0c', 7);

    this.main.render(ctx);

    ctx.font = font(18, 'normal');
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('原创车道塔防 · 守护你的餐桌', LOGICAL_WIDTH / 2, LOGICAL_HEIGHT - 34);

    if (this.showSettings) {
      drawDim(ctx, 0.55);
      drawPanel(ctx, centeredRect(LOGICAL_WIDTH / 2, 420, 460, 380), '设置');
      this.settings.render(ctx);
    }
  }

  private group(): ButtonGroup {
    return this.showSettings ? this.settings : this.main;
  }

  onPointerDown(x: number, y: number): void {
    this.group().down(x, y);
  }

  onPointerMove(x: number, y: number): void {
    this.group().move(x, y);
  }

  onPointerUp(x: number, y: number): void {
    this.group().up(x, y);
  }
}
