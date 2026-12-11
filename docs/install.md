# 安装指南：美食守卫战

- **网页版（iPhone / iPad / 任意手机或电脑浏览器）**：<https://mayeugenefuture-dotcom.github.io/ios-4c3e/>
- **安卓 APK 直链**：<https://github.com/mayeugenefuture-dotcom/ios-4c3e/releases/download/v0.1.0-preview/foodguard-v0.1.0-debug.apk>
- **Release 页**：<https://github.com/mayeugenefuture-dotcom/ios-4c3e/releases/tag/v0.1.0-preview>

> 仓库已公开，以上链接**无需登录 GitHub** 即可打开和下载。

## 安卓（APK）

1. 用手机浏览器打开上面的 Release 页面（无需登录），下载附件
   **foodguard-v0.1.0-debug.apk**
   （直链：<https://github.com/mayeugenefuture-dotcom/ios-4c3e/releases/download/v0.1.0-preview/foodguard-v0.1.0-debug.apk>）。
   也可以在电脑上下载后用数据线 / 微信 / 网盘传到手机。
2. 点开下载好的 APK。系统会提示“禁止安装未知来源应用”，点「设置」，
   为当前浏览器或文件管理器打开「**允许安装未知来源应用**」（不同品牌路径略有不同：
   设置 → 安全 / 隐私 / 应用管理 → 特殊权限 → 安装未知应用）。
3. 返回点击「安装」。Play Protect 若提示“未知开发者”，选「仍然安装」。
4. 桌面出现「美食守卫战」图标，横屏游玩。

说明：

- 这是 **debug 签名**的测试包，要求 Android 5.1（API 22）及以上；之后若发布正式签名版本，需要先卸载 debug 版再安装。
- 存档保存在应用本地，卸载会清空进度。
- 自行构建：`npm ci && npm run build && npx cap sync android && cd android && ./gradlew assembleDebug`
  （需要 JDK 17 + Android SDK，设置 `ANDROID_HOME`），产物在 `android/app/build/outputs/apk/debug/app-debug.apk`。

## iPhone / iPad

iOS 不能安装 APK，可以选择下面任一方式。

### 方式一：网页版（PWA，添加到主屏幕）——最简单，推荐

网址：**<https://mayeugenefuture-dotcom.github.io/ios-4c3e/>**

1. 在 iPhone 上用 **Safari** 打开上面的网址（必须是 Safari，其他浏览器无法“添加到主屏幕”为全屏应用）。
2. 点底部工具栏中间的「**分享**」按钮（方框加向上箭头）。
3. 在弹出菜单里下滑，选「**添加到主屏幕**」，名称保持「美食守卫战」，点右上角「**添加**」。
4. 回到桌面，点「美食守卫战」图标启动：全屏运行，**把手机横过来玩**（建议关闭“竖排方向锁定”）。
5. 首次打开后游戏会被缓存（Service Worker），之后**没网也能玩**；存档保存在本机。

说明：

- 网页版由 GitHub Actions（`.github/workflows/pages.yml`）在每次 push 到 main 时自动构建并部署到 GitHub Pages，
  也可在 Actions 页面手动触发（workflow_dispatch）。
- 删除主屏幕图标或在「设置 → Safari → 高级 → 网站数据」中清除该站点数据会清空存档。
- 更新：网页版发布新版本后，从主屏幕打开一次即会在后台更新，下次启动生效。
- PWA 需要 **HTTPS** 才能注册 Service Worker；自己部署时把 `npm run build` 的 `dist/` 放到任意 HTTPS 静态托管即可（`base` 为 `./`，子路径可用）。

### 方式二：Xcode 连线安装（原生 App，免费 Apple ID 即可）

1. 需要一台 Mac，安装 Xcode 15+ 与 CocoaPods。
2. `npm ci && LANG=en_US.UTF-8 npm run cap:sync && npm run ios`，用 Xcode 打开 `ios/App/App.xcworkspace`。
3. 在 Xcode → Settings → Accounts 登录 Apple ID；在 App target → Signing & Capabilities 选择你的 Team，
   如提示 Bundle ID 冲突，把 `com.foodguard.game` 改成唯一值。
4. 用数据线连接 iPhone，选择该设备并点击运行。首次需在 iPhone 上
   「设置 → 通用 → VPN 与设备管理」信任开发者证书，并开启「开发者模式」（iOS 16+）。
5. **免费账号签名的 App 7 天后过期**，需要重新用 Xcode 安装一次；存档不会丢失（覆盖安装）。

### 方式三：TestFlight（付费开发者账号）

加入 Apple Developer Program（99 美元/年）后，可在 Xcode 中 Product → Archive 上传到 App Store Connect，
通过 TestFlight 邀请测试者（每个构建有效 90 天，最多 10000 名外部测试者），之后也可以正式上架 App Store。

## 截图

见 [docs/screenshots](screenshots/)（由 `node scripts/screenshot.mjs` 自动生成）。
