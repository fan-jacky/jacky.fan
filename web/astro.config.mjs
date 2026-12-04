// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

const CMS_DEV_URL = 'http://localhost:3001';

// https://astro.build/config
export default defineConfig({
  site: 'https://jacky.fan',
  output: 'static',
  trailingSlash: 'never',
  integrations: [sitemap()],
  server: {
    port: 3000,
  },
  vite: {
    server: {
      // Production uses Caddy for the same single-origin route split.
      proxy: {
        '/admin': { target: CMS_DEV_URL, changeOrigin: true },
        '/_next': { target: CMS_DEV_URL, changeOrigin: true, ws: true },
        '/api': { target: CMS_DEV_URL, changeOrigin: true },
        '/__nextjs': { target: CMS_DEV_URL, changeOrigin: true },
      },
    },
  },
});
