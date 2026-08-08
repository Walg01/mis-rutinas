import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// Compilación para el APK de Capacitor: se activa con la variable de entorno
// CAPACITOR=1. Dentro del APK no hay subcarpeta, así que las rutas deben ser
// relativas ('./') y el service worker sobra: los archivos ya están en local.
const IS_CAPACITOR = !!process.env.CAPACITOR;

// `base` MUST stay in sync with the GitHub repository name (`mis-rutinas`).
// If they ever diverge, the published app loads a blank page: the HTML is served
// but every asset URL points somewhere that does not exist. See CLAUDE.md.
const BASE = IS_CAPACITOR ? './' : '/mis-rutinas/';

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    tailwindcss(),
    /**
     * PWA — specification 14.
     *
     * `autoUpdate`: one user, one device. There is nobody to ask "a new version
     * is available, reload?", so the service worker installs the new version and
     * the next launch has it.
     *
     * Se omite por completo en la compilación de Capacitor.
     */
    ...(IS_CAPACITOR
      ? []
      : [
          VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png'],
            manifest: {
              name: 'Mis Rutinas',
              short_name: 'Mis Rutinas',
              description: 'Tus rutinas y tus entrenamientos, solo en tu teléfono.',
              lang: 'es',
              start_url: BASE,
              scope: BASE,
              display: 'standalone',
              orientation: 'portrait',
              background_color: '#FFFFFF',
              theme_color: '#FFFFFF',
              icons: [
                { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
                { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
                {
                  src: 'icon-maskable-512.png',
                  sizes: '512x512',
                  type: 'image/png',
                  purpose: 'maskable',
                },
              ],
            },
            workbox: {
              // The whole shell is precached, which is what makes the app open in
              // airplane mode. The data was never on the network to begin with.
              globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}'],
              navigateFallback: `${BASE}index.html`,
              // The charts chunk is big and must be cached too, or Progreso would
              // break offline.
              maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
            },
          }),
        ]),
  ],
  server: {
    // Listen on every network interface, not just localhost, so the phone on the
    // same WiFi can reach the dev server. Development only — `vite build` output
    // is unaffected.
    host: true,
  },
});