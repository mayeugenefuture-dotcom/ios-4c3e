# 美食守卫战（Food Guard War）

一款**原创**的横版车道塔防单机游戏：贪吃的怪物们从右侧涌向餐桌，玩家在 5×9 的格子上摆放各种“美食防御者”守住阵地。
所有名称、角色、美术均为原创。

- 技术栈：TypeScript + Vite + 原生 HTML5 Canvas 2D（无游戏引擎），Vitest 单元测试
- 平台：浏览器 / PWA（可离线、添加到主屏幕）；通过 Capacitor 6 打包 Android / iOS
- 单机运行，存档使用 `localStorage`，无后端、无数据库
- 横屏，逻辑分辨率 **1280×720**，运行时等比缩放（letterbox）并适配 devicePixelRatio

## 截图

| 标题 | 选关 |
| --- | --- |
| ![标题](docs/screenshots/01-title.png) | ![选关](docs/screenshots/02-level-select.png) |
| **战斗中** | **战斗中（后期）** |
| ![战斗](docs/screenshots/03-battle.png) | ![战斗](docs/screenshots/04-battle-later.png) |
| **暂停** | **失败结算** |
| ![暂停](docs/screenshots/06-paused.png) | ![结算](docs/screenshots/05-result-lose.png) |

截图由 `node scripts/screenshot.mjs` 自动生成（Playwright，844×390 @2x，需先 `npm run build` 并
`npm i --no-save playwright && npx playwright install chromium`）。

## 下载安装

- **在线玩 / iPhone**：<https://mayeugenefuture-dotcom.github.io/ios-4c3e/>
  iPhone 用 **Safari** 打开 → 点「分享」→「**添加到主屏幕**」→「添加」，从桌面图标启动，横屏游玩，首次加载后可离线。
- **安卓 APK**（无需登录即可下载）：[foodguard-v0.1.0-debug.apk](https://github.com/mayeugenefuture-dotcom/ios-4c3e/releases/download/v0.1.0-preview/foodguard-v0.1.0-debug.apk)
  （[Release v0.1.0-preview](https://github.com/mayeugenefuture-dotcom/ios-4c3e/releases/tag/v0.1.0-preview)），
  下载后允许「安装未知来源应用」即可安装。
- **iPhone 原生 App**：也可用 Xcode + Apple ID 连线安装或 TestFlight。
- 网页版由 `.github/workflows/pages.yml` 在 push 到 main 时自动部署到 GitHub Pages。

完整步骤见 [docs/install.md](docs/install.md)。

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
npm run cap:sync   # 构建 web 并同步到 android/ 与 ios/
npm run android    # cap:sync 后用 Android Studio 打开
npm run ios        # cap:sync 后用 Xcode 打开
npm run icons      # 重新生成图标/启动图
```

## 运行与测试

```bash
npm install
npm run dev                        # http://localhost:5173 ，局域网手机可用 Network 地址访问
npm run typecheck && npm test      # 类型检查 + 单元测试（tests/**/*.test.ts）
npm run build && npm run preview   # 生产构建 + 本地预览 dist/
```

开发服务器下按 `W` / `L` 可在战斗中直接胜利 / 失败（仅 DEV）。存档保存在浏览器 `localStorage`（key `foodguard.save.v1`），
清除站点数据即可重置进度。

## 打包

详细步骤、签名与常见问题见 [docs/mobile.md](docs/mobile.md)。

### Web / PWA

```bash
npm run build      # 输出 dist/
```

把 `dist/` 部署到任意 **HTTPS** 静态托管（`base: './'`，支持子路径）。`index.html` 已包含
`manifest.webmanifest`、apple-mobile-web-app 系列 meta、`viewport-fit=cover`，并在**生产构建、非 Capacitor 环境、
https 或 localhost** 下注册 `sw.js`（离线可玩）；开发服务器下不注册 Service Worker。

### Android（需要 JDK 17 + Android SDK）

```bash
npm run cap:sync
cd android && ./gradlew assembleDebug   # 产物：android/app/build/outputs/apk/debug/app-debug.apk
# 或 npm run android 用 Android Studio 打开后运行 / 生成签名包
```

### iOS（需要 macOS + Xcode 15+ + CocoaPods）

```bash
LANG=en_US.UTF-8 npm run cap:sync       # CocoaPods 需要 UTF-8 locale，否则 pod install 报编码错误
npm run ios                             # 用 Xcode 打开 ios/App/App.xcworkspace，选择 Team 签名后真机运行
# 不签名的模拟器构建（CI 检查用）：
cd ios/App && xcodebuild -workspace App.xcworkspace -scheme App -configuration Debug \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
```

签名证书、keystore 等密钥**不要提交到仓库**。

## 目录约定

```
src/
  core/      公共契约与基础设施（类型、场景管理、事件总线、随机数、视口换算、模拟器桩）
    types.ts      ★ 所有模块共享的核心类型契约（GameState / GameSim / 各种 Def）
    scene.ts      Scene 接口 + SceneManager（rAF 循环、指针事件→逻辑坐标）
    viewport.ts   letterbox 缩放与坐标换算（纯函数）
    events.ts     类型化事件总线 EventBus + 全局 appEvents
    rng.ts        可播种随机数（mulberry32）
    sim-stub.ts   GameSim 最小桩实现（仅测试对照用，游戏中使用 src/sim）
  data/      数值配置：defenders.ts / monsters.ts / levels.ts / config.ts
  sim/       游戏逻辑模拟（GameSim 真正实现，纯逻辑，可单测）
  render/    渲染（Canvas 绘制棋盘、角色、特效）
  ui/        场景与界面（标题、选关、战斗 HUD、结算等）
  save/      存档 / 关卡进度（localStorage）
  audio/     音效与音乐（Web Audio 程序化合成）
  app/       集成接线：wiring.ts 把 ui/progress、ui/audioHooks 接到 save、audio
  main.ts    入口：创建 SceneManager 并注册场景
tests/       单元测试（按模块分目录，如 tests/core/）
android/ ios/ capacitor.config.ts   Capacitor 原生壳
public/      manifest.webmanifest、sw.js、icons/
```

### 关键约定

- **坐标**：逻辑以“格”为单位。`row` 为整数行（0~4，自上而下），`x` 为浮点列坐标（0~9）。
  防御者在格 `(row, col)`，中心 `x = col + 0.5`；怪物从 `x ≈ 9.5` 进入向左走，`x < 0` 判负。
  屏幕像素布局由渲染层自行决定。
- **时间**：秒；速度：格/秒。
- **模拟器**：`src/sim` 需导出符合 `CreateGameSim` 签名的 `createGameSim(level, { seed })`，
  相同种子 + 相同操作序列结果一致。UI 通过 `src/ui/simFactory.ts` 引用它。
- **事件**：`GameState.events` 为本帧一次性事件（爆炸/命中/死亡等），每次 `update` 开始时重置；
  玩家操作产生的事件会在下一次 `update` 时并入，渲染与音效据此播放特效/声音。
- **场景**：实现 `Scene` 接口，`SceneManager.register(name, factory)` 后用 `goto(name, params)`
  或 `appEvents.emit('scene:change', { name, params })` 切换。指针坐标已转换为 1280×720 逻辑坐标。
- 契约（`src/core/types.ts`）只做向后兼容的扩展（新增可选字段），避免破坏并行开发。
