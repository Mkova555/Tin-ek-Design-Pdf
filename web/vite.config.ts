import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.svg',
        'icons/apple-touch-icon.png',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'icons/icon-maskable-512.png',
        'fonts/DejaVuSans.ttf',
        'fonts/DejaVuSans-Bold.ttf',
        'fonts/DejaVuSerif.ttf',
        'fonts/DejaVuSerif-Bold.ttf',
        'fonts/DejaVuSansMono.ttf'
      ],
      manifest: {
        id: './',
        name: 'Tinčekov-PDF — Osobni PDF preglednik i kreator',
        short_name: 'Tinčekov-PDF',
        description:
          'Lokalni PDF preglednik, kreator, pretvarač, spajanje, vodeni žig, potpis i OCR — radi potpuno u pregledniku i offline.',
        lang: 'hr',
        start_url: './',
        scope: './',
        display: 'standalone',
        display_override: ['window-controls-overlay', 'standalone'],
        orientation: 'any',
        theme_color: '#b91c1c',
        background_color: '#f8fafc',
        categories: ['productivity', 'utilities'],
        icons: [
          {
            src: './icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: './icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: './icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,ttf,mjs,woff2}'],
        maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
        navigateFallback: 'index.html'
      }
    })
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 3000
  }
});
