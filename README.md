# 美食守卫战（Food Guard War）

一款**原创**的横版车道塔防单机游戏：贪吃的怪物们从右侧涌向餐桌，玩家在 5×9 的格子上摆放各种“美食防御者”守住阵地。
所有名称、角色、美术均为原创。

- 技术栈：TypeScript + Vite + 原生 HTML5 Canvas 2D（无游戏引擎），Vitest 单元测试
- 平台：浏览器；后续通过 Capacitor 打包 Android / iOS
- 单机运行，存档使用 `localStorage`，无后端、无数据库
- 横屏，逻辑分辨率 **1280×720**，运行时等比缩放（letterbox）并适配 devicePixelRatio

## 角色

| 防御者 | 说明 | 怪物 | 说明 |
| --- | --- | --- | --- |
| 吐司机 `toaster` | 产出能量 | 馋嘴虫 `grub` | 普通 |
| 玉米炮手 `cornShooter` | 直线射击 | 锅盖怪 `potLid` | 带护甲 |
| 冰淇淋筒 `iceCream` | 减速弹 | 饿疯跑者 `runner` | 快速 |
| 菠萝盾 `pineapple` | 高血量阻挡 | 暴食巨兽 `glutton` | Boss，一口秒杀 |
| 辣椒炸弹 `chiliBomb` | 一次性 3×3 爆炸 | | |
| 寿司连发 `sushiGatling` | 一次两发 | | |

## 命令

```bash
npm install        # 安装依赖（Node 18+）
npm run dev        # 本地开发服务器
npm run build      # 类型检查 + 生产构建，输出 dist/（base 为 './'，可直接给 Capacitor 使用）
npm run preview    # 预览构建产物
npm test           # 运行单元测试（vitest run）
npm run typecheck  # 仅类型检查（tsc --noEmit）
```

## 目录约定

```
src/
  core/      公共契约与基础设施（类型、场景管理、事件总线、随机数、视口换算、模拟器桩）
    types.ts      ★ 所有模块共享的核心类型契约（GameState / GameSim / 各种 Def）
    scene.ts      Scene 接口 + SceneManager（rAF 循环、指针事件→逻辑坐标）
    viewport.ts   letterbox 缩放与坐标换算（纯函数）
    events.ts     类型化事件总线 EventBus + 全局 appEvents
    rng.ts        可播种随机数（mulberry32）
    sim-stub.ts   GameSim 最小桩实现（UI 先行开发用）
  data/      数值配置：defenders.ts / monsters.ts / levels.ts / config.ts
  sim/       游戏逻辑模拟（GameSim 真正实现，纯逻辑，可单测）
  render/    渲染（Canvas 绘制棋盘、角色、特效）
  ui/        场景与界面（标题、选关、战斗 HUD、结算等）
  save/      存档 / 关卡进度（localStorage）
  audio/     音效与音乐
  main.ts    入口：创建 SceneManager 并注册场景
tests/       单元测试（按模块分目录，如 tests/core/）
```

### 关键约定

- **坐标**：逻辑以“格”为单位。`row` 为整数行（0~4，自上而下），`x` 为浮点列坐标（0~9）。
  防御者在格 `(row, col)`，中心 `x = col + 0.5`；怪物从 `x ≈ 9.5` 进入向左走，`x < 0` 判负。
  屏幕像素布局由渲染层自行决定。
- **时间**：秒；速度：格/秒。
- **模拟器**：`src/sim` 需导出符合 `CreateGameSim` 签名的 `createGameSim(level, { seed })`，
  相同种子 + 相同操作序列结果一致。在此之前 UI 可使用 `src/core/sim-stub.ts`。
- **事件**：`GameState.events` 为本帧一次性事件（爆炸/命中/死亡等），每次 `update` 开始时重置；
  玩家操作产生的事件会在下一次 `update` 时并入，渲染与音效据此播放特效/声音。
- **场景**：实现 `Scene` 接口，`SceneManager.register(name, factory)` 后用 `goto(name, params)`
  或 `appEvents.emit('scene:change', { name, params })` 切换。指针坐标已转换为 1280×720 逻辑坐标。
- 契约（`src/core/types.ts`）只做向后兼容的扩展（新增可选字段），避免破坏并行开发。
