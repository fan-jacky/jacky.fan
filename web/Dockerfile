# syntax=docker/dockerfile:1.7-labs

# The static site is built on the host (`pnpm build`, i.e. `pnpm -C web build`)
# against a reachable Payload CMS, then this image only serves the output:
# `pnpm serve` (scripts/serve.sh) does the build before `docker compose build`.
# It deliberately does not run `astro build` here.

FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY dist /usr/share/nginx/html

EXPOSE 3000

CMD ["nginx", "-g", "daemon off;"]
