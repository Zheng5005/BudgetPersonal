import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'BudgetPersonal',
        short_name: 'Budget',
        description: 'Presupuesto quincenal, ahorro anual y wishlist, sin conexión.',
        lang: 'es',
        display: 'standalone',
        start_url: '/',
        theme_color: '#f9f6ee',
        background_color: '#f9f6ee',
        icons: [
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
      },
    }),
  ],
});