import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.foodguard.game',
  appName: '美食守卫战',
  webDir: 'dist',
  backgroundColor: '#1d1410',
  android: {
    // 游戏不需要混合内容 / 调试时可通过 chrome://inspect 调试 WebView
    allowMixedContent: false,
  },
  ios: {
    // 让 WebView 铺满整个屏幕（含刘海区域），页面内用 viewport-fit=cover + safe-area 处理
    contentInset: 'never',
    scrollEnabled: false,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: true,
      style: 'DARK',
      backgroundColor: '#00000000',
    },
  },
};

export default config;
