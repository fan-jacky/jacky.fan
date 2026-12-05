# jacky.fan — Specification

This document is the source of truth for the site's architecture and behavior. `AGENTS.md` covers the local contributor workflow; `deploy-instruction.md` is the deployment runbook. Update this specification whenever behavior, routing, ports, or the build contract changes.

## Purpose

jacky.fan is a personal portfolio with a home page, about page, contact page, project list and detail pages, CMS-driven catch-all pages, and a sitemap. Payload provides the admin and content API. The public site and Payload admin share one origin: the site is at `/` and the admin is at `/admin` on port 3000 by default.

## Architecture

```text
Browser
   |
   | http://<host>:3000
   v
Caddy (production) / Vite dev proxy (development)
   |                                   |
   | all other paths                   | /admin, /_next/*, /api/*
   v                                   v
web: nginx, container :3000           cms: Next.js + Payload, container :3000
static web/dist                                |
                                               v
                                       MongoDB, container :27017
```

In development, Astro listens on port 3000 and its Vite proxy forwards CMS paths to the native Payload dev server on port 3001. In production, Caddy listens on container port 80 and publishes `HOST_PORT` (default 3000); the nginx `web` service and Payload `cms` service both listen internally on container port 3000.

| Service | Development port | Production container port | Notes |
| --- | --- | --- | --- |
| `proxy` | Vite proxy on `3000` | `80`, published as `HOST_PORT` (default `3000`) | Caddy is the only production service published on `0.0.0.0`. |
| `web` | Astro on `3000` | `3000` | Production uses nginx to serve prebuilt `web/dist`; no host port is published. |
| `cms` | Payload/Next.js on `3001` | `3000` | Compose also exposes `127.0.0.1:${CMS_HOST_PORT:-3001}` for debugging. |
| `mongodb` | MongoDB on `27017` | `27017` | Compose also exposes `127.0.0.1:${MONGO_HOST_PORT:-27017}` for backups and inspection. |

## Routing

Caddy and the development Vite proxy implement the same route split:

| Path | Destination | Purpose |
| --- | --- | --- |
| `/admin` | CMS | Payload admin entry point |
| `/admin/*` | CMS | Payload admin routes |
| `/_next/*` | CMS | Next.js admin assets and bundles |
| `/api/*` | CMS | Payload REST API and media files |
| Everything else, including `/_astro/*` | Static site | Astro pages and static assets |

The Vite proxy additionally forwards `/__nextjs` for Next.js development. `/api/*` belongs to Payload, so new frontend endpoints cannot use that prefix.

## Repository layout

```text
.
├── Caddyfile                  # Production single-origin reverse proxy
├── docker-compose.yml         # mongodb + cms + web + proxy
├── package.json               # Root `dev` and `serve` commands only
├── pnpm-workspace.yaml        # web/cms workspace and dependency overrides
├── .env.example               # Compose ports and public CMS settings
├── SPEC.md                    # Architecture and behavior (this file)
├── deploy-instruction.md      # Deployment runbook
├── scripts/
│   ├── dev.sh                 # Native CMS/Astro development with Docker MongoDB
│   ├── serve.sh               # Host static build, then foreground Compose stack
│   └── generate-screencap.py  # Project screenshot generator
├── web/
│   ├── Dockerfile             # Copies dist and nginx.conf; never builds Astro
│   ├── nginx.conf             # Static-file serving on container port 3000
│   ├── astro.config.mjs       # Static output and development proxy
│   ├── .env.local.template    # Web build/client environment template
│   └── src/                   # Pages, layouts, CMS renderers and browser scripts
└── cms/
    ├── Dockerfile             # Standalone Next.js/Payload image
    ├── .env.example           # Native CMS development environment template
    └── src/                   # Payload collections, global and Next.js app
```

## Build model

`web/` is Astro with `output: 'static'`. `astro build` fetches Payload content at **build time**, so a reachable CMS is mandatory and CMS-driven pages can be omitted when it is unavailable. The generated site does not query Payload for each visitor and has no server-side cache revalidation. Content changes require a new static build and redeployment.

`web/Dockerfile` copies an existing `dist/` directory into nginx; it deliberately does not run `astro build`. `pnpm serve` therefore starts MongoDB and the CMS first, waits for the CMS admin on the loopback port, runs `pnpm -C web build` on the host, and only then builds/runs the complete Compose stack. Any other web-image build likewise needs a host-built `web/dist` in its build context.

Live preview is different from normal page serving: inside the Payload admin iframe, `web/src/scripts/live-preview.ts` receives document events, fetches live data through same-origin `/api` URLs, and re-renders client-side using the shared block renderers.

## Content model

Payload defines these collections and global:

- Collections: `users`, `media`, `pages`, `projects`.
- Global: `siteSettings` for shared site/navigation settings.

HTML-string block renderers live in `web/src/lib/cms/` (notably `blocks.ts`, `project-detail.ts`, and `rich-text.ts`). Build-time page generation and `web/src/scripts/live-preview.ts` share those renderers so preview output follows the static site.

## Environment variables

| Variable | Read from | Meaning |
| --- | --- | --- |
| `HOST_PORT` | Root `.env` | Public Caddy port; defaults to `3000`. This is the only `0.0.0.0` binding. |
| `CMS_HOST_PORT` | Root `.env` / shell | Loopback-only CMS debug port; defaults to `3001`. |
| `MONGO_HOST_PORT` | Root `.env` | Loopback-only MongoDB port; defaults to `27017`. |
| `PAYLOAD_PUBLIC_SITE_URL` | Root `.env` | Public site/admin origin used for Payload absolute URLs, CORS/CSRF, redirects, and live preview. |
| `PAYLOAD_SECRET` | `cms/.env` | Required in production. Long random secret used to sign Payload admin JWTs. |
| `PAYLOAD_CMS_URL` | `web/.env.local` or build environment | CMS URL used by server-side Astro fetches during development/build. `pnpm serve` sets it to the loopback CMS URL. |
| `PUBLIC_PAYLOAD_CMS_URL` | `web/.env.local` or build environment | Public CMS origin inlined into client code. Empty means same-origin media, API, and live-preview URLs. |
| `GA_ID` | `web/.env.local` or build environment | Optional Google Analytics measurement ID inlined at build time. |

`cms/.env` supplies `PAYLOAD_SECRET` to Compose through `env_file`; it also supports `PAYLOAD_SERVER_URL`, `LIVE_PREVIEW_URL`, `DATABASE_URL`, and `PORT` for native development. Compose overrides the database URL and container port and derives Payload's public URLs from `PAYLOAD_PUBLIC_SITE_URL`.

## Commands

### `pnpm dev`

One command starts the development stack:

1. Checks tools, Docker, and installed workspace dependencies.
2. Starts MongoDB with Compose and waits for its healthcheck.
3. Reuses a responsive CMS on port 3001, replaces an unresponsive listener, or starts a new native Payload dev server.
4. Starts Astro on port 3000 with `PAYLOAD_CMS_URL=http://127.0.0.1:3001` and an empty `PUBLIC_PAYLOAD_CMS_URL`.
5. Serves the site at `http://localhost:3000` and the proxied admin at `http://localhost:3000/admin`.

Stopping the script stops the CMS and Astro process trees but leaves MongoDB running.

### `pnpm serve`

1. Builds and starts MongoDB and the CMS in the background.
2. Waits up to 180 seconds for the CMS admin on the loopback CMS port.
3. Builds the static site on the host against that running CMS.
4. Prints the single-origin site/admin URLs.
5. Runs `docker compose up --build` in the foreground to build the web image and start the complete Caddy stack.

## Deployment

Docker Compose is the default deployment target; use `pnpm serve` and see `deploy-instruction.md`. The Caddy proxy publishes the site and `/admin` on one public port. Existing Compose data remains in the `mongo_data` and `cms_media` volumes.

Cloudflare Workers static assets are also supported with `pnpm -C web deploy`. Workers do not provide this repository's Caddy `/api`, `/admin`, or `/_next` proxy. That target must therefore set `PUBLIC_PAYLOAD_CMS_URL` to the publicly reachable CMS origin at build time so media and live-preview requests use the correct origin.

## Invariants and gotchas

- Only `proxy` publishes on `0.0.0.0`; the `web` service has no published host port.
- CMS and MongoDB host bindings are loopback-only and intended for debugging, backups, and the host static build.
- Host ports are driven by root `.env`; internal container ports remain fixed (`web`/`cms`: 3000, MongoDB: 27017, Caddy: 80).
- `/admin`, `/api`, and `/_next` must stay routed to the CMS in both development and production. Missing `/_next` routing leaves the admin unstyled.
- `PUBLIC_*` values are inlined into browser assets at build time. Changing them requires rebuilding the static site.
- An empty `PUBLIC_PAYLOAD_CMS_URL` is intentional for single-origin deployments; do not replace it with the server-only `PAYLOAD_CMS_URL` fallback.
- CMS content edits do not update already generated static HTML. Rebuild and redeploy to publish them outside live preview.
