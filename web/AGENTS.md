# Web — Astro site (Astro 7, static output)

Static-generated frontend for jacky.fan (package `@jacky-fan/web`). Content comes from the Payload CMS in `../cms/` and is fetched at **build time** — `astro build` requires a reachable CMS (`PAYLOAD_CMS_URL`) or pages will be missing.

- Routes live in `src/pages/` (`[slug].astro` is a catch-all for CMS pages; `projects/[slug].astro` for CMS projects).
- CMS block renderers are HTML-string functions in `src/lib/cms/blocks.ts`, `src/lib/cms/project-detail.ts` and `src/lib/cms/rich-text.ts` — shared between build-time rendering and the client-side live-preview re-render (`src/scripts/live-preview.ts`).
- All interactivity is vanilla JS in `src/scripts/` (locomotive-scroll, reveal animations, count-up, theme toggle, three.js letter).
- Styling: Tailwind 3 + daisyUI via PostCSS (`tailwind.config.js`, `postcss.config.js`) + SCSS partials in `src/styles/`. Both configs are CommonJS, so `package.json` intentionally has no `"type": "module"`.
- Build output goes to `dist/` (served as Cloudflare Workers static assets via `wrangler.jsonc`, or by `web/nginx.conf` inside the nginx `web` container).
- `open-next.config.ts` is a leftover from the previous Next.js/OpenNext setup and is unused.

## Scripts

Run web scripts from this directory or with `pnpm -C web <script>` from the repo root. The root delegates are now `pnpm dev` (MongoDB + CMS + Astro) and `pnpm serve` (host static build + Docker stack).

- `dev` — `astro dev --port 3000`
- `build` — `astro build` (`pnpm -C web build`)
- `deploy` / `upload` — build then `wrangler deploy` / `wrangler versions upload` (`pnpm -C web deploy` / `pnpm -C web upload`)
- `cf-typegen` — generate `CloudflareEnv` types (`pnpm -C web cf-typegen`)

## Env

Astro reads `.env` / `.env.local` from this directory (copy `.env.local.template` to `.env.local`):

- `PAYLOAD_CMS_URL` — server-side CMS URL used during the static build
- `PUBLIC_PAYLOAD_CMS_URL` — CMS origin baked into the client bundle (live preview, media URLs); empty means same-origin, with `/admin`, `/api` and `/_next` proxied by Caddy in production and Vite in development
- `GA_ID` — optional Google Analytics id
