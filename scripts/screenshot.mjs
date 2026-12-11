#!/usr/bin/env node
/**
 * 自动截图：标题页 / 选关页 / 战斗中 / 暂停 / 失败结算。
 *
 * 用法：
 *   npm run build
 *   npm i --no-save playwright && npx playwright install chromium   # 仅首次，不写入 package.json
 *   node scripts/screenshot.mjs [baseUrl]
 *
 * 不传 baseUrl 时自动启动 `vite preview`（端口 4173）。输出到 docs/screenshots/*.png。
 * 视口：横屏手机 844x390，deviceScaleFactor 2。
 */
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'docs/screenshots');
const VIEWPORT = { width: 844, height: 390 };
const LW = 1280;
const LH = 720;

// ── 逻辑坐标（与 src/ui/layout.ts 保持一致） ──
const cardCenter = (i) => ({ x: 132 + i * 96 + 44, y: 60 });
const cellCenter = (row, col) => ({ x: 190 + col * 110 + 55, y: 128 + row * 114 + 57 });
const levelCenter = (i) => {
  const x0 = (LW - (5 * 150 + 4 * 36)) / 2;
  const y0 = (LH - (2 * 150 + 36)) / 2 + 30;
  return { x: x0 + (i % 5) * 186 + 75, y: y0 + Math.floor(i / 5) * 186 + 75 };
};
const PAUSE = { x: LW - 102 + 44, y: 14 + 44 };
const START_BTN = { x: LW / 2, y: 470 };
const EMPTY = { x: 80, y: 620 }; // 棋盘左侧空地：点击即取消选择
// 第 5 关卡片顺序：吐司机、玉米炮手、菠萝盾、辣椒炸弹、冰淇淋筒、寿司连发
const CARD = { toaster: 0, cornShooter: 1, pineapple: 2, chiliBomb: 3, iceCream: 4, sushiGatling: 5 };

const SAVE = {
  version: 1,
  unlockedLevel: 6,
  completedLevels: [1, 2, 3, 4, 5],
  bestStars: { 1: 3, 2: 3, 3: 2, 4: 3, 5: 2 },
  unlockedDefenders: ['toaster', 'cornShooter', 'iceCream', 'pineapple', 'chiliBomb', 'sushiGatling'],
  settings: { sfxVolume: 0, musicVolume: 0, muted: true },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function startPreview() {
  const proc = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('vite preview 启动超时')), 30000);
    proc.stdout.on('data', (d) => {
      if (String(d).includes('4173')) {
        clearTimeout(t);
        res();
      }
    });
    proc.on('exit', (code) => rej(new Error(`vite preview 退出：${code}`)));
  });
  return { url: 'http://localhost:4173/', stop: () => proc.kill() };
}

async function newGamePage(browser, url, save) {
  const ctx = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 2,
    isMobile: false, // 用鼠标事件驱动（hasTouch 下 Playwright 的 mouse 仍可用，但这里保持简单）
  });
  if (save) {
    await ctx.addInitScript((s) => localStorage.setItem('foodguard.save.v1', s), JSON.stringify(save));
  }
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error('[pageerror]', e.message));
  await page.goto(url);
  await page.waitForSelector('#game');
  await sleep(800);

  /** 逻辑坐标 → CSS 坐标（与 src/core/viewport.ts 的 letterbox 一致） */
  const box = await page.locator('#game').boundingBox();
  const scale = Math.min(box.width / LW, box.height / LH);
  const ox = box.x + (box.width - LW * scale) / 2;
  const oy = box.y + (box.height - LH * scale) / 2;
  const click = async ({ x, y }, wait = 60) => {
    await page.mouse.click(ox + x * scale, oy + y * scale);
    await sleep(wait);
  };
  const shot = async (name) => {
    const path = resolve(OUT, `${name}.png`);
    await page.screenshot({ path });
    console.log('saved', path);
  };
  return { page, ctx, click, shot };
}

/** 扫一遍棋盘收集掉落的能量（未选中工具时点格子无副作用） */
async function sweepEnergy(click) {
  for (let y = 150; y < 700; y += 80) {
    for (let x = 200; x < 1200; x += 80) await click({ x, y }, 0);
  }
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const preview = process.argv[2] ? null : await startPreview();
  const url = process.argv[2] ?? preview.url;
  const browser = await chromium.launch();
  try {
    // ── 页面 B：第 1 关不放任何防御者，等待失败结算（与 A 并行） ──
    const loseRun = (async () => {
      const g = await newGamePage(browser, url, null);
      await g.click(START_BTN, 900);
      await g.click(levelCenter(0), 1500);
      await sleep(95_000);
      await g.shot('05-result-lose');
      await g.ctx.close();
    })();

    // ── 页面 A：标题 → 选关 → 第 5 关战斗 → 暂停 ──
    const g = await newGamePage(browser, url, SAVE);
    await sleep(1200);
    await g.shot('01-title');
    await g.click(START_BTN, 1200);
    await g.shot('02-level-select');
    await g.click(levelCenter(4), 1500);

    // 只放 2 台吐司机，其余全是射手，避免便宜卡片抢走能量
    const plan = [
      ['toaster', 1, 0],
      ['cornShooter', 2, 1],
      ['toaster', 3, 0],
      ['cornShooter', 0, 1],
      ['cornShooter', 4, 1],
      ['cornShooter', 1, 1],
      ['cornShooter', 3, 1],
      ['sushiGatling', 2, 2],
      ['iceCream', 0, 2],
      ['sushiGatling', 4, 2],
      ['iceCream', 1, 2],
      ['sushiGatling', 3, 2],
    ];
    const t0 = Date.now();
    let n = 0;
    while (Date.now() - t0 < 72_000) {
      for (const [id, row, col] of plan) {
        await g.click(cardCenter(CARD[id]), 30);
        await g.click(cellCenter(row, col), 30);
        await g.click(EMPTY, 0);
      }
      await sweepEnergy(g.click);
      await sleep(600);
      if (Date.now() - t0 > 55_000 && n === 0) {
        await g.shot('03-battle');
        n++;
      }
    }
    await g.shot('04-battle-later');
    await g.click(PAUSE, 600);
    await g.shot('06-paused');
    await g.ctx.close();

    await loseRun;
  } finally {
    await browser.close();
    preview?.stop();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
