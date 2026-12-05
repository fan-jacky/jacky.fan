# jacky.fan monorepo

pnpm workspace with two packages:

- `web/` — Astro 7 static site for jacky.fan (Tailwind 3 + daisyUI, vanilla JS, three.js). Content comes from the Payload CMS and is fetched at **build time** — `astro build` needs a reachable CMS (`PAYLOAD_CMS_URL`) or CMS-driven pages will be missing.
- `cms/` — Payload CMS 3 (Next.js) admin + API backed by MongoDB. See `cms/AGENTS.md`.

The repo root is orchestration only:

- `Caddyfile` — single-origin routing: `/admin`, `/api` and `/_next` go to the CMS; everything else goes to the static site.
- `docker-compose.yml` — `mongodb`, `cms`, `web` and the Caddy `proxy` on `jackyfan_network`.
- `scripts/dev.sh` / `scripts/serve.sh` — local development and production-stack entry points.
- `scripts/generate-screencap.py` — project screenshot tool (see README).
- `SPEC.md` — behavior and architecture source of truth.
- `deploy-instruction.md` — deployment runbook.
- `pnpm-workspace.yaml` / `package.json` — workspace configuration and the two root commands.

`web/Dockerfile` and `web/nginx.conf` only serve the prebuilt `web/dist`; the image never runs `astro build`. Both `web` and `cms` listen on container port 3000. Caddy publishes `HOST_PORT` (default 3000), while the CMS and MongoDB host ports are loopback-only.

## Commands (from repo root)

- `pnpm dev` — start MongoDB, reuse or start Payload on `:3001`, then run Astro on `:3000`; `/admin`, `/api` and `/_next` are proxied to the CMS on the same origin.
- `pnpm serve` — build and start MongoDB + CMS, build the static site on the host against that CMS, then run the full Caddy stack in the foreground.

The root `package.json` intentionally exposes only these two commands.

## Env

- `web/.env.local` (from `web/.env.local.template`): `PAYLOAD_CMS_URL`, `PUBLIC_PAYLOAD_CMS_URL`, `GA_ID`. An empty `PUBLIC_PAYLOAD_CMS_URL` means same-origin client requests.
- `cms/.env` (from `cms/.env.example`): the single source of `PAYLOAD_SECRET`, plus the native-dev database URL, public server/live-preview URLs and dev port. Compose supplies the container database URL and port.
- Root `.env` (from `.env.example`): `HOST_PORT`, `CMS_HOST_PORT`, `MONGO_HOST_PORT` and `PAYLOAD_PUBLIC_SITE_URL`.

## Build and deploy

`web/` uses `output: 'static'`; Payload is queried while `astro build` runs, not when visitors request pages. Content changes therefore require a rebuild. Live preview still re-renders client-side in the admin iframe through the same-origin `/api` proxy.

Deploy the Docker stack with `pnpm serve`. Alternatively, `pnpm -C web deploy` builds and deploys static assets to Cloudflare Workers; that target has no `/api` proxy, so set `PUBLIC_PAYLOAD_CMS_URL` to the public CMS origin at build time.

Contact form and reCAPTCHA were removed (no longer in use); live preview is kept via `@payloadcms/live-preview`.
