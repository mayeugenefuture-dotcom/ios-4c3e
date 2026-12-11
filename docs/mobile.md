# 移动端运行与打包（浏览器 / PWA / Android / iOS）

『美食守卫战』是纯前端 Canvas 游戏，`npm run build` 产出的 `dist/` 同时用于：

| 形态 | 说明 |
| --- | --- |
| 浏览器试玩 | 任意现代浏览器直接打开 |
| PWA | 手机浏览器“添加到主屏幕”，全屏横屏、可离线 |
| Android | Capacitor 6 原生壳（`android/`），Android Studio / Gradle 打包 APK |
| iOS | Capacitor 6 原生壳（`ios/`），Xcode 签名后真机运行 |

原生工程配置：`capacitor.config.ts`（appId `com.foodguard.game`，appName `美食守卫战`，webDir `dist`）。

## 0. 环境要求

| 用途 | 需要 |
| --- | --- |
| 所有 | Node.js 18+（Capacitor 6 兼容 Node 18；如升级到 Capacitor 7 需要 Node 20+） |
| Android | Android Studio（含 Android SDK 34、Platform-Tools），JDK 17（Android Studio 自带的 JBR 即可） |
| iOS | macOS + Xcode 15+，CocoaPods（`sudo gem install cocoapods` 或 `brew install cocoapods`） |

```bash
npm install
```

常用脚本（package.json）：

```bash
npm run cap:sync   # npm run build && cap sync：构建 web 并复制到 android/ 与 ios/，同步插件
npm run android    # cap:sync 后用 Android Studio 打开 android/
npm run ios        # cap:sync 后用 Xcode 打开 ios/App/App.xcworkspace
npm run icons      # 重新生成 PWA / Android / iOS 图标与启动图（scripts/gen-icons.mjs）
```

> 每次修改游戏代码后，都要先 `npm run cap:sync` 再在原生 IDE 里运行，否则原生壳里还是旧版本。
> `android/app/src/main/assets/public`、`ios/App/App/public` 是同步生成的产物，已被 git 忽略。

## 1. 浏览器试玩

```bash
npm run dev            # 开发服务器（已开启 host: true，局域网内手机可访问）
# 或
npm run build && npm run preview -- --host
```

终端会打印 `Network: http://192.168.x.x:5173/` 之类的地址，手机连同一 Wi-Fi 后用浏览器打开即可。
游戏为横屏 1280×720 等比缩放，竖屏时请旋转手机。

## 2. PWA（添加到主屏幕）

相关文件（都在 `public/`，构建时原样拷贝到 `dist/`）：

- `public/manifest.webmanifest`：`display: fullscreen`、`orientation: landscape`、主题色 `#e8572a`、背景色 `#1d1410`
- `public/icons/`：`icon-192.png`、`icon-512.png`、`icon-maskable-512.png`（Android 自适应遮罩）、`apple-touch-icon.png`（iOS）、`favicon-32.png`
- `public/sw.js`：极简 Service Worker（导航网络优先、静态资源缓存优先），离线可玩

`index.html` 需要在 `<head>` 中加入（集成阶段添加）：

```html
<link rel="manifest" href="./manifest.webmanifest" />
<link rel="icon" type="image/png" sizes="32x32" href="./icons/favicon-32.png" />
<link rel="apple-touch-icon" href="./icons/apple-touch-icon.png" />
<meta name="apple-mobile-web-app-title" content="美食守卫战" />
<meta name="application-name" content="美食守卫战" />
```

并把现有的 `<meta name="theme-color" content="#000000" />` 改为 `#1d1410`（或保留黑色亦可）。

Service Worker 注册（放在 `index.html` 的内联脚本或 `src/main.ts`；仅在 https / localhost 且非 Capacitor 原生壳中注册）：

```html
<script>
  if ('serviceWorker' in navigator && !window.Capacitor && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  }
</script>
```

部署：把 `dist/` 放到任意 **HTTPS** 静态托管（GitHub Pages、Netlify、Vercel、自有 Nginx 均可；`base: './'` 支持子路径）。

- **Android（Chrome / Edge）**：打开网址 → 菜单 → “添加到主屏幕 / 安装应用”。从主屏幕启动即为全屏横屏。
- **iOS（Safari）**：打开网址 → 分享按钮 → “添加到主屏幕”。iOS 不支持 manifest 的 `orientation` 锁定，请手动横屏；状态栏样式由 `apple-mobile-web-app-status-bar-style` 控制。
- 更新版本后修改 `public/sw.js` 中的 `CACHE` 名称（如 `food-guard-v2`），用户下次打开时即会清理旧缓存。

## 3. Android

原生配置要点（已完成）：

- `AndroidManifest.xml`：`MainActivity` 设置 `android:screenOrientation="sensorLandscape"`（横屏，可在左右横屏间翻转）、`resizeableActivity=false`
- `res/values/styles.xml`：启动主题与运行主题均 `windowFullscreen=true`，`windowLayoutInDisplayCutoutMode=shortEdges`（铺满刘海区域）
- `MainActivity.java`：沉浸式全屏（隐藏状态栏与导航栏，边缘滑动临时呼出）、游戏中屏幕常亮
- 图标：`mipmap-*/ic_launcher*.png`（含自适应图标前景，背景色 `#F27A35`），启动图 `drawable*/splash.png`

### 3.1 用 Android Studio 打开运行

```bash
npm run android        # = npm run build && npx cap sync && npx cap open android
```

首次打开会自动 Gradle Sync（需联网下载依赖）。连接开启了“USB 调试”的手机或启动模拟器，点击 ▶ Run。
WebView 调试：电脑 Chrome 打开 `chrome://inspect`。

如果 `cap open android` 找不到 Android Studio，可设置环境变量 `CAPACITOR_ANDROID_STUDIO_PATH`，或手动用 Android Studio 打开 `android/` 目录。

### 3.2 命令行生成 debug APK

```bash
npm run cap:sync
cd android
./gradlew assembleDebug        # Windows: gradlew.bat assembleDebug
# 产物：android/app/build/outputs/apk/debug/app-debug.apk
adb install -r app/build/outputs/apk/debug/app-debug.apk   # 安装到已连接的设备
```

若提示找不到 SDK：创建 `android/local.properties`（已 git 忽略），写入 `sdk.dir=/Users/<你>/Library/Android/sdk`，或设置 `ANDROID_HOME`。

### 3.3 发布版（release APK / AAB）

1. 生成签名密钥（妥善保管，不要提交到仓库）：
   `keytool -genkey -v -keystore foodguard.jks -alias foodguard -keyalg RSA -keysize 2048 -validity 10000`
2. Android Studio → Build → Generate Signed Bundle / APK，选择 AAB（上架 Google Play）或 APK（直接分发）。
3. 版本号在 `android/app/build.gradle` 的 `versionCode` / `versionName`。

## 4. iOS

原生配置要点（已完成，`ios/App/App/Info.plist`）：

- `UISupportedInterfaceOrientations`（iPhone 与 iPad）仅 `LandscapeLeft` / `LandscapeRight`
- `UIStatusBarHidden = YES` + `UIViewControllerBasedStatusBarAppearance = NO`：全程隐藏状态栏
- `UIRequiresFullScreen = YES`：iPad 上不参与分屏/侧拉，保证横屏锁定生效
- `capacitor.config.ts` 中 `ios.contentInset = 'never'`，WebView 铺满屏幕（页面用 `viewport-fit=cover`）
- 图标：`Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png`（1024×1024，无透明），启动图 `Splash.imageset`

### 4.1 用 Xcode 打开

```bash
npm run ios            # = npm run build && npx cap sync && npx cap open ios
```

> 一定要打开 `ios/App/App.xcworkspace`（不是 `.xcodeproj`），否则 CocoaPods 依赖不会被加载。
> `cap sync` 会自动执行 `pod install`；若失败可手动 `cd ios/App && pod install`（终端需 UTF-8：`export LANG=en_US.UTF-8`）。

### 4.2 签名

1. Xcode 左侧选中 **App** 工程 → TARGETS **App** → **Signing & Capabilities**。
2. 勾选 **Automatically manage signing**，Team 选择你的 Apple ID（Xcode → Settings → Accounts 中登录；免费 Apple ID 也可以真机调试，证书 7 天有效）。
3. Bundle Identifier 默认为 `com.foodguard.game`；若提示已被占用，改成唯一值（如 `com.<你的名字>.foodguard`）。

### 4.3 真机 / 模拟器运行

1. 用数据线连接 iPhone/iPad，首次需在设备上“信任此电脑”，并在 设置 → 隐私与安全性 中开启 **开发者模式**（iOS 16+）。
2. Xcode 顶部选择目标设备 → 点击 ▶ Run。
3. 免费账号首次安装后，需在设备 设置 → 通用 → VPN与设备管理 中信任开发者证书。
4. 无设备时可选择任意 iOS Simulator 运行。WebView 调试：Mac Safari → 开发 → 选择设备。

命令行编译校验（无需签名）：

```bash
cd ios/App
xcodebuild -workspace App.xcworkspace -scheme App -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
```

### 4.4 发布

Xcode → Product → Archive → Distribute App（App Store Connect / Ad Hoc / TestFlight），需要付费 Apple Developer 账号。
版本号在 TARGETS App → General → Identity（`MARKETING_VERSION` / `CURRENT_PROJECT_VERSION`）。

## 5. 图标与启动图

全部图标为原创几何图形（橙色底 + 金边盾牌 + 糖针甜甜圈），由 `scripts/gen-icons.mjs` 用纯 Node（zlib 编码 PNG，无第三方依赖）程序化生成。修改配色/造型后运行：

```bash
npm run icons
```

会同时覆盖 `public/icons/`、Android `mipmap-*` / `drawable*/splash.png`、iOS `AppIcon` / `Splash`（对应原生目录不存在时自动跳过）。

## 6. 常见问题

- **原生壳白屏**：确认已 `npm run build` 且 `npx cap sync`；`vite.config.ts` 的 `base` 必须为 `'./'`。
- **Android 仍显示状态栏**：确认运行的是新安装的包（旧包需卸载）；沉浸模式在 `MainActivity.onWindowFocusChanged` 中重新应用。
- **iOS 旋转为竖屏**：检查 Info.plist 两组 `UISupportedInterfaceOrientations` 只包含 Landscape；iPad 需 `UIRequiresFullScreen`。
- **可选插件**：已安装 `@capacitor/status-bar`、`@capacitor/screen-orientation`，游戏代码可在运行时调用 `ScreenOrientation.lock({ orientation: 'landscape' })` / `StatusBar.hide()` 作为双保险（非必需，原生配置已锁定）。
