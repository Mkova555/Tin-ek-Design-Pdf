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
        'images/img_empty_vault.jpg',
        'images/img_auth_hero.jpg',
        'fonts/playfair_display.ttf',
        'fonts/plus_jakarta_sans.ttf',
        'fonts/jetbrains_mono.ttf',
        'fonts/DejaVuSans.ttf',
        'fonts/DejaVuSans-Bold.ttf'
      ],
      manifest: {
        id: './',
        name: 'LexArhiv — Moja privatna arhiva',
        short_name: 'LexArhiv',
        description:
          'Privatna šifrirana arhiva dokumenata, dopisa, rokova, planera, adresara, riješenih sporova i studija medija — radi lokalno i bez interneta.',
        lang: 'hr',
        start_url: './',
        scope: './',
        display: 'standalone',
        display_override: ['window-controls-overlay', 'standalone'],
        orientation: 'any',
        theme_color: '#0F1E36',
        background_color: '#0B1220',
        categories: ['productivity', 'utilities', 'business'],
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
        globPatterns: ['**/*.{js,css,html,ico,png,jpg,svg,ttf,woff2}'],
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
