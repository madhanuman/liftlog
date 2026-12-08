/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';

/** Version für die Einstellungen: Build-Zeit und Commit */
function buildInfo(): { sha: string; time: string } {
  let sha = process.env.GITHUB_SHA?.slice(0, 7) ?? '';
  if (!sha) {
    try {
      sha = execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    } catch {
      sha = 'lokal';
    }
  }
  return { sha, time: new Date().toISOString() };
}

export default defineConfig({
  base: '/liftlog/',
  define: { __BUILD__: JSON.stringify(buildInfo()) },
  plugins: [
    react(),
    VitePWA({
      // neue Version erst einspielen, wenn kein Training läuft; Anmeldung und Banner in src/lib/appUpdate.ts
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
