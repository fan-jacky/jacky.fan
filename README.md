[![CodeFactor](https://www.codefactor.io/repository/github/redfrogsss/v2.jacky.fan/badge)](https://www.codefactor.io/repository/github/redfrogsss/v2.jacky.fan)
[![wakatime](https://wakatime.com/badge/user/2cbd8003-b8b8-4565-92d7-ad9c23ff1846/project/365135c2-65e9-4ed2-a03e-733a4b9c6fd7.svg)](https://wakatime.com/badge/user/2cbd8003-b8b8-4565-92d7-ad9c23ff1846/project/365135c2-65e9-4ed2-a03e-733a4b9c6fd7)

You can access this website via https://jacky.fan

# [v2.Jacky.Fan](https://jacky.fan) - My Personal Website

[v2.jacky.fan](https://github.com/redfrogsss/v2.jacky.fan) is a personal website built with [Astro](https://astro.build/), [Tailwind CSS](https://tailwindcss.com/), and [Three.js](https://threejs.org/), generating fully static HTML from [Payload CMS](https://payloadcms.com/) content at build time.

The repository is a pnpm monorepo:

```
.
├── Caddyfile              # single-origin proxy for the site and CMS
├── docker-compose.yml     # mongodb + cms + web + Caddy proxy
├── web/                   # Astro frontend, web/Dockerfile and web/nginx.conf
├── cms/                   # Payload CMS (admin + API, MongoDB)
├── scripts/               # dev.sh, serve.sh and generate-screencap.py
├── SPEC.md                # architecture and behavior
├── deploy-instruction.md  # deployment runbook
└── package.json           # root `dev` and `serve` commands
```


## Features

-   Light / Dark Mode
-   Responsive Design
-   Site Map
-   Integration with Payload CMS (content fetched at build time; live preview from the CMS admin)
-   Project Listing / Details Page
-   Zero-JS-by-default static output — vanilla JS only where interaction is needed

## Screenshots

Project screenshot animations are generated with the bundled `scripts/generate-screencap.py` script.

### generate-screencap.py

Creates smooth-scrolling WebM screencaps for portfolio project pages. Composites a
website screenshot onto the editorial background (gradient, dot grid, geometric
circles) with rounded corners, drop shadow, cubic ease-in-out scroll, and fade
in/out.

**Requirements:** Python 3, Pillow, ffmpeg

```bash
pip install Pillow
brew install ffmpeg
```

**Usage:**

```bash
# Single screenshot (auto-names output as <name>-scroll.webm)
python3 scripts/generate-screencap.py screenshot.png

# Custom output path
python3 scripts/generate-screencap.py shot.png -o custom.webm

# Batch — process every .png in a directory (skips existing *_scroll.webm)
python3 scripts/generate-screencap.py --batch ~/Desktop/designo/

# Tune parameters
python3 scripts/generate-screencap.py shot.png --duration 4 --fps 24 --width 1080
```

**Options:**

| Option | Default | Description |
|--------|---------|-------------|
| `--output`, `-o` | `<input>-scroll.webm` | Output path |
| `--batch DIR` | — | Process all PNGs in a directory |
| `--width` | 1280 | Canvas width in px |
| `--viewport-ratio` | 1.78 | Viewport aspect ratio (width/height) |
| `--viewport-fill` | 0.844 | Viewport width as fraction of canvas |
| `--duration` | 6.0 | Animation duration in seconds |
| `--fps` | 30 | Frames per second |
| `--fade` | 0.10 | Fade fraction of total duration |
| `--crf` | 30 | VP9 quality (0–63, lower = better) |
| `--bitrate` | 2M | VP9 target bitrate |

## Getting Started

Start the whole development stack (MongoDB, Payload CMS and Astro) with one command:

```bash
# Clone the repo
git clone https://github.com/redfrogsss/v2.jacky.fan.git

# Install dependencies
cd v2.jacky.fan
pnpm install

# Copy the environment templates and adjust the values as needed
cp .env.example .env
cp cms/.env.example cms/.env
cp web/.env.local.template web/.env.local

# MongoDB via Docker, CMS on :3001 and Astro on :3000
pnpm dev
```

The site is at `http://localhost:3000` and Payload admin is proxied at
`http://localhost:3000/admin`. Ctrl+C stops the CMS and Astro process trees;
MongoDB keeps running and its data persists in the `mongo_data` volume.

`web/.env.local` holds the build-time frontend settings (`PAYLOAD_CMS_URL`,
`PUBLIC_PAYLOAD_CMS_URL`, `GA_ID`); leave `PUBLIC_PAYLOAD_CMS_URL` empty for
same-origin routing. The CMS reads `cms/.env`, while Compose reads the root
`.env` for host ports and public CMS settings.

## Build for Production

```bash
# Configure the compose/CMS settings first: set PAYLOAD_SECRET in cms/.env
# and PAYLOAD_PUBLIC_SITE_URL in the root .env
pnpm serve
```

`pnpm serve` builds and starts MongoDB and the CMS, builds the static site on
the host against the running CMS, then runs the Docker stack in the foreground.
The production stack contains `mongodb`, `cms`, `web`, and the Caddy `proxy`:

- `proxy` publishes `HOST_PORT` (default `3000`) and routes the site plus `/admin`,
  `/api` and `/_next` on one origin
- `web` serves the prebuilt static `web/dist/` output through nginx
- `cms` listens on container port `3000`, with a loopback-only debug port on
  `CMS_HOST_PORT` (default `3001`)
- `mongodb` stores CMS data and has a loopback-only host port for backups/debugging

At minimum, set `PAYLOAD_SECRET` in `cms/.env` only. For a real hostname,
set `PAYLOAD_PUBLIC_SITE_URL=https://your-domain.tld` so Payload admin redirects,
CORS/CSRF and live preview use the public single origin.

The frontend is fully static — there is no on-server cache revalidation; content
changes require a rebuild and redeployment with `pnpm serve`. Live preview from
the CMS admin works against the published site via `@payloadcms/live-preview`.
See `deploy-instruction.md` for the full runbook and `SPEC.md` for architecture.

## Backup

Automated daily backups run on `rpi5-1` at 3am HKT via cron, covering both MongoDB data and uploaded media for jacky.fan and blog.jacky.fan.

**What's backed up:**
- MongoDB dump (all collections, gzipped archive)
- CMS media / upload files

**Where:**
- NAS at `192.168.0.220:/srv/dev-disk-by-uuid-.../cloud-1/site-backup/{site}/`
- Google Drive at `site-backups/{site}/`

**Format:** `jacky.fan-2026-07-05-Sun-220220.zip` — readable timestamp with day-of-week, containing `mongo/dump.archive` and `media/...`

**Retention:** 7 daily + weekly (Sunday) + monthly (1st). Older non-Sunday/non-1st backups are pruned automatically.

**Script:** `/home/redfrogss/backup-sites.sh` on rpi5-1. Run manually with `bash /home/redfrogss/backup-sites.sh`.

## Learn More

This project uses the following tech:

-   [NextJS](https://nextjs.org/) - A JavaScript library for building Full Stack Website
-   [TypeScript](https://www.typescriptlang.org/) - A superset of JavaScript.
-   [Tailwind CSS](https://tailwindcss.com/) - A utility-first CSS framework for rapidly building custom designs.
-   [DaisyUI](https://daisyui.com/) - A simple, responsive and customizable UI components library for Tailwind CSS.
-   [HeroIcons](https://heroicons.dev/) - A set of free MIT-licensed high-quality SVG icons for UI development.
-   [Strapi CMS](https://strapi.io/) - An open-source Content Management System (CMS)
-   [Tech Stack Icons](https://www.figma.com/community/file/1095337897898466786) - A set of free MIT-licensed high-quality SVG icons for UI development.
-   [Magnifier 3D Model](https://sketchfab.com/3d-models/magnifier-87fc0d63b7df4aa7b80d6fda5a18dc8a) - A 3D model of a magnifier.
-   [Letter 3D Modal](https://sketchfab.com/3d-models/letter-a3b88a6137864cafbf97423a30cb341c) - A 3D model of a letter.
-   [Pien Icon](https://www.iconarchive.com/show/fluentui-emoji-mono-icons-by-microsoft/Pleading-Face-icon.html) - A free icon from Microsoft.
-   [Cloudflare Pages](https://pages.cloudflare.com/) - A website hosting service.
