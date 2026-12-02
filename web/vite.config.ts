import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  root: 'src',
  build: { outDir: '../dist', emptyOutDir: true },
  // The shared board code is used as TypeScript source, so the app needs no build of it.
  resolve: {
    alias: [{ find: /^@paperclip\/core\/(.+)$/, replacement: `${fileURLToPath(new URL('../core/src', import.meta.url))}/$1.ts` }],
  },
  server: {
    port: 5173,
    strictPort: true,
    // The API runs on its own port in development (npm run dev starts both). /.well-known
    // holds the addresses AI apps read to sign in over MCP (lot 3).
    proxy: { '/api': { target: 'http://localhost:8787' }, '/.well-known': { target: 'http://localhost:8787' } },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.ico', 'logo.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'paperclip',
        short_name: 'paperclip',
        description: 'Collect the material for a piece of writing, sort it by topic, and share it.',
        theme_color: '#f7f7f5',
        background_color: '#f7f7f5',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The app shell works offline; the sync layer keeps its own copy of each board.
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/\.well-known\//],
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
      },
    }),
  ],
});
