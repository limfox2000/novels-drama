import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  // 相对路径：反向代理子路径（/novels-drama/）下也能命中 ./assets/*
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL('./index.html', import.meta.url)),
        drama: fileURLToPath(new URL('./drama.html', import.meta.url)),
      },
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    proxy: {
      // 本地 server.py（8769）；未启动时前端默认走 mock 数据
      '/api': { target: 'http://127.0.0.1:8769', changeOrigin: true },
      // 独立的原文分析后端（8770）；生产由 nginx /novels-drama-api/ 提供
      '/novels-drama-api': {
        target: 'http://127.0.0.1:8770',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/novels-drama-api/, ''),
      },
    },
  },
});
