/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Delta',
        short_name: 'Delta',
        description: 'Training, sleep, habits and money in one place. Log the set, close the day, beat last time.',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        background_color: '#101412',
        theme_color: '#101412',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'],
        // The link-preview image is for other sites' crawlers, not the app: keep it out of the offline cache.
        globIgnores: ['og.png'],
        navigateFallback: '/index.html',
        // The privacy page is a real file, not an app route, so the service worker must not swap it for the app.
        // Same for the inbox script people copy from the browser, and for the Worker: Google's sign-in
        // redirects the page to /api/health/callback.
        navigateFallbackDenylist: [/^\/privacy/, /^\/capture-inbox\.txt$/, /^\/api\//],
        // Review reminders: the push and notificationclick handlers (public/push-sw.js).
        importScripts: ['push-sw.js'],
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts', 'worker/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['src/test/setup.ts'],
  },
})
