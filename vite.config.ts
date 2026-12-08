/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/liftlog/',
  // Versionsanzeige in den Einstellungen: Build-Zeitpunkt (UTC)
  define: { __BUILD__: JSON.stringify(new Date().toISOString()) },
  plugins: [
    react(),
    VitePWA({
      // neue Version erst einspielen, wenn kein Training läuft (src/lib/update.ts, main.tsx)
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon.svg'],
      manifest: {
        name: 'LiftLog',
        short_name: 'LiftLog',
        description: 'Gym-Tracker mit Vorwerten, Pausentimer und Auto-Backup',
        lang: 'de-CH',
        start_url: '/liftlog/',
        scope: '/liftlog/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#F4F1E7',
        theme_color: '#DCEFE3',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,mp4}'],
        navigateFallback: '/liftlog/index.html',
        cleanupOutdatedCaches: true,
        // Mitteilung bei Pausenende (public/push-sw.js)
        importScripts: ['push-sw.js'],
      },
    }),
  ],
  server: { host: true },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'push/**/*.test.ts'],
    passWithNoTests: true,
  },
});
