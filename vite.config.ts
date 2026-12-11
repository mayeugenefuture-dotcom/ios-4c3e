import { defineConfig } from 'vite';

// base 使用相对路径，便于 Capacitor 以 file:// / 本地 WebView 方式加载 dist
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2020',
    assetsInlineLimit: 4096,
  },
  server: {
    host: true,
  },
});
