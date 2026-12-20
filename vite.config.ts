import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// En producción el sitio vive en https://marinayjaime.github.io/airfryer/.
// BASE_PATH permite compilar para otro repositorio sin tocar el código.
export default defineConfig(({ command, isPreview }) => {
  // Producción (y su vista previa) bajo /airfryer/ para GitHub Pages; desarrollo en la raíz.
  const base = process.env.BASE_PATH ?? (command === 'build' || isPreview ? '/airfryer/' : '/');

  return {
    base,
    define: {
      // Sello de compilación para comprobar qué versión está publicada (`data-version` en <html>).
      __SELLO__: JSON.stringify(process.env.SELLO ?? new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC'),
    },
    plugins: [
      react(),
      VitePWA({
        registerType: 'prompt',
        injectRegister: false,
        includeAssets: ['favicon.ico', 'icons/*.png'],
        manifest: {
          id: base,
          name: 'Al Punto',
          short_name: 'Al Punto',
          description: 'Recetario para la Ninja CRISPi DualZone: recetas, menús de dos zonas y modo cocina.',
          lang: 'es-ES',
          dir: 'ltr',
          start_url: base,
          scope: base,
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#FBF8F3',
          theme_color: '#FBF8F3',
          categories: ['food', 'lifestyle'],
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          // Se precargan código (también el visor 3D), estilos, catálogo (va dentro del JS), iconos,
          // ingredientes del selector, imágenes de «Mi freidora» y manual.
          globPatterns: ['**/*.{js,css,html,ico,webmanifest}', 'icons/*.png', 'ingredientes/*.webp', 'assets/*.webp'],
          globIgnores: ['fotos/**'],
          navigateFallback: 'index.html',
          cleanupOutdatedCaches: true,
          // Las fotos no se precargan: se guardan al verlas, con un tope.
          runtimeCaching: [
            {
              urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.includes('/fotos/'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'al-punto-fotos',
                expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 90, purgeOnQuotaError: true },
                cacheableResponse: { statuses: [200] },
              },
            },
          ],
        },
      }),
    ],
    build: {
      outDir: 'dist',
      // El catálogo completo viaja en el JS para que quede precargado sin conexión.
      chunkSizeWarningLimit: 900,
      sourcemap: false,
    },
    test: {
      include: ['tests/**/*.test.ts'],
      environment: 'node',
    },
  };
});
