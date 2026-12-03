import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  root: 'src',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rollupOptions: {
      // The app, and the reader of published pieces (lot 9): the API's pages name the
      // reader's files, so they keep stable names (/reader/reader.js and reader.css).
      input: {
        main: fileURLToPath(new URL('./src/index.html', import.meta.url)),
        reader: fileURLToPath(new URL('./src/reader/main.ts', import.meta.url)),
      },
      output: {
        entryFileNames: (chunk) => (chunk.name === 'reader' ? 'reader/reader.js' : 'assets/[name]-[hash].js'),
        assetFileNames: (asset) => (asset.names.includes('reader.css') ? 'reader/reader.css' : 'assets/[name]-[hash][extname]'),
      },
    },
  },
  // The shared board code is used as TypeScript source, so the app needs no build of it.
  resolve: {
    alias: [{ find: /^@paperclip\/core\/(.+)$/, replacement: `${fileURLToPath(new URL('../core/src', import.meta.url))}/$1.ts` }],
  },
  server: {
    port: 5173,
    strictPort: true,
    // The API runs on its own port in development (npm run dev starts both). /.well-known
    // holds the addresses AI apps read to sign in over MCP (lot 3); /a/ the published
    // pieces (lot 9), which the API serves under /api/a/.
    proxy: {
      '/api': { target: 'http://localhost:8787' },
      '/.well-known': { target: 'http://localhost:8787' },
      '^/a/': { target: 'http://localhost:8787', rewrite: (p) => `/api${p}` },
    },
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
        theme_color: '#f5f3ee',
        background_color: '#f5f3ee',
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
        // Published pieces are pages of the API, not of the app, even for its users.
        navigateFallbackDenylist: [/^\/api\//, /^\/\.well-known\//, /^\/a\//, /^\/reader\//],
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        // The reader goes with pages the API renders now: never an older copy from the cache.
        // The document fonts (lot 26) are not fetched ahead: a face comes the first time a
        // piece uses it, and stays for offline use after that.
        globIgnores: ['reader/**', 'doc-fonts/**'],
        runtimeCaching: [{
          urlPattern: ({ url }) => url.pathname.startsWith('/doc-fonts/'),
          handler: 'CacheFirst',
          options: { cacheName: 'doc-fonts', expiration: { maxEntries: 200 } },
        }],
      },
    }),
  ],
});
