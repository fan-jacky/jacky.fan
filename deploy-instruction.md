# Deploying jacky.fan

This runbook deploys the static Astro site, Payload CMS, MongoDB, and Caddy as one Docker Compose stack. For architecture contracts see `SPEC.md`; for local development see `AGENTS.md`.

## Architecture

| Service | Container port | Host exposure | Role |
| --- | --- | --- | --- |
| `proxy` | `80` | `0.0.0.0:${HOST_PORT:-3000}` | Caddy single-origin entry point |
| `web` | `3000` | None | nginx serving the prebuilt static `web/dist` |
| `cms` | `3000` | `127.0.0.1:${CMS_HOST_PORT:-3001}` | Payload admin, REST API, media, and Next.js assets |
| `mongodb` | `27017` | `127.0.0.1:${MONGO_HOST_PORT:-27017}` | Payload database |

Caddy sends `/admin`, `/_next/*`, and `/api/*` to `cms`; every other request goes to `web`. The public site and admin therefore share `http://<host>:3000` by default.

## Prerequisites

- Docker 24 or newer, with the daemon running
- Docker Compose v2 (`docker compose version`)
- Node.js `^22.23.5 || ^24.22.3 || >=26.13.1` (matching `package.json` `engines.node`)
- pnpm 10.17.1 (the repository's declared package manager)

## 1. Clone and configure

```bash
git clone https://github.com/redfrogsss/v2.jacky.fan.git
cd v2.jacky.fan
cp .env.example .env
cp cms/.env.example cms/.env
```

Edit both environment files before the first production run: the root `.env` contains only host ports and the public origin, while `cms/.env` contains `PAYLOAD_SECRET`. Replace the example secret in `cms/.env` with a long random value.

| File | Variable | Required/default | Purpose |
| --- | --- | --- | --- |
| `.env` | `HOST_PORT` | Default `3000` | Public Caddy/site/admin port |
| `.env` | `CMS_HOST_PORT` | Default `3001` | Loopback-only direct CMS debug port |
| `.env` | `MONGO_HOST_PORT` | Default `27017` | Loopback-only MongoDB backup/debug port |
| `.env` | `PAYLOAD_PUBLIC_SITE_URL` | Default `http://localhost:3000`; set to the real public origin in production | Payload absolute URLs, redirects, CORS/CSRF, and live-preview iframe URL |
| `cms/.env` | `PAYLOAD_SECRET` | **Required:** replace the example | Admin JWT signing secret for Compose and native development |
| `cms/.env` | `DATABASE_URL` | Native dev default `mongodb://127.0.0.1/payload` | Compose overrides this with `mongodb://mongodb:27017/payload` |
| `cms/.env` | `PAYLOAD_SERVER_URL` | Template `http://localhost:3000` | Native CMS public origin; Compose supplies it from `PAYLOAD_PUBLIC_SITE_URL` |
| `cms/.env` | `LIVE_PREVIEW_URL` | Template `http://localhost:3000` | Native live-preview iframe origin; Compose supplies it from `PAYLOAD_PUBLIC_SITE_URL` |
| `cms/.env` | `PORT` | Default `3001` | Native CMS dev port; Compose uses container port `3000` |

The serve script supplies `PAYLOAD_CMS_URL`, an empty-by-default `PUBLIC_PAYLOAD_CMS_URL`, and `GA_ID` to the host build. For a manually managed split-origin build, set those in `web/.env.local` or the shell; see `SPEC.md` before doing so.

## 2. Install dependencies

```bash
pnpm install
```

The host needs `web/node_modules` because the static Astro build runs outside Docker.

## 3. Build and start

```bash
pnpm serve
```

`pnpm serve` performs these steps in order:

1. Checks Docker, pnpm, curl, and `web/node_modules`.
2. Runs `docker compose up -d --build mongodb cms` so Payload and its database are available.
3. Waits up to 180 seconds for `http://127.0.0.1:${CMS_HOST_PORT:-3001}/admin`.
4. Runs `pnpm -C web build` on the host with `PAYLOAD_CMS_URL` pointing at that CMS. Astro fetches all CMS-driven content during this step.
5. Prints the site and admin URLs.
6. Runs `docker compose up --build` in the foreground, building the nginx image from the newly generated `web/dist` and starting the full Caddy stack.

Keep this terminal attached while using the stack. Stop it with Ctrl+C; `docker compose down` stops any remaining Compose services without deleting the named data volumes.

## Single-origin URLs

Assuming the default ports:

| URL | Purpose |
| --- | --- |
| `http://localhost:3000/` | Public static site through Caddy |
| `http://localhost:3000/admin` | Payload admin through Caddy |
| `http://localhost:3000/api/pages` | Payload `pages` collection through Caddy |
| `http://localhost:3000/api/media/file/...` | Payload media through Caddy |
| `http://127.0.0.1:3001/admin` | Direct CMS debugging, bypassing Caddy |

For a remote deployment, replace `localhost` with the host and set `PAYLOAD_PUBLIC_SITE_URL` to that same public origin before building.

## 4. Verify

With the stack running, use another terminal:

```bash
curl http://localhost:3000/
curl -I http://localhost:3000/admin
curl http://localhost:3000/api/pages
```

The first command should return generated HTML, the admin request should return a successful response or Payload's normal admin redirect, and the API request should return Payload JSON. Also open `/admin` in a browser and confirm that its Next.js styles and scripts load.

## Updating an existing deployment

```bash
git pull
pnpm install
docker compose down --remove-orphans
pnpm serve
```

`--remove-orphans` only removes the stale container left by the old `mongo` service, not the `mongo_data` or `cms_media` volumes. The final command rebuilds the static output against the current CMS content and recreates the stack. A CMS content edit alone does not change generated pages; run `pnpm serve` again to publish a new static build.

## Logs and health

```bash
docker compose ps
docker compose logs -f
```

To inspect one service, append its name, for example `docker compose logs -f cms`. The CMS startup timeout message specifically recommends `docker compose logs cms`.

## Troubleshooting

### CMS unreachable during the static build

Confirm that the direct admin URL answers on the loopback CMS port (default `http://127.0.0.1:3001/admin`) and inspect `docker compose logs cms`. The host build intentionally happens only after the CMS responds; without a reachable CMS, static content cannot be generated correctly.

### Port already in use

Check the configured `HOST_PORT`, `CMS_HOST_PORT`, and `MONGO_HOST_PORT` values in `.env`. Find the conflicting listener with `lsof -i :<port>` on macOS/Linux, stop or reconfigure it, then rerun `pnpm serve`. Only Caddy should occupy the public site port.

### Admin loads without styles or scripts

Verify that `/_next` is routed to the CMS. The supplied `Caddyfile` uses `handle /_next/*`; a missing or bypassed `/_next` proxy leaves the Next.js admin unstyled. Check Caddy and CMS logs and test through the same public origin rather than mixing origins.

### Content is stale after a CMS edit

This is expected for a static build. Live preview re-renders inside the admin iframe, but published HTML changes only after another host build and deployment. Rerun `pnpm serve`.

### Payload redirect, CORS, or CSRF errors

Set `PAYLOAD_PUBLIC_SITE_URL` in the root `.env` to the exact public origin visitors use, keep the Payload secrets configured, and rerun `pnpm serve` so both the CMS and generated site use the new settings.

## Debug ports, backups, and data

MongoDB and the CMS publish their host ports on `127.0.0.1` only. They are available for local debugging, the host static build, and backup jobs, but are not directly reachable from other machines. Public traffic must use Caddy.

Database data and uploaded media persist in the existing `mongo_data` and `cms_media` volumes. Do not remove those volumes when updating the stack.
