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
      // Keep the original Host header (changeOrigin: false) so Next.js sees
      // localhost:3000. Rewriting it to :3001 makes Next reject admin Server
      // Actions ("x-forwarded-host ... does not match origin").
      proxy: {
        '/admin': { target: CMS_DEV_URL, changeOrigin: false },
        '/_next': { target: CMS_DEV_URL, changeOrigin: false, ws: true },
        '/api': { target: CMS_DEV_URL, changeOrigin: false },
        '/__nextjs': { target: CMS_DEV_URL, changeOrigin: false },
      },
    },
  },
});
